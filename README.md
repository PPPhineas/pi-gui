# pi-gui-electron

基于 [pi coding agent](https://github.com/earendil-works/pi-mono) 的桌面图形界面（Electron + React + TypeScript）。

通过 Electron main process spawn `pi --mode rpc` 子进程，并使用 JSONL-over-stdio RPC 协议与 agent 通信（协议见 pi 仓库 `packages/coding-agent/docs/rpc.md`）。

## 架构

```
React 前端 (src/)
  ├─ PiChatPanel / RiskPanel        常驻挂载的两个工作面板
  ├─ lib/pi-rpc-client.ts           请求-响应关联、事件分发
  └─ components/TitleBar.tsx        无边框窗口标题栏
        │ window.piGui preload bridge
        ▼
Electron preload (electron/preload.cjs)
        │ contextBridge + IPC
        ▼
Electron main (electron/main.cjs)
  ├─ spawn pi 子进程 + stdout/stderr LF 分帧
  ├─ 会话目录 .jsonl 扫描与删除
  └─ 窗口控制、退出时清理进程树
        │ JSONL over stdin/stdout
        ▼
pi --mode rpc
```

所有 RPC JSON 解析与类型都在 TypeScript 侧；Electron main 只做进程管道、文件扫描和窗口控制。RPC 类型通过 `import type` 复用自 `@earendil-works/pi-coding-agent`。

## 开发

前置：Node 22+、pi（全局安装或本地 pi-mono 仓库）。

```bash
npm install
npm run electron:dev
```

仅检查前端类型与构建：

```bash
npm run build
```

生产打包：

```bash
npm run electron:build
```

窗口顶部工具栏填写 pi 的启动方式后点「启动」：

| 场景 | 可执行文件 | 参数 |
|---|---|---|
| 全局安装的 pi | `pi`（或 `pi.cmd` 完整路径） | `--mode rpc` |
| 本地 pi-mono 源码（需先 `npm run build`） | `node` | `<pi-repo>/packages/coding-agent/dist/cli.js --mode rpc` |

工作目录 = agent 操作的项目目录。模型与凭据沿用 pi 自身配置（`~/.pi/agent/`、环境变量 API key）。

> 加 `--no-session` 可禁用持久化（左侧会话列表随之置灰）。默认持久化时，会话写入 pi 的标准目录 `~/.pi/agent/sessions/<cwd 编码>/`，与 pi CLI 互通；空会话（无消息）不落盘，发出第一条消息后才出现在列表里。

## 当前范围

- 启动/停止 pi 子进程，stderr 面板，崩溃提示
- 发送 prompt，流式渲染助手回复
- Markdown 渲染、thinking 展示、工具调用展开、中止
- 提供商预设、模型下拉切换
- 会话管理：列表、切换、重命名、删除、历史重建
- 灾圈研判面板与 A2UI 内联渲染

## 协议要点

- 严格 JSONL，仅以 LF 分帧。
- 命令带 `id`，响应回显同一 `id` 且 `type: "response"`；事件无 `id`。
- pi 启动时不发就绪信号，用 `get_state` 作就绪探针。
- 流式期间发普通 `prompt` 会被拒绝；排队需使用 `streamingBehavior: "steer"`。
- 关闭 stdin 是 RPC 模式的优雅退出信号；Windows 下退出后仍会延迟 `taskkill /T` 清理进程树。
