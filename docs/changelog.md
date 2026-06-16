# Changelog — A2UI 接入

## 2026-06-16 — 清理默认开发密钥

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/PiChatPanel.tsx` | 清空开发默认配置中的明文 API key，避免初始化 Git 仓库时把真实密钥写入提交历史 |

## 2026-06-16 — 增加报告批注修改方案文档

### 新增

| 文件 | 说明 |
|---|---|
| `docs/增加批注修改功能.md` | 记录报告预览段落级批注、后端二次修订生成新版本、前端版本切换与导出当前版本的实现方案 |

## 2026-06-16 — 修复报告预览占位渲染

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/Chart.tsx` | 调整 ECharts 饼图/环图布局：标题顶部留白、图心下移、半径缩小，避免标题与图形内容重合 |
| `src/lib/a2ui/catalog/ChartPie.tsx` | 同步旧版 `chart_pie` 兼容组件的饼图/环图布局参数 |
| `src/components/Markdown.tsx` | 报告正文内联 A2UI 只替换图表组件，移除 `[card:risk_card]` 等调试徽章；非图表或缺失占位标记静默过滤，保留报告原始 Markdown 图片/SVG 渲染，避免渲染前摘要尾部出现空白占位组件 |
| `src/lib/a2ui/ChartInline.tsx` | `a2ui:` 精确占位只允许匹配图表组件；原始报告图片加载失败时不再插入 `[图片加载失败] map_figure` 等可见错误文本 |
| `src/panels/PiChatPanel.tsx` | 聊天流报告预览同步重写 `/static/...` 图片地址到研判服务，确保地图 SVG/PNG 等非图表图件可直接按报告 Markdown 渲染 |
| `src/styles/global.css` | 将饼图/环图容器高度提高到 220px，为标题、图形和图例提供稳定布局空间 |

## 2026-06-15 — 补充用户意图识别机制说明

### 新增

| 文件 | 说明 |
|---|---|
| `docs/用户意图识别机制.md` | 记录当前项目的意图识别链路：普通对话由 pi agent 判断，地灾研判通过 `[TRIGGER_GEO_UPLOAD]` 标记触发，前端负责 RPC 事件分发与 A2UI 渲染 |

## 2026-06-15 — 根据 changelog 整理任务清单

### 新增

| 文件 | 说明 |
|---|---|
| `task.md` | 根据 `docs/changelog.md` 汇总已完成任务、待办事项与验收清单，方便后续继续推进 Electron、A2UI 与地灾研判相关工作 |

## 2026-06-13 — 隐藏报告内联图表调试徽章

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/ChartInline.tsx` | 移除报告内联 ECharts 前的 `[chart:组件ID]` 调试文本，预览报告只展示图表本体 |

## 2026-06-13 — 移除报告图表替换后的残留图片错误提示

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/ChartInline.tsx` | 已匹配到 A2UI 图表时不再同时渲染原始 Markdown 图片，避免图片加载失败提示与 ECharts 重叠显示 |
| `src/styles/global.css` | 内联图表容器改为正常文档流渲染，不再使用静态图片覆盖层布局 |

## 2026-06-13 — 修复报告预览图表占位符匹配

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/ChartInline.tsx` | 图表内联替换兼容 `chart` 与 `chart_*` 类型，并对图片 `src`、`alt` 和组件 ID 做规范化匹配，避免文件名/占位符差异导致回落为静态图片 |
| `src/lib/a2ui/catalog/Chart.tsx` | 清理未使用的 import 与参数，确保严格 TypeScript 检查通过 |
| `src/components/Markdown.tsx` | `<!--a2ui:xxx-->` 占位符 ID 支持短横线、点号和冒号 |
| `src/panels/PiChatPanel.tsx` | 对话流报告回溯图表 surface 时复用统一图表类型判断 |
| `src/panels/RiskPanel.tsx` | 独立研判面板调试信息复用统一图表类型判断 |

## 2026-06-13 — 修复地灾研判报告 A2UI 占位符未替换

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/RiskPanel.tsx` | `hasA2uiContent` 不再按固定类型白名单过滤，改为 `components.length > 0`，避免 `chart_pie`/`chart_bar`/`chart_map` 等兼容类型被误判导致 surface 未传入 Markdown |
| `src/components/Markdown.tsx` | `renderSegments` 中 `<!--a2ui:xxx-->` 标记找不到对应组件时，渲染降级占位提示（组件 ID + 可用组件清单），替代原先的静默丢弃 |
| `src/styles/global.css` | 新增 `.a2ui-missing` 降级占位样式 |

