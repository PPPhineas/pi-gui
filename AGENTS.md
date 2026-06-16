# AGENTS.md

Electron + React + TypeScript 桌面应用，为 pi coding agent 提供图形界面。通过 Electron main process spawn `pi --mode rpc` 子进程，以 JSONL-over-stdio RPC 协议通信。

## 开发命令

```bash
npm install                # 安装依赖（含 Electron 与 @earendil-works/pi-coding-agent）
npm run electron:dev       # 启动 Vite dev server (port 1420) + Electron 窗口
npm run electron:build     # 生产构建（npm run build → electron-builder）
npm run build              # 仅前端：tsc && vite build
```

> 项目中没有 lint / format 脚本，TS 检查通过 `tsc` 在 build 流程中完成（`noEmit: true`，纯类型检查）。
> `tsconfig.json` 开启了 `strict` + `noUnusedLocals` + `noUnusedParameters`，未使用的 import/变量会导致 `tsc` 报错。

## 架构速览

```
React 前端 (src/)
  ├── App.tsx                 两个面板的宿主 + 左侧 activity rail
  ├── panels/PiChatPanel.tsx  pi 对话面板（主功能）
  ├── panels/RiskPanel.tsx    灾圈研判面板（独立子系统）
  ├── lib/pi-rpc-client.ts    RPC client：preload bridge ↔ Promise，事件分发
  ├── lib/conversation-reducer.ts
  ├── lib/risk-api.ts
  ├── lib/geo-import.ts
  └── components/TitleBar.tsx Electron 无边框窗口标题栏

Electron 桥接
  ├── electron/main.cjs       spawn 子进程、stdout/stderr 读流、LF 分帧、会话扫描/删除、窗口控制
  └── electron/preload.cjs    contextBridge 暴露 window.piGui，渲染进程不直接拿 Node API
```

## 关键约定与陷阱

### 进程生命周期
- `electron/main.cjs` 的 `startPi` 负责 spawn，Windows 下 `.cmd/.bat` 自动用 `cmd /c` 包装。
- `stopPi` 先关闭 stdin（pi 的 RPC 优雅退出信号），等 1.5s 后 `taskkill /T /F` 杀进程树。
- App 退出时也会清理进程树，避免孤儿进程。
- 前端 `PiRpcClient` 必须在 `start()` 调用前注册 preload 事件监听，否则快速崩溃的 stderr 会丢失。

### RPC 协议要点
- pi 启动时不发就绪信号，用 `get_state` 做就绪探针。
- 流式期间发普通 `prompt` 会被拒绝，排队需用 `streamingBehavior: "steer"`。
- 禁用持久化：启动参数加 `--no-session`（左侧会话列表置灰，空会话不落盘）。
- RPC 类型通过 `import type` 复用自 `@earendil-works/pi-coding-agent`。

### 会话存储与扫描
- 会话文件路径：`~/.pi/agent/sessions/<cwd 编码>/`，与 pi CLI 互通。
- Electron main 逐行解析 `.jsonl` 提取元数据（首行 session 头 + session_info + message）。
- 删除会话不通过 RPC，直接由 Electron main 删除磁盘 `.jsonl`。

### 前端状态
- 两个面板（PiChat/Risk）通过 CSS `display` 切换，均常驻挂载不卸载。
- 置顶会话存 `localStorage`（key: `pi.pinnedSessions`），纯前端概念，pi 无此能力。
- 浏览器右键菜单被全局禁用（`contextmenu` 事件 `preventDefault`）。

### 外观
- 窗口无边框（`frame: false`）、透明背景，自定义标题栏。
- 标题栏拖拽使用 Electron CSS：`-webkit-app-region: drag`；按钮区域必须设为 `no-drag`。
- 设计令牌集中定义在 `src/styles/global.css`（Fluent 风格）。

### Windows 特定
- 工作目录中的 `/` 会在 Electron main 中替换为 `\`。
- 子进程通过 `windowsHide: true` 创建，不弹出命令行窗口。
- 停止 pi 时需要杀进程树，不能只 kill 直接 child。

## 待接功能（见 docs/todo.md）

- `extension_ui_request` 四对话框（select/confirm/input/editor）——钩子已留在 `pi-rpc-client.ts`。
- A2UI 接入计划（`src/lib/a2ui/` 目录规划）。
- fork 分支、thinking level 切换（RPC 已支持，UI 未做）。
- 打包时将 pi 作为 sidecar 二进制分发。

## 每次改动后必须同步更新 `docs/changelog.md`，追加本次改动的文件清单与变更说明。

## think in Chinese
