# Changelog — A2UI 接入
## 2026-07-09 — 灾圈研判面板集成对接

**变更说明**:
- `src/App.tsx`: 注册灾圈研判面板为工作台第二个功能面板，左侧 activity rail 新增「灾圈研判」入口（AlertTriangle 图标）。
- `src/lib/risk-api.ts`: 新增独立能力 API 客户端（§3.5）：GIS 空间/DEM 分析、分类统计与威胁汇总、变形趋势分析、预警历史汇总、分灾种专项分析；新增对话式修订 `revise-chat` 端点。
- `src/lib/risk-api.ts`: 修正 SSE 流式解析，收到 `done` / `error` 后立即结束读取，兼容 CRLF 与多行 `data:`，并补齐 `conversation` 事件类型。
- `docs/灾圈监测点风险研判_前端集成对接说明.md`: 新增灾圈监测点风险研判的前端集成与接口对接说明。

**验证**:
- `npm run build` 通过；仍有 Vite 大 chunk 提醒。

---
## 2026-07-02 — 普通对话动态生成追问建议

**变更说明**:
- `src/panels/PiChatPanel.tsx`: 扩展 pi system prompt，要求模型在每次普通回答末尾输出基于当前回答动态生成的 `<followup_suggestions>` JSON 块；触发上传流程时不输出该块。
- `src/components/Markdown.tsx`: 解析并隐藏模型输出的追问建议块，在回复末尾渲染为可点击追问链接；流式过程中未闭合的建议块也会被隐藏。
- `src/App.css`: 增加普通 Markdown 回复末尾建议追问链接样式。

**验证**:
- `npm run build` 通过；仍有 Vite 大 chunk 提醒。

---## 2026-07-02 — 建议追问追加到对话结尾

**变更说明**:
- `src/components/RiskConversationView.tsx`: 将快捷追问从按钮组改为追加在对话结尾的“你可以继续问”链接组，点击后仍填入追问 prompt。
- `src/App.css`: 移除右侧列布局，增加对话结尾链接态、hover/focus 样式，让建议追问更接近 ChatGPT/千问在回复末尾给出的可点击追问提示。

**验证**:
- `npm run build` 通过；仍有 Vite 大 chunk 提醒。

---
## 2026-07-01 — 切换 pi 默认模型到院内 DS4 Flash

### 修改

| 文件 | 说明 |
|---|---|
| `extensions/ds4-flash-provider.ts` | 新增 pi extension，注册院内 OpenAI-compatible `ds4-flash` provider，base URL 指向院内 `/xinfer/v1`，模型为 `deepseek-v4-flash` |
| `src/panels/PiChatPanel.tsx` | 默认启动参数加载 DS4 Flash provider extension，并通过环境变量注入院内密钥，默认选择 `ds4-flash/deepseek-v4-flash` |
| `package.json` | electron-builder 文件清单加入 `extensions/**/*`，避免打包时遗漏本地 provider extension |

### 验证

- `npm run build` 通过。
- `pi --extension ... --list-models ds4` 可列出 `ds4-flash/deepseek-v4-flash`（沙箱下有用户目录 lock 权限警告）。

## 2026-06-29 — 优化 A2UI 图表悬浮提示空间

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/Chart.tsx` | 统一 ECharts tooltip 配置，允许浮层跳出图表容器并限制最大宽度、自动换行，避免鼠标悬停信息卡片被裁剪 |
| `src/styles/global.css` | 放宽 Markdown 内联 A2UI 图表最大宽度；折线/柱线组合图最大宽度提升到 920px，并允许 overlay overflow 可见 |

### 验证

- `npm run build` 通过。
- `pi --extension ... --list-models ds4` 可列出 `ds4-flash/deepseek-v4-flash`（沙箱下有用户目录 lock 权限警告）。

## 2026-06-29 — A2UI 图表支持折线与柱线组合

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/Chart.tsx` | 注册 ECharts `LineChart`，新增 `chartType: "line"` 与 `chartType: "barLine"` 渲染器，支持重点点位趋势折线图和雨量-变形双轴图 |
| `src/styles/global.css` | 为 `.chart-line.a2ui-chart`、`.chart-barLine.a2ui-chart` 设置 300px 高度，避免时序图在报告内联预览中被压缩 |

