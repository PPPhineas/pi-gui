# Pi RPC 到 React A2UI 流程

当前项目中，Pi 不直接渲染 React，也不内置 A2UI 组件。Pi agent 只通过 JSONL-over-stdio RPC 输出结构化事件；Electron/React GUI 负责解析事件、转换为 A2UI surface，并用本地 React 组件 catalog 渲染。

```mermaid
flowchart TD
  User["用户输入 prompt"] --> Pi["Pi agent 子进程<br/>pi --mode rpc"]

  Pi -->|"JSONL stdout<br/>setWidget 或 extension_ui_request"| Client["PiRpcClient<br/>解析 RPC 行与事件"]

  Client -->|"普通 agent 事件"| Reducer["conversation-reducer<br/>维护对话流状态"]
  Client -->|"extension_ui_request"| Reducer

  Reducer -->|"setWidget.widget.components"| Surface["A2UI surface<br/>{ surfaceId, components, dataModel }"]
  Surface --> Message["对话项<br/>{ kind: a2ui, surface }"]

  Message --> Renderer["A2uiRenderer<br/>按 components 构建组件树"]
  Renderer --> Catalog["A2UI catalog<br/>type -> React 组件"]

  Catalog --> FileUpload["file_upload<br/>上传 GeoJSON/KML/Shapefile"]
  Catalog --> Cards["risk_card / hazard_card<br/>key_points_list / recommendation_actions"]
  Catalog --> Charts["chart_pie / chart_bar / chart_map"]
  Catalog --> Export["export_prompt"]

  FileUpload -->|"选择文件"| GeoImport["parseGeoFile<br/>前端解析灾圈边界"]
  GeoImport -->|"geometry_ready action"| Panel["PiChatPanel<br/>处理 A2UI action"]
  FileUpload -->|"generate_report action"| Panel

  Panel -->|"streamRiskReport POST<br/>/api/v1/risk-report/stream"| Backend["GeoSafeAIStudio FastAPI"]
  Backend -->|"SSE stage / a2ui / done / error"| Panel

  Panel -->|"risk-event"| Reducer
  Reducer --> Stages["risk-stages<br/>研判进度"]
  Reducer --> Report["risk-report<br/>Markdown 报告"]
  Reducer --> ChartSurface["图表 A2UI surface"]

  Report --> Markdown["Markdown 渲染"]
  ChartSurface --> InlineCharts["报告内图表占位<br/>替换为 ECharts A2UI"]
  Export -->|"export_report action"| Bundle["打开离线包下载地址"]
```

## 关键约定

- Pi 侧只需要发 JSON 事件，不需要了解 React 组件实现。
- GUI 侧只渲染 catalog 白名单中的 A2UI 组件；未知类型会降级为占位。
- `file_upload` 的文件解析在前端完成，解析结果通过 `generate_report` action 交给 `PiChatPanel`。
- 地灾报告生成不走 Pi RPC，而是由前端直接调用 GeoSafeAIStudio 的 SSE 接口。
- 报告中的统计图由 Markdown 图片占位和最近的图表 A2UI surface 匹配后，替换为本地 ECharts 组件。
