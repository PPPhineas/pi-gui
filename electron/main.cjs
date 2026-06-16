const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const readline = require("node:readline");
const { spawn } = require("node:child_process");

let mainWindow = null;
let piProcess = null;
let piStdin = null;
let stopping = false;

const appIconPath = path.join(__dirname, "..", "build", "icons", process.platform === "win32" ? "icon.ico" : "icon.png");

function send(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send(channel, payload);
}

function killTree(pid) {
  if (!pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/T", "/F", "/PID", String(pid)], {
      windowsHide: true,
      stdio: "ignore",
    }).on("error", () => {});
    return;
  }
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // already exited
  }
}

function stopProcess() {
  if (!piProcess) return;
  const pid = piProcess.pid;
  stopping = true;
  if (piStdin) {
    piStdin.end();
    piStdin = null;
  }
  setTimeout(() => killTree(pid), 1500);
}

function normalizeCwd(cwd) {
  return process.platform === "win32" ? cwd.replaceAll("/", "\\") : cwd;
}

function startPi(_event, { exePath, args = [], cwd, env = {} }) {
  if (piProcess) throw new Error("pi is already running");

  const lower = exePath.toLowerCase();
  const usesCmdShim = process.platform === "win32" && (lower.endsWith(".cmd") || lower.endsWith(".bat"));
  const command = usesCmdShim ? "cmd" : exePath;
  const commandArgs = usesCmdShim ? ["/c", exePath, ...args] : args;

  const child = spawn(command, commandArgs, {
    cwd: normalizeCwd(cwd),
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });

  piProcess = child;
  piStdin = child.stdin;
  stopping = false;

  const stdout = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  stdout.on("line", (line) => {
    if (line.length > 0) send("pi-rpc-line", line);
  });

  const stderr = readline.createInterface({ input: child.stderr, crlfDelay: Infinity });
  stderr.on("line", (line) => send("pi-stderr", line));

  child.on("close", (code) => {
    if (piProcess === child) {
      piProcess = null;
      piStdin = null;
    }
    send("pi-exit", stopping ? null : code);
    stopping = false;
  });

  return new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", (error) => {
      stdout.close();
      stderr.close();
      if (piProcess === child) {
        piProcess = null;
        piStdin = null;
      }
      reject(new Error(`failed to spawn ${exePath}: ${error.message}`));
    });
  });
}

function sendRpcLine(_event, line) {
  if (!piProcess || !piStdin) throw new Error("pi is not running");
  piStdin.write(`${line}\n`);
}

function extractText(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join(" ");
  }
  return "";
}

async function listSessions(_event, dir) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const sessions = [];
  for (const entry of entries) {
    if (!entry.isFile() || path.extname(entry.name) !== ".jsonl") continue;
    const filePath = path.join(dir, entry.name);
    let stat;
    let content;
    try {
      stat = await fs.promises.stat(filePath);
      content = await fs.promises.readFile(filePath, "utf8");
    } catch {
      continue;
    }

    let id = "";
    let name = null;
    let preview = "";
    let messageCount = 0;
    let headerSeen = false;
    let isSession = false;

    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      const entryType = typeof obj.type === "string" ? obj.type : "";
      if (!headerSeen) {
        headerSeen = true;
        if (entryType === "session") {
          isSession = true;
          id = typeof obj.id === "string" ? obj.id : "";
          continue;
        }
        break;
      }

      if (entryType === "session_info") {
        const trimmed = typeof obj.name === "string" ? obj.name.trim() : "";
        name = trimmed || null;
      } else if (entryType === "message") {
        messageCount += 1;
        if (!preview && obj.message?.role === "user") {
          const text = extractText(obj.message);
          if (text) preview = Array.from(text).slice(0, 100).join("");
        }
      }
    }

    if (!isSession) continue;
    sessions.push({
      path: filePath,
      id,
      name,
      preview,
      message_count: messageCount,
      modified_ms: Math.floor(stat.mtimeMs),
    });
  }

  sessions.sort((a, b) => b.modified_ms - a.modified_ms);
  return sessions;
}

async function deleteSession(_event, filePath) {
  if (!filePath.toLowerCase().endsWith(".jsonl")) {
    throw new Error("拒绝删除：不是 .jsonl 会话文件");
  }
  await fs.promises.unlink(filePath);
}

function sanitizeFileName(name) {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim() || "download";
}

function inferFileName(url, suggestedName) {
  if (typeof suggestedName === "string" && suggestedName.trim()) {
    return sanitizeFileName(suggestedName);
  }
  const parsed = new URL(url);
  const parts = parsed.pathname.split("/").filter(Boolean);
  const last = parts.at(-1) ?? "download";
  if (last === "bundle" && parts.length >= 2) {
    return sanitizeFileName(`${parts.at(-2)}.zip`);
  }
  return sanitizeFileName(decodeURIComponent(last));
}

function downloadToFile(url, filePath, redirects = 0) {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return Promise.reject(new Error("拒绝下载非 HTTP(S) 链接"));
  }
  const client = parsed.protocol === "https:" ? https : http;

  return new Promise((resolve, reject) => {
    const request = client.get(parsed, (response) => {
      const statusCode = response.statusCode ?? 0;
      const location = response.headers.location;
      if (statusCode >= 300 && statusCode < 400 && location) {
        response.resume();
        if (redirects >= 5) {
          reject(new Error("下载重定向次数过多"));
          return;
        }
        const nextUrl = new URL(location, parsed).href;
        downloadToFile(nextUrl, filePath, redirects + 1).then(resolve, reject);
        return;
      }
      if (statusCode < 200 || statusCode >= 300) {
        response.resume();
        reject(new Error(`下载失败：HTTP ${statusCode}`));
        return;
      }

      const out = fs.createWriteStream(filePath);
      response.pipe(out);
      out.on("finish", () => out.close(resolve));
      out.on("error", reject);
    });
    request.on("error", reject);
  }).catch(async (error) => {
    try {
      await fs.promises.unlink(filePath);
    } catch {
      // ignore partial cleanup failures
    }
    throw error;
  });
}

async function downloadFile(_event, { url, suggestedName } = {}) {
  if (typeof url !== "string" || !url.trim()) {
    throw new Error("缺少下载链接");
  }
  const defaultPath = path.join(app.getPath("downloads"), inferFileName(url, suggestedName));
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "选择导出保存位置",
    defaultPath,
    buttonLabel: "保存",
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true, path: "" };
  }
  await downloadToFile(url, result.filePath);
  return { canceled: false, path: result.filePath };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "GeoSafeAIStudio",
    width: 1040,
    height: 720,
    minWidth: 640,
    minHeight: 480,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    titleBarStyle: "hidden",
    icon: appIconPath,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const emitMaximized = () => send("window:maximized", mainWindow.isMaximized());
  mainWindow.on("maximize", emitMaximized);
  mainWindow.on("unmaximize", emitMaximized);
  mainWindow.on("resize", emitMaximized);

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

ipcMain.handle("pi:start", startPi);
ipcMain.handle("pi:send-rpc-line", sendRpcLine);
ipcMain.handle("pi:stop", () => stopProcess());
ipcMain.handle("sessions:list", listSessions);
ipcMain.handle("sessions:delete", deleteSession);
ipcMain.handle("download:file", downloadFile);
ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle("window:close", () => mainWindow?.close());
ipcMain.handle("window:is-maximized", () => Boolean(mainWindow?.isMaximized()));

if (process.platform === "win32") {
  app.setAppUserModelId("com.geosafeaistudio.app");
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  stopProcess();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => stopProcess());

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