### 验证

- `npm run build` 通过。
- `pi --extension ... --list-models ds4` 可列出 `ds4-flash/deepseek-v4-flash`（沙箱下有用户目录 lock 权限警告）。

## 2026-06-17 — 修复裸 Shapefile 解析 API 调用

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/geo-import.ts` | `shpjs@6` 的 `parseShp` 改为使用命名导出，修复上传 `.shp` 文件时报 `shp.parseShp is not a function` |

## 2026-06-17 — 修复切会话后报告历史版本清单丢失

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告版本缓存升级为保存版本清单、当前选中版本、各版本正文与附件，并跳过挂载时首次空保存；修订成功后立即把新版本写入本地版本清单，避免切换会话返回后只剩最新版 |

## 2026-06-17 — 持久化报告历史版本正文

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告各版本正文与附件按 `reportId` 写入 localStorage，切换会话返回后仍可从本地缓存切换查看历史版本，避免后端只返回最新版正文时旧版本内容丢失 |

## 2026-06-17 — 批注定位支持跳转到修订后段落

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/Markdown.tsx` | 为可批注正文块增加 `data-block-index`，批注创建时记录正文块序号 |
| `src/components/RiskReportViewer.tsx` | 批注定位在原 id 和文本相似匹配失败后，按原正文块序号跳转到新版报告中的对应段落，支持正文被改写后的定位 |

## 2026-06-17 — 修复批注缓存被空状态覆盖

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告组件挂载或 reportId 切换时跳过批注加载前的首次保存，避免空批注状态覆盖 localStorage 中已持久化的历史批注 |

## 2026-06-17 — 持久化报告批注状态

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 批注列表按 `reportId` 写入 localStorage 并在报告重新挂载时恢复，避免切换会话返回后历史批注信息丢失 |

## 2026-06-17 — 修复已应用批注无法定位正文

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/Markdown.tsx` | 为可批注正文块补充 `data-block-text`，供批注提交生成新版报告后进行文本回退定位 |
| `src/components/RiskReportViewer.tsx` | 批注卡点击定位先按原 block id 查找，找不到时根据批注原文匹配当前报告中最接近的正文块并滚动定位，修复已应用批注因正文改写无法跳转的问题 |

## 2026-06-17 — 让 agent 记住前端生成的风险报告

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/conversation-reducer.ts` | 新增隐藏 `risk-context` 会话项并持久化，用于保存前端上传文件并调用后端生成报告后的精简上下文 |
| `src/panels/PiChatPanel.tsx` | 报告完成后从后端 payload 生成 reportId、点位数、风险等级、重点点位和建议等上下文；后续发送普通 chat 时透明附加给 pi agent，UI 仍只显示用户原始输入 |

## 2026-06-17 — 修复报告后继续对话切会话丢失

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/conversation-reducer.ts` | 会话 localStorage 缓存从仅保存报告/A2UI 扩展为保存完整前端对话快照；切换会话恢复时若本地快照包含比 pi 会话文件更多的已显示 chat 内容，则优先恢复快照，避免报告输出后继续对话在快速切换会话时丢失 |

## 2026-06-17 — 修复重点关注点位表格 raw Markdown

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/List.tsx` | 通用 A2UI 列表单元格检测到 Markdown 表格语法时改用 `react-markdown` + `remark-gfm` 渲染，并将行容器改为可访问的 `div role="button"`，允许单元格内合法承载表格块 |
| `src/styles/global.css` | 增加列表单元格内 Markdown 表格样式和键盘焦点样式，避免重点关注点位表格撑破卡片 |

