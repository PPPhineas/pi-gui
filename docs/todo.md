# TODO · A2UI 接入计划与构想

> 目标：把 [A2UI](https://github.com/a2ui-project/a2ui) 接入 pi-gui（Tauri + React），
> 让 agent 能「说 UI」——发一段声明式 JSON 描述界面意图，前端渲染成交互控件，
> 用户操作再回传给 agent。本文是规划 + 构想，尚未落地。

---

## 1. A2UI 是什么（认知校准）

- **声明式 JSON UI 标准**：agent 发「UI 意图」的 JSON，不发可执行代码。
- **安全靠 catalog 白名单**：客户端维护一份**预先批准的组件目录**，把抽象类型
  （如 `type: "text-field"`）映射到自己的原生控件；不渲染原始 HTML、不 eval。
- **扁平组件列表 + id 引用 + data model**：便于 LLM 增量生成、渐进渲染；支持增量 patch。
- **与传输无关**：A2UI 只定义「UI 长什么样」，传输交给 AG-UI / A2A / 自定义通道。
- **现状**：官方 renderer 有 Lit / Flutter / Angular；**React 仍在 roadmap**（部分经
  AG-UI/CopilotKit）。版本 v0.8 公开预览，**spec 仍在演进**。

---

## 2. 总体形态

A2UI「spec 与传输分离」，所以 pi-gui 只需**一套渲染器 + 组件 catalog**，再插传输适配器喂它。

```
传输（任选/并存）             归一化 A2UI 文档          渲染
──────────────────────       ───────────────────       ────────────────────
pi RPC (setWidget/事件) ─┐
GeoSafeAIStudio SSE ─────┼─▶  A2UI parser  ─▶  A2uiRenderer + catalog ─▶ Fluent 控件
A2A / AG-UI 远端 agent ──┘   (flat + idref → tree)     (白名单 / schema 校验)
        ▲                                                    │
        └──────────────────── action 回传 ◀──────────────────┘  用户点击 / 填表
```

---

## 3. 新增模块与落点（`src/lib/a2ui/`）

- **类型 + parser**：按 repo `/specification` 定义类型；把「扁平组件列表 + id 引用 +
  data model」解析成可渲染树；支持增量 patch 合并。
- **组件 catalog / registry**：A2UI 抽象类型（text / button / text-field / select /
  card / list / checkbox …）→ 映射到 pi-gui 现有 **Fluent 组件**（复用
  `input` / `select` / `.btn-*` / `.card` 等样式）。
  - **安全红线**：严格白名单 + schema 校验 + 不渲染原始 HTML / 不 eval。
    这是 A2UI 的核心卖点，WebView 下尤其要守。未知组件优雅降级（占位/忽略）。
- **action 回传 + data model 双向绑定**：控件事件按 A2UI action 规范组装 → 经所选
  传输发回 agent；data model 变更走本地 state + patch。
- **挂载位置**：内联进消息流（agent 在回答中插入交互块）和/或一个常驻 widget 槽
  （对应 pi 的 `setWidget`）。

---

## 4. 传输怎么接（关键决策 — A2UI 不管这层）

- **A. 走 pi RPC（推荐起步）**：pi 已有双向通道；`extension_ui_request` 的
  **`setWidget`** 可携带 A2UI 文档，`pi-rpc-client.ts` 的 `handleLine` 已留钩子，
  动作经 `extension_ui_response` 回传。
  - 代价：需在 **pi 侧写一个扩展**，让 agent 真正产出 A2UI JSON 并经 setWidget 发出。
- **B. 走 GeoSafeAIStudio SSE**：后端发 A2UI 帧驱动（只读/表单）；回传需后端加 action
  端点（SSE 单向）。适合结构化研判表单/卡片。
- **C. 独立 A2UI / A2A 传输**：pi-gui 加一个 A2UI client（类似 `src/lib/risk-api.ts`），
  走 AG-UI/A2A，与 pi / 后端平行。
- 三者**共用同一渲染器 / catalog**。

---

## 5. React renderer 的现实（官方无稳定版）

- **自建精简 React renderer**（按 `/specification`，贴合 Fluent）——可控、最契合现有
  轻量自建架构。**推荐**。
- vendor 官方 **Lit** renderer，用 web component 包进 React——快，但样式/交互整合糙。
- 经 **AG-UI / CopilotKit**——引入较重依赖栈，与现有自建架构不太搭。

---

## 6. 渐进路径

1. **先接 pi 现有 `extension_ui_request` 四对话框**（select / confirm / input / editor）：
   最小 agent→UI→agent 闭环，验证回传链路（钩子已留在 `pi-rpc-client.ts`）。
2. **建 `src/lib/a2ui/`**：类型 + parser + 渲染器 + catalog，先支持核心组件
   （text / button / text-field / select / card / list）；用 repo `/samples`
   （Restaurant Finder）的静态 A2UI **离线渲染验证**。
3. **选定传输**（建议 A：pi RPC + 一个产出 A2UI 的 pi 扩展），打通
   agent → 渲染 → action 回传。
4. **增量 patch + data model 双向绑定**。
5. （可选）泛化到 B / C，多传输共用渲染器。

---

## 7. 风险 / 注意

- **谁产出 A2UI 是最大前置条件**：没有 agent 产出 A2UI，就没有可渲染的 UI。需要给 pi
  agent 加产出能力（扩展/工具/提示），或后端产出，或接已会说 A2UI 的远端 agent。
- **React renderer 要自建**（官方仅 roadmap）。
- **spec 仍在变（v0.8）**：renderer 要容错、版本要钉死、未知字段/组件优雅降级。
- **安全**：catalog 严格白名单 + schema 校验，绝不渲染原始 HTML / 不 eval。
- **生产打包**：若走 pi 扩展方案，扩展需随 pi 核心一起分发（参见已绑定的
  `@earendil-works/pi-coding-agent`）。

---

## 8. 待拍板（决定实施计划）

- [ ] **A2UI 的 payload 由谁产出？** pi agent（写扩展/工具）／ GeoSafeAIStudio 后端 ／
      远端 A2A agent。
- [ ] **走哪条传输？** A（pi RPC + setWidget）／ B（后端 SSE）／ C（独立 A2UI/A2A）。
- [ ] **React renderer**：自建精简版（推荐）／ vendor Lit ／ 经 AG-UI。
- [ ] 首批要支持的**组件集合**范围。

> 拍板后再抠 `/specification` 的确切字段（组件结构、action 格式、data model、patch），
> 出一份落到文件的实施计划。

---

## 参考

- A2UI 仓库：https://github.com/a2ui-project/a2ui （`/specification` `/renderers` `/samples` `/agent_sdks` `/docs`）
- pi RPC extension UI 通道：pi 仓库 `packages/coding-agent/docs/rpc.md`、
  `src/modes/rpc/rpc-types.ts`（`RpcExtensionUIRequest` / `RpcExtensionUIResponse`）
- pi-gui 现有接缝：`src/lib/pi-rpc-client.ts`（`handleLine` 已留 `extension_ui_request` 钩子）
