............# Task List

> 根据 `docs/changelog.md` 整理。状态以变更记录为准，未在 changelog 中确认落地的内容归入待办或验收。

## 已完成

### Electron 迁移

- [x] 将应用从 Tauri 迁移为 Electron 架构。
- [x] 新增 Electron main/preload 桥接，支持窗口控制、pi RPC 子进程管理、会话扫描与删除。
- [x] 将前端 RPC client 从 Tauri invoke/listen 切换为 `window.piGui` preload bridge。
- [x] 清理 Tauri/Rust 相关目录与资源。
- [x] 固定 Vite dev server 端口与 IPv4 host，规避 Windows 连接问题。

### 应用品牌与窗口体验

- [x] 应用名称更新为 `GeoSafeAIStudio`。
- [x] 更新 BrowserWindow 标题、Windows AppUserModelID、HTML 标题、打包 productName/appId。
- [x] 替换应用图标并生成 Windows/macOS 打包图标资源。
- [x] 切换珍珠白主题，统一全局设计令牌、面板、输入框、消息、Toast、Modal 与代码块样式。

### A2UI 基础能力

- [x] 新增 `src/lib/a2ui/` 类型、parser、渲染器、ErrorBoundary 与公共导出。
- [x] 建立 A2UI catalog 白名单组件注册与未知组件降级渲染。
- [x] 支持 `risk_card`、`hazard_card`、`key_points_list`、`recommendation_actions`。
- [x] 支持图表组件 `chart_pie`、`chart_bar`、`chart_map`。
- [x] 支持 `file_upload` 内联上传组件。
- [x] 接入 `setWidget` / `extension_ui_request` 事件分发钩子。
- [x] 在对话流和研判报告中渲染 A2UI surface。

### 地灾研判对话流

- [x] 通过 pi 回复中的 `[TRIGGER_GEO_UPLOAD]` 标记触发地灾上传卡片。
- [x] 收窄触发条件，仅在明确执行地灾/灾圈研判任务时触发。
- [x] 上传地理文件后通过 GeoSafeAIStudio SSE 生成研判阶段、A2UI 卡片与 Markdown 报告。
- [x] 将独立灾圈研判入口从左侧 activity rail 移除，研判能力收敛到对话内联流程。
- [x] 新建会话时重置地灾触发状态。

### 报告渲染与图表

- [x] 支持 Markdown 报告内联 A2UI 图表替换。
- [x] 统计图 `chart_pie` / `chart_bar` 使用 ECharts 替代静态图片。
- [x] 地图图件 `map_figure` / `chart_map` 保持原始 Markdown 图片渲染。
- [x] 报告从会话消息回溯最近图表 surface，支持切换会话后恢复内联图表。
- [x] 修复 `chart`、`chart_*` 类型、图片 `src`、`alt`、组件 ID 不一致导致的匹配失败。
- [x] 移除图表调试徽章与替换后残留的原始图片错误提示。
- [x] 增加 Markdown 报告延迟挂载与处理提示，降低大报告同步渲染卡顿。

### 会话与状态持久化

- [x] 新增 `load-session` 原子恢复动作。
- [x] 恢复与保存时去重 `geo-upload` 上传组件。
- [x] 空持久化内容清理旧 localStorage key。
- [x] 研判流使用最新 dispatch，确保报告、阶段与 A2UI surface 写入当前会话。

### 报告导出

- [x] 新增报告导出询问卡片 `export_prompt`。
- [x] 报告完成后在报告消息内部渲染导出询问，避免自动滚动跳过 loading 提示。
- [x] 导出从 `window.open` / 外部浏览器调整为 Electron 主进程保存路径对话框。
- [x] 支持 HTTP(S) 流式下载，并在前端显示完成、取消或失败提示。

### 文档

- [x] 新增 A2UI 流程图文档 `docs/流程.md`。
- [x] 新增地灾增强能力包方案 `docs/能力包方案.md`。
- [x] 更新 README 与 AGENTS 架构说明。

## 待办

### Extension UI 闭环

- [ ] 接入 `extension_ui_request` 四类基础对话框：`select`、`confirm`、`input`、`editor`。
- [ ] 补齐前端 `extension_ui_response` 回传链路。
- [ ] 为快速失败、取消、超时等场景补齐用户反馈。

### A2UI 后续增强

- [ ] 明确 A2UI payload 的长期产出方：pi agent 扩展、GeoSafeAIStudio 后端或远端 A2A agent。
- [ ] 明确长期传输方案：pi RPC `setWidget`、后端 SSE 或独立 A2UI/A2A client。
- [ ] 完善 A2UI patch 增量合并语义。
- [ ] 完善 data model 双向绑定与表单控件状态回传。
- [ ] 增加基础通用组件 catalog：text、button、text-field、select、card、list、checkbox。
- [ ] 固化 A2UI schema 校验策略，确保未知字段和未知组件优雅降级。

### 地灾能力包与分发

- [ ] 将地灾增强能力包方案落地为可随应用分发的能力包结构。
- [ ] 接入或实现宿主适配器契约。
- [ ] 打通 OpenClaw skill 触发协议与 claw-proxy 接入流程。
- [ ] 打包时将 pi 作为 sidecar 二进制分发。

### 产品能力

- [ ] 实现 fork 分支能力 UI。
- [ ] 实现 thinking level 切换 UI。
- [ ] 明确左侧会话列表在 `--no-session` 禁用持久化时的最终交互方案。

## 验收清单

- [ ] `npm run build` 通过 TypeScript 严格检查。
- [ ] `npm run electron:dev` 能启动 Vite dev server 与 Electron 窗口。
- [ ] 快速崩溃的 pi stderr 不丢失，前端能显示错误状态。
- [ ] 普通对话流不误触发地灾上传卡片。
- [ ] 明确地灾研判请求能完成上传、阶段流、A2UI 卡片、报告、图表内联与导出。
- [ ] 切换会话后报告图表与导出询问仍能恢复。
- [ ] 导出只弹保存路径对话框，不打开默认浏览器或应用内空白窗口。
- [ ] Windows 下停止 pi 能清理完整进程树。