## 2026-06-17 — 修复 A2UI 文本 Markdown 表格渲染

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/Text.tsx` | A2UI 文本组件从简化手写 Markdown 渲染改为 `react-markdown` + `remark-gfm`，补齐表格等 GFM 语法支持 |
| `src/styles/global.css` | 增加 A2UI 文本卡片内 Markdown 表格的边框、内边距与横向滚动样式 |

## 2026-06-16 — 移除报告 A2UI 空白占位

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告结构化卡片区不再把 `map` 当作普通卡片展示，避免地图空数据在“分级建议措施”和“数据局限说明”之间形成空白块 |
| `src/panels/PiChatPanel.tsx` | 对话内联 A2UI 类型判断同步把 `map` 归为图表类，不作为提前展示卡片 |
| `src/lib/a2ui/A2uiRenderer.tsx` | 增加空数据组件过滤，card/list/text/image 缺少可渲染数据时不再留下外层空白 wrapper |

## 2026-06-16 — 修复数据局限说明卡片内容错位

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/Text.tsx` | `text` 类型 A2UI 组件改为完整卡片结构，`text_limitations` 默认标题为“数据局限说明”，内容渲染在卡片内部 |
| `src/styles/global.css` | 调整文本卡片内边距和首尾段落间距，避免正文看起来脱离卡片 |

## 2026-06-16 — 持久化上传组件提交状态

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/FileUpload.tsx` | 上传组件支持从 `props.submitted` 恢复“已提交生成报告”状态，生成报告动作携带 submitted 标记 |
| `src/lib/conversation-reducer.ts` | 新增 `mark-geo-upload-submitted` 动作，把当前会话中的 geo-upload surface 标记为已提交并随会话持久化 |
| `src/panels/PiChatPanel.tsx` | 点击上传卡片“生成报告”时同步标记上传组件已提交，切换会话再回来不再回退到可上传状态 |

## 2026-06-16 — A2UI 卡片等待报告整体展示

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/PiChatPanel.tsx` | 对话内联研判先缓存 SSE `a2ui` 事件，等 `done` 后再随报告处理状态挂入，避免 AI 研判卡片早于报告正文展示 |
| `src/components/RiskReportViewer.tsx` | 报告查看器统一在正文准备完成后展示非图表 A2UI 卡片、正文、批注与导出操作 |
| `src/App.css` | 增加报告内 A2UI 卡片区间距 |

## 2026-06-16 — 报告查看器整体等待后展示

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告正文未准备完毕时整个查看器只显示处理中提示，版本栏、批注栏、导出按钮和正文等内容准备完成后再一次性展示 |

## 2026-06-16 — 上传组件生成后锁定状态

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/a2ui/catalog/FileUpload.tsx` | 点击“生成报告”后上传组件进入提交状态，只显示“已提交生成报告”提示，不再回退到上传/重新选择状态 |

## 2026-06-16 — 避免批注输入触发图表重绘

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 将报告正文渲染拆为 memo 组件，批注卡片输入仅更新右侧批注栏，不再触发 Markdown/A2UI/ECharts 预览重绘 |

## 2026-06-16 — 报告内容统一渲染后展示

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 报告正文、A2UI 图表和批注栏改为外层统一等待渲染准备，完成后整体展示，避免内容逐块露出 |
| `src/App.css` | 新增报告正文统一处理中的 loading 样式 |

## 2026-06-16 — 优化流式阶段进行中状态

### 修改

| 文件 | 说明 |
|---|---|
| `src/panels/PiChatPanel.tsx` | 对话内联研判阶段的最后一项在运行中显示闪烁绿点，有后续报告结果后再显示完成符号 |
| `src/panels/RiskPanel.tsx` | 独立研判面板阶段进度同步使用运行中闪烁绿点、已完成阶段显示完成符号 |
| `src/App.css` | 新增与完成图标同尺寸的绿色闪烁圆点动画 |

## 2026-06-16 — 批注卡片支持正文定位

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/Markdown.tsx` | 为可批注正文块添加稳定 DOM id，供批注卡片定位 |
| `src/components/RiskReportViewer.tsx` | 点击右侧批注卡时滚动到对应正文段落并设置当前高亮 |