## 2026-06-12 — 地灾能力包迁移方案

### 新增

| 文件 | 说明 |
|---|---|
| `docs/能力包方案.md` | 新增面向 OpenClaw 生态的地灾增强能力包方案，明确能力包结构、宿主适配器契约、OpenClaw skill 触发协议、claw-proxy 接入步骤与验收清单 |

## 2026-06-12 — 导出保存路径对话框

### 修改

| 文件 | 说明 |
|---|---|
| `electron/main.cjs` | 将导出从 `shell.openExternal` 改为主进程原生 `showSaveDialog` + HTTP(S) 流式下载，点击导出只弹保存路径框，不再调用默认浏览器 |
| `electron/preload.cjs` | 将导出桥接改为 `window.piGui.downloadFile(url, suggestedName)` |
| `src/vite-env.d.ts` | 补充 `downloadFile` 返回类型 |
| `src/panels/PiChatPanel.tsx` | 对话流报告导出改为应用内下载，并显示完成、取消或失败提示 |
| `src/panels/RiskPanel.tsx` | 独立研判面板导出改为应用内保存路径对话框下载 |

## 2026-06-12 — 应用窗口名更新

### 修改

| 文件 | 说明 |
|---|---|
| `electron/main.cjs` | 将 Electron BrowserWindow 标题改为 `GeoSafeAIStudio`，并同步 Windows AppUserModelID |
| `src/components/TitleBar.tsx` | 自定义标题栏显示名改为 `GeoSafeAIStudio` |
| `index.html` | HTML 文档标题改为 `GeoSafeAIStudio` |
| `package.json` | 打包应用 `productName` 与 `appId` 更新为 GeoSafeAIStudio 命名 |

## 2026-06-12 — 导出空白窗口修复

### 修改

| 文件 | 说明 |
|---|---|
| `electron/main.cjs` | 新增受控 `shell:open-external` IPC，通过 Electron `shell.openExternal` 打开 HTTP(S) 导出链接，避免创建应用内空白窗口 |
| `electron/preload.cjs` | 向渲染进程暴露 `window.piGui.openExternal` |
| `src/vite-env.d.ts` | 补充 `openExternal` 桥接类型 |
| `src/panels/PiChatPanel.tsx` | 对话流报告导出改走主进程外部打开，不再使用 `window.open` |
| `src/panels/RiskPanel.tsx` | 独立研判面板导出入口改为按钮调用 `openExternal`，避免 target blank 空窗口 |

## 2026-06-12 — A2UI 流程文档

### 新增

| 文件 | 说明 |
|---|---|
| `docs/流程.md` | 新增 Pi RPC 到 React A2UI 的 Mermaid 流程图，说明 setWidget、A2UI surface、组件渲染、文件上传、SSE 研判与报告图表替换链路 |

