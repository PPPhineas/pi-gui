const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("piGui", {
  startPi: (options) => ipcRenderer.invoke("pi:start", options),
  sendRpcLine: (line) => ipcRenderer.invoke("pi:send-rpc-line", line),
  stopPi: () => ipcRenderer.invoke("pi:stop"),
  listSessions: (dir) => ipcRenderer.invoke("sessions:list", dir),
  deleteSession: (path) => ipcRenderer.invoke("sessions:delete", path),
  downloadFile: (url, suggestedName) => ipcRenderer.invoke("download:file", { url, suggestedName }),
  onPiRpcLine: (callback) => subscribe("pi-rpc-line", callback),
  onPiStderr: (callback) => subscribe("pi-stderr", callback),
  onPiExit: (callback) => subscribe("pi-exit", callback),
  window: {
    minimize: () => ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => ipcRenderer.invoke("window:toggle-maximize"),
    close: () => ipcRenderer.invoke("window:close"),
    isMaximized: () => ipcRenderer.invoke("window:is-maximized"),
    onMaximizedChange: (callback) => subscribe("window:maximized", callback),
  },
});