## 2026-06-16 — 精简批注应用处理中反馈

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 移除批注栏内额外处理中提示，仅保留提交按钮上的旋转动画和状态文案 |
| `src/App.css` | 移除不再使用的批注栏处理中提示样式 |

## 2026-06-16 — 批注应用增加处理中反馈

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 应用批注生成新版时显示旋转图标和“正在生成新版…”状态，并禁用批注输入/删除防止重复提交 |
| `src/App.css` | 新增批注栏处理中提示样式 |

## 2026-06-16 — 批注改为右侧多条旁注

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 批注模式改为 Word 式右侧批注栏：点击多个正文块会生成多个批注卡，可一次填写多条并统一提交生成新版 |
| `src/components/Markdown.tsx` | 增加当前批注块高亮参数，正文块点击后与右侧批注卡联动 |
| `src/App.css` | 新增正文与右侧批注栏双栏布局、批注卡、当前块高亮和窄屏回退样式 |

## 2026-06-16 — 修复批注模式无法输入

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 批注不再依赖 `window.prompt`，改为报告底部内联输入表单，点击批注块后可见填写并保存 |
| `src/components/Markdown.tsx` | 批注模式扩展到标题、段落和列表项，点击可选中批注块，右键入口继续保留 |
| `src/App.css` | 增加批注输入表单与选中段落反馈样式 |

## 2026-06-16 — 增加可见批注模式入口

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 在报告工具栏增加“批注模式”按钮，开启后点击报告段落即可添加批注意见 |
| `src/components/Markdown.tsx` | 支持批注模式下段落点击触发批注，同时保留右键批注入口 |
| `src/App.css` | 增加批注模式下段落 hover 与指针反馈样式 |

## 2026-06-16 — 移除固定经度区间提示

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/geo-import.ts` | 移除上传选区时 100–110°E 固定经度区间软提示，避免全国或非该区间数据误报；保留经纬度范围和 `(0,0)` 脏坐标提示 |

## 2026-06-16 — 增加报告压缩包导出入口

### 修改

| 文件 | 说明 |
|---|---|
| `src/components/RiskReportViewer.tsx` | 在报告数据导出区增加“导出压缩包”按钮，复用当前版本 `bundle` zip 导出地址 |
| `src/lib/a2ui/catalog/ExportPrompt.tsx` | 将报告导出提示文案改为“导出压缩包”，明确导出内容为 zip 包 |

## 2026-06-16 — 补齐灾圈研判前端对接契约

### 修改

| 文件 | 说明 |
|---|---|
| `src/lib/risk-api.ts` | 补齐报告版本查询、批注修订、按 `version_id` 导出离线包的 API 类型与 client 函数 |
| `src/lib/geo-import.ts` | 恢复对接文档要求的 100–110°E 经度软提示，并保留经纬度范围与 `(0,0)` 脏坐标提示 |
| `src/components/Markdown.tsx` | 增加风险报告段落级右键批注锚点与 open/applied 批注标记渲染 |
| `src/components/RiskReportViewer.tsx` | 新增复用报告查看器，统一处理版本刷新/切换、批注提交生成新版、按当前版本导出离线包和附件下载 |
| `src/panels/PiChatPanel.tsx` | 对话内联研判报告改用统一查看器，支持版本、批注和按版本导出 |
| `src/panels/RiskPanel.tsx` | 独立研判面板改用统一查看器，复用批注修订、版本与导出逻辑 |
| `src/lib/a2ui/catalog/Image.tsx` | A2UI image 组件对 `/static/...` 等相对资源统一拼接 `API_BASE_URL` |
| `src/lib/a2ui/catalog/List.tsx` | A2UI list 组件支持后端下发的 `props.title`，避免标题写死 |
| `src/lib/a2ui/catalog/ChartMap.tsx` | A2UI map 组件兼容文档承诺的无 `points` 数据场景，按边界与热点网格稳定渲染 |
| `src/App.css` | 新增报告版本栏、段落批注标记与批注列表样式 |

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