## 2026-06-12 — 地灾研判触发意图收窄

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/PiChatPanel.tsx` | 收窄 `[TRIGGER_GEO_UPLOAD]` 系统提示触发条件：仅明确执行地灾/灾圈研判任务时触发，方法/流程/原理咨询正常回答 |
| `.opencode/skills/geo-risk-assessment/SKILL.md` | 将 skill 触发条件从“提及关键词”改为“地灾主题 + 明确执行研判任务”，补充应触发与不应触发示例 |

## 2026-06-12 — 应用图标更新

### 修改

| 文件 | 说明 |
|---|---|
| `electron/main.cjs` | 为 `BrowserWindow` 显式设置应用图标，并在 Windows 设置 AppUserModelID，确保任务栏使用自定义图标 |
| `build/icons/icon.png` | 替换为无电路、无黄色预警符号的“地灾预警智能工作站”符号化现代扁平科技风应用图标，1024x1024，透明圆角外缘 |
| `build/icons/icon.ico` | 基于简化后的新图标重新生成 Windows 多尺寸 ICO 打包资产 |
| `build/icons/icon.icns` | 基于简化后的新图标重新生成 macOS ICNS 打包资产 |

### 新增

| 文件 | 说明 |
|---|---|
| `build/icons/geohazard-workstation-icon.png` | 保留一份语义化命名的 1024x1024 PNG 图标源文件，便于后续设计迭代 |

## 2026-06-12 — 珍珠白主题

### 修改

| 文件 | 说明 |
|---|---|
| `src/styles/global.css` | 将全局设计令牌切换为珍珠白主题：新增珍珠白应用背景、实色表面、柔和冷灰边框、代码块背景与低强度阴影 |
| `src/App.css` | 应用主背景改为珍珠白；统一面板、输入框、消息气泡、Toast、Modal、代码块等局部样式使用新主题 token |

## 2026-06-12 — 灾害研判报告展示修正

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/PiChatPanel.tsx` | 对话流中的 A2UI 图表组件不再提前独立渲染；报告正文从会话消息中回溯最近的图表 surface，切换会话后仍可恢复图表内联替换 |
| `src/panels/RiskPanel.tsx` | 独立研判面板仅渲染非图表 A2UI 组件；离线包与附件入口从 `download` 改为导出打开 |
| `src/App.css` | 限制 Markdown 报告内图片最大宽高，防止瓦片地图 PNG/SVG 等图件超出报告版心 |

## 2026-06-12 — 会话恢复与 A2UI 注入去重

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/conversation-reducer.ts` | 新增 `load-session` 原子恢复动作；恢复与保存时去重 `geo-upload` 上传组件；空持久化内容会清理旧 localStorage key |
| `src/panels/PiChatPanel.tsx` | 上传组件注入改为按当前会话内容判定，避免重载会话重复注入；研判流使用最新 `dispatch`，确保报告、阶段和 A2UI surface 写入当前会话持久化 |

## 2026-06-12 — 报告图件与导出提示

### 新增

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/ExportPrompt.tsx` | 报告预览后显示导出询问卡片，用户确认后触发 `export_report` 动作 |

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/ChartInline.tsx` | 仅将统计图 `chart_pie` / `chart_bar` 替换为 ECharts；`map_figure` / `chart_map` 等地图图件保持原始 Markdown 图片渲染 |
| `src/lib/a2ui/catalog/index.tsx` | 注册 `export_prompt` 组件 |
| `src/lib/conversation-reducer.ts` | 收到报告完成事件后追加导出询问 A2UI surface，并持久化到当前会话 |
| `src/panels/PiChatPanel.tsx` | 报告事件携带完整 payload；处理 `export_report` 动作并打开离线包导出地址 |
| `src/styles/global.css` | 增加导出询问卡片操作区样式 |

## 2026-06-12 — 移除侧边灾圈研判入口

### 修改

| 文件 | 说明 |
|---|---|
| `src/App.tsx` | 移除左侧 activity rail 的“灾圈研判”标签与独立 RiskPanel 挂载，侧栏仅保留 pi 对话入口 |

## 2026-06-12 — 报告正文渲染性能优化

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/Markdown.tsx` | 支持延迟挂载 Markdown 与按需关闭 `rehype-highlight`，延迟期间显示处理提示 |
| `src/panels/PiChatPanel.tsx` | 报告正文使用 memoized 组件渲染，禁用代码高亮并显示“正在处理报告正文…” |
| `src/panels/RiskPanel.tsx` | 独立研判报告正文同样禁用代码高亮并显示处理提示 |
| `src/App.css` | 新增报告正文处理提示样式 |

## 2026-06-12 — 报告处理提示可见性修正

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/Markdown.tsx` | 延迟渲染从下一帧改为固定最小 300ms，确保“正在处理报告正文…”能被绘制 |
| `src/lib/conversation-reducer.ts` | `risk-report` 消息携带 `reportId`，不再额外追加独立导出提示消息 |
| `src/panels/PiChatPanel.tsx` | 导出询问改为报告消息内部渲染，避免自动滚动跳过正文 loading 提示 |
| `src/panels/RiskPanel.tsx` | 报告正文延迟渲染同步使用 300ms |
| `src/App.css` | 为报告处理提示增加 spinner，并补充报告内导出卡片间距 |

## 2026-06-12 — 报告 loading 前置

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/conversation-reducer.ts` | 新增临时 `risk-rendering` 消息，正式报告写入前先显示轻量处理提示 |
| `src/panels/PiChatPanel.tsx` | 收到研判完成事件后先插入“正在处理报告正文…”提示，600ms 后再提交大报告正文，避免同步处理大 Markdown 前没有可见反馈 |

## 概述

将 A2UI（声明式 JSON UI）接入 pi-gui，GeoSafeAIStudio 后端通过 SSE 流产出 A2UI 交互界面，pi-gui 前端渲染为 Fluent 风格控件。

**传输**: SSE（复用 `POST /api/v1/risk-report/stream`）  
**事件名**: `a2ui`  
**回传端点**: `POST /api/v1/a2ui/action`  
**首批组件**: `risk_card` / `hazard_card` / `key_points_list` / `recommendation_actions`

---

## 新增文件

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/types.ts` | `A2uiSurface` / `A2uiComponent` / `A2uiAction` / `A2uiPatch` 类型定义 |
| `src/lib/a2ui/parser.ts` | `applyPatch` — A2UI 增量合并（stubbed，基础增删改） |
| `src/lib/a2ui/A2uiRenderer.tsx` | 递归渲染器 + `DataModel` context，`onAction` 回调 |
| `src/lib/a2ui/index.ts` | 公共导出：`A2uiRenderer` / 类型 / `applyPatch` |
| `src/lib/a2ui/catalog/index.tsx` | 组件白名单 registry + 未知组件 `Fallback` 降级；图表组件懒加载（`import()` 动态导入，避免 ECharts 模块失败导致白屏） |
| `src/lib/a2ui/catalog/RiskCard.tsx` | `risk_card` — 整体风险等级卡片 |
| `src/lib/a2ui/catalog/HazardCard.tsx` | `hazard_card` — 主要灾害类型卡片 |
| `src/lib/a2ui/catalog/KeyPointsList.tsx` | `key_points_list` — 重点点位列表（可折叠 + 点击回调） |
| `src/lib/a2ui/catalog/RecommendationActions.tsx` | `recommendation_actions` — 分级建议操作按钮（紧急/近期/常规） |
| `src/lib/a2ui/catalog/ChartPie.tsx` | `chart_pie` — ECharts 饼图（灾害类型分布等） |
| `src/lib/a2ui/catalog/ChartBar.tsx` | `chart_bar` — ECharts 柱状图（规模/预警等级分布等） |
| `src/lib/a2ui/catalog/ChartMap.tsx` | `chart_map` — ECharts 交互地图（灾圈边界 + 点位 + 连片带 + KDE 热点，缩放/拖拽） |
| `src/lib/a2ui/catalog/FileUpload.tsx` | `file_upload` — 内联文件上传组件（拖拽/点击 + `parseGeoFile` 解析 + 解析状态展示 + 生成报告按钮） |
| `src/lib/a2ui/ErrorBoundary.tsx` | ErrorBoundary 类组件，包裹 A2uiRenderer 防止图表异常导致整个应用白屏 |
| `src/lib/a2ui/ChartInline.tsx` | Markdown 内联图表替换：`renderChartImg` / `matchChart`，将报告中的 PNG 图片映射到 A2UI ECharts 组件（约定 ID=占位符名） |
| `.opencode/skills/geo-risk-assessment/SKILL.md` | OpenCode skill：教 agent 识别灾圈意图并触发文件上传 |

## 修改文件

| 文件 | 改动 |
|---|---|
| `src/lib/risk-api.ts` | `RiskEventType` 新增 `"a2ui"`；新增 `sendA2uiAction()` 函数 |
| `src/lib/pi-rpc-client.ts` | `PiRpcClientCallbacks` 新增 `onExtensionUI` 回调；`handleLine` 分叉 `extension_ui_request` 事件 |
| `src/lib/conversation-reducer.ts` | 新增 `kind: "a2ui"` / `"risk-stages"` / `"risk-report"`；`applyPiEvent` 新增 `setWidget` handler；`ConversationAction` 新增 `inject-a2ui` / `risk-event` |
| `src/components/Markdown.tsx` | 新增 `a2uiSurface` prop，img 渲染时通过 `renderChartImg` 将 PNG 图件替换为 ECharts 内联图表 |
| `src/panels/PiChatPanel.tsx` | 导入 `A2uiRenderer` + `ErrorBoundary` + `streamRiskReport`；`handleSend` 原样发消息给 pi；`useEffect` 检测 pi 回复中的 `[TRIGGER_GEO_UPLOAD]` 标记（仅在流式结束后扫描）；`handleRiskGenerate` 直接调 SSE 流式研判并在对话流内联显示进度/报告；渲染 `risk-stages` / `risk-report` / `a2ui` 消息类型；DEV_DEFAULTS 注入 `--append-system-prompt` 教 pi 输出标记；新建会话重置 `geoTriggeredRef` |
| `src/panels/RiskPanel.tsx` | 导入 `A2uiRenderer`；`handleEvent` 新增 `case "a2ui"`；报告区 A2UI 条件渲染 + action 回传 |
| `src/App.tsx` | 移除 `riskGeometry` 状态和 `onNavigateToRisk` 回调（研判改为对话内联） |
| `src/styles/global.css` | 附加 A2UI 组件完整样式 + ECharts 图表容器样式 + 文件上传样式 + 内联图表样式 |
| `src/App.css` | 新增 `.msg-a2ui` 样式 |
| `package.json` | 新增 `echarts` 依赖 |
| `vite.config.ts` | `host` 默认值从 `false` 改为 `"127.0.0.1"`（Windows 上 Vite 默认绑 IPv6，Tauri 用 IPv4 连不上，导致 "Waiting for dev server" 卡住）；移除未使用的 `@ts-expect-error` |

## 数据流

### RiskPanel（独立面板）
```
SSE: event: a2ui → risk-api.ts → RiskPanel.handleEvent
                                      │
                                      ▼
                              A2uiRenderer (递归渲染)
                                      │
                              用户点击 → sendA2uiAction()
                                      │
                              POST /api/v1/a2ui/action
```

### PiChatPanel（对话内联研判）
```
用户: "分析泥石流隐患"
  → pi 回复含 [TRIGGER_GEO_UPLOAD]
  → useEffect 检测 → inject-a2ui → FileUpload 卡片
  → 用户选文件 → 点生成报告
  → handleRiskGenerate → streamRiskReport (SSE)
  → risk-event dispatches: stage → a2ui → report
  → 对话流内联: 进度步进 ✓ → A2UI 研判卡片 → Markdown 报告（含 ECharts 图表内联）
```

### 图表内联替换
```
Markdown 报告含 ![type](...chart_type_distribution.png)
  → Markdown img 组件 → renderChartImg
  → matchChart(src, a2uiSurface) → 按 ID 约定匹配 A2UI 图表组件
  → 内联 <A2uiRenderer surface={{...surface, components:[matchedChart]}} />
  → ECharts 交互图表替代静态 <img>
```

---

## 2026-06-12 — Electron 迁移副本

### 新增

| 文件 | 说明 |
|---|---|
| `electron/main.cjs` | Electron main process：创建无边框窗口、spawn pi RPC 子进程、转发 stdout/stderr/exit、扫描与删除会话文件、清理进程树 |
| `electron/preload.cjs` | 通过 `contextBridge` 暴露 `window.piGui`，封装 pi RPC、会话管理和窗口控制 IPC |
| `build/icons/*` | Electron builder 使用的应用图标 |

### 修改

| 文件 | 说明 |
|---|---|
| `package.json` / `package-lock.json` | 移除 Tauri 依赖与脚本，加入 Electron 开发/打包脚本与依赖 |
| `src/lib/pi-rpc-client.ts` | 从 Tauri `invoke/listen` 改为 Electron preload bridge |
| `src/components/TitleBar.tsx` / `src/App.css` | 窗口按钮改用 Electron bridge，拖拽区改用 `-webkit-app-region` |
| `src/vite-env.d.ts` | 新增 `window.piGui` 类型声明 |
| `vite.config.ts` | 去除 Tauri 专用注释与 watch 配置，保留固定 1420 端口 |
| `README.md` / `AGENTS.md` | 更新为 Electron 架构与开发命令 |

### 移除

| 路径 | 说明 |
|---|---|
| `src-tauri/` | Electron 版本不再需要 Rust/Tauri 桥接层 |
| `.cargo/` | Electron 版本不再需要 Cargo 配置 |
| `public/tauri.svg` | 移除 Tauri 模板资源 |
