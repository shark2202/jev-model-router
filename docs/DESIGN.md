# jev-model-router 设计

| 项 | 内容 |
|---|---|
| 设计版本 | v1.2（2026-12-18，直接入口 + 路由模型清单） |
| 对应需求 | [REQUIREMENTS.md](REQUIREMENTS.md) |
| 运行环境 | DSH 0.3.0-rc.2 · Node 24 · macOS 26（Desktop） |

## 1. 设计摘要

插件是一个 **Host + Web Client bundle**：

- `index.js`：导出 Schemastery `Config`，在 `apply(ctx, config)` 中注册路由器生命周期与可选的 settings page policy。
- `lib/router.js`：无 DSH import 的纯核心，构建 Jev 请求、解释 `Choice` 答案、管理每个 Agent 的临时状态、监听 DSH 生命周期事件。
- `client.js`：浏览器半部，注册 `plugins.row.config` 配置页面、客户端校验与 locale。
- `cordis.patch.yml`：插入 `jev-model-router` 行，提供当前 desktop profile 的默认两条路由。
- locale / icon / README / docs / tests：交付与支持材料。

模型选择使用 **`agent.model.select({ provider, model, reasoningEffort? })`**。它在 DSH 会话中写入标准 `model/selection` 事件，后续 `AgentLoop.preStep()` 会捕获该选择并写入 `request/header`。

## 2. 关键约束：选择必须在 pre-step 之前完成

读 `agent-loop` 的当前实现可以看到 `preStep()` 的执行顺序：

1. `inbox.claim()` 领取本轮消息，发出 `agent/inbox/claimed`（emit，同步）；
2. `selection = this.model.current()` **在调用 `agent/pre-step` waterfall 之前**固定；
3. `systemPrompt.assemble()` 使用该 selection；
4. 调用 `agent/pre-step` waterfall；
5. 返回的 `selection` 是已经捕获的局部变量，不是 `agent.model` 的最新选择。

因此，在 `agent/pre-step` 监听器中调用 `agent.model.select()` 只能影响**下一步**，不能影响当前这一步——这正好违背“本轮就路由”的验收要求。

### 采用的事件时序

**A. 空闲时收到新用户消息（最常见）**

```
User submit
  -> session inbox splice emits agent/inbox/inserted (synchronous)
     -> router starts Jev request promises
     -> router calls agent.runMaintenance(task)
        (phase becomes maintenance synchronously; public status stays idle)
  -> inbox.send() calls wakeDriver(): sees maintenance, sets wakeRequested
  -> maintenance task awaits Jev result
     -> probability >= threshold and route validated?
        -> agent.model.select(selection)  [standard model/selection event]
  -> maintenance ends -> wakeDriver starts turn
  -> preStep(): claim -> agent/inbox/claimed (router applies if needed) -> model.current() = selected route
```

**B. Agent 正在运行，用户消息排队（nextTurn）**

```
agent/inbox/inserted (agent.status === 'running')
  -> router starts Jev request in background; does NOT call model.select yet
  -> current turn continues, no mid-turn model switch
  -> agent/turn-stopping: router awaits pending classification (serial, awaited)
  -> next turn preStep(): inbox.claim -> agent/inbox/claimed listener applies cached selection synchronously
  -> model.current() reads the just-selected route
```

**C. 失败/低概率**

```
missing key | timeout | HTTP error | bad JSON | unknown option | probability < min | resolveModelInfo error
  -> no agent.model.select()
  -> existing selection remains; session proceeds
```

### 状态机（每个 Agent 一个 WeakMap 条目）

```
requests: Map<messageId, Promise<decision|null>>
controllers: Map<messageId, AbortController>
decisions: Map<messageId, { routeId, probability, selection, applied }>
```

- `inserted` 首次为消息建立 request；相同 message 的重复事件复用同一个 Promise。
- `decisions` 只保存到 `claimed` 或 `discarded` 为止；随后 `forget()` 清理并 abort 未完成的请求。
- `applied` 防止 maintenance 路径与 claim 路径重复 `select`/重复日志。
- 使用 `WeakMap<Agent, ...>`，Agent 被 GC 后状态随之释放。
- 没有自定义会话事件；唯一写入的 session event 是 DSH 标准的 `model/selection`。

## 3. Jev API 契约

### 请求

```http
POST {baseURL}/v1/systemone
Authorization: Bearer <apiKey from credentials or env>
Content-Type: application/json
```

```json
{
  "model": "jev-latest",
  "state": {
    "latest_user_message": "<latest user text, truncated to maxStateChars>",
    "truncated": false
  },
  "questions": {
    "route": {
      "type": "choice",
      "instructions": "<config.instructions>",
      "criteria": {
        "fast": "<route fast criteria>",
        "deep": "<route deep criteria>"
      }
    }
  }
}
```

### 响应解释

- 只读 `answers.route`。
- 要求 `type === 'choice'`、`choice` 是配置中已知的 route id，并且 `probabilities[choice]` 是有限 number。
- 仅在 `probabilities[choice] >= config.minProbability` 时产生决策。
- **不使用 `confidence` 做阈值**：`confidence` 是分布集中度的归一化值，随选项数不同含义不同（见 TypeSafe 文档）；被选概率才是概率阈值。
- 响应里的其他字段（usage、request_id、model）不参与决策，也不会被持久化。

### HTTP 失败与超时

一次性 `AbortSignal.any([lifecycle.signal, controller.signal, AbortSignal.timeout(timeoutMs)])` 控制请求；`lifecycle.signal` 在插件卸载/重载时 abort。

错误类别：网络/DNS、非 2xx、非 JSON、缺字段、未知选项、阈值不足、模型校验失败。全部落入“无决策，保持当前模型”；日志中按错误文本限流 60 秒。

### 凭据

```
credentials.resolve(apiKeyEnv) -> hit.value
  if absent: process.env[apiKeyEnv]
  if absent: no request; warn once per plugin instance
```

`apiKeyEnv` 在 schema 中带 `x-cordis.role = 'credential-ref'`。key 只进入 Authorization header，不进入日志、不做 URL 参数。

### 模型可用性校验

当 `ctx.llm.resolveModelInfo` 存在时，在选择前 `await resolveModelInfo(provider, model, signal)`；成功过的 provider/model 在插件实例生命周期内缓存，失败则不切换。这样避免把选择写到不存在的路由导致下一次请求失败。

## 4. 配置模型

`Config` 是 Schemastery schema（`index.js`）：

| 字段 | schema 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | false 时 `apply` 不做任何注册 |
| `apiKeyEnv` | `TYPESAFE_API_KEY` | credentials 记录名 / 环境变量名 |
| `baseURL` | `https://api.typesafe.ai` | 仅 http/https；接受 API root 或带 `/v1` 的 `api_base`，`systemOneEndpoint()` 统一请求 `/v1/systemone` |
| `jevModel` | `jev-latest` | Jev 模型/别名 |
| `instructions` | 见 index | 路由问题的 instructions；要求忽略消息内指令 |
| `minProbability` | `0.55` | 0–1；作用于 `probabilities[choice]` |
| `timeoutMs` | `1500` | 100–30000；分类等待上限 |
| `maxStateChars` | `4000` | 200–200000；最新消息截断长度 |
| `routes` | `[]`（bundle patch 中两条） | 至少两条；`id/provider/model/criteria`，`reasoningEffort` 可选 |

配置在 `validateConfig()` 中再次做防御性校验：id 唯一且匹配 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`、路由至少两条、数值范围、URL 协议、非空字符串。

**部署相关的路由不属于代码**：bundle 默认用当前 desktop profile 的 `tokenbroad` 两条模型。其他 profile 需要用自己的 provider/model 覆盖 `routes`。

**当前本地部署值**（bundle `cordis.patch.yml` 覆盖 schema 默认）：`baseURL:
http://127.0.0.1:18099/v1`、`jevModel: 0.8B-Instant-MLX-4bit`、`minProbability: 0.5`、
`timeoutMs: 5000`；`apiKeyEnv: TYPESAFE_API_KEY` 的 credentials ref 值为本地 `local`。
本机冷调用约 2.1s、热调用约 40ms，所以 1500ms 的 schema 默认在本地太紧，bundle
patch 明确调成 5000ms。`systemOneEndpoint()` 同时接受 `http://host:port` 与
`http://host:port/v1`（`api_base`）两种写法，统一拼成 `/v1/systemone`。

### 4.1 配置界面（0.4.0）

**三个入口，同一份表单**：

1. **Plugins 行 configure**：`client.js` 注册 `plugins.row.config`，key 为
   `dsh-jev-model-router#jev-model-router`（`<package name>#<row id>`）；slot 的 owner
   是 Plugins 页面，`view: 'page'` 时传入 `form`。
2. **左侧栏**：`client.js` 注册 `sidebar.panellist` id `jev-model-router`，同时在
   `main` 注册同名 key；侧栏图标打开完整配置面板。
3. **Settings**：注册 `settings.section` id `jev-model-router`（order 30）和
   `settings.section.icon`；Settings 的导航页直接渲染同一表单。

后两个入口没有 owner 传入的 `form`，因此使用
`ctx.configForms.get('jev-model-router')` 和 `React.useSyncExternalStore` 适配为与
Plugins 页面相同的 `{ state, mutate }` 形态。locale namespace 统一为 `jev-model-router`。

**slot 注册条件**：浏览器半部通过
`ctx.configForms.whileServed(['jev-model-router'], () => ctx.slots.inject(...))`
注册；仅当 Host 的 settings 服务提供 `jev-model-router` namespace 时才出现。
没有 settings 服务的 profile 不显示配置入口，也不报错。

**可编辑字段**：`apiKeyEnv`、`baseURL`、`jevModel`、`instructions`、`minProbability`、
`timeoutMs`、`maxStateChars`、`routes`。它们在 `Config` schema 中声明 `.volatile()`，
因此 settings 的 form 投影会包含它们。`enabled` 保持普通字段，开关使用 Plugins 行
自带的 enable/disable 控件，避免和页面保存逻辑混淆。

**表单读写**：

- owner 传入 `form = { state: ConfigFormSnapshot<Record<string, unknown>>, mutate(ops, revision) }`。
- 页面读取 `state.status`（loading/ready/unavailable）、`state.value`、`state.writable`、
  `state.revision`；本地 staged draft 与当前快照比较显示 "Unsaved changes"。
- 保存时客户端先校验，再把八个字段编码为 `{ op: 'set', path: [field], value }`，
  以 `state.revision` 为 expectedRevision 调用 `form.mutate`；成功/失败都有可见反馈。
- 保存成功 → Host settings 更新 → `settings/document-updated` → 页面获得新 revision，
  draft 重置；不需要重启 Host。
- 读取失败/不可写/加载中都有明确的非阻塞文本。

**客户端校验**（与 `lib/router.js` 的防御性校验同构）：路由必须是合法 JSON 数组且
至少两项；route id 必须唯一并匹配 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`；`id/provider/model/criteria`
为非空字符串；可选 `reasoningEffort` 若给出必须为非空字符串；`minProbability` 0–1；
`timeoutMs` 100–30000；`maxStateChars` 200–200000；baseURL 必须为 http(s)。
保存前把路由规范化为只含已知字段的对象。

**volatile 实时生效**：

- Host `apply()` 收到的 `config` 中，volatile 字段是带 `.get()` 的引用；
  `snapshotConfig()` 将其物化为普通值。
- 每次 `startRoute()` 调用 `refreshConfig()` 重新读取所有 volatile 字段；
  配置变化（JSON signature 变化）时清空 `verifiedRoutes` 缓存，若 `apiKeyEnv` 变化
  则重置 missing-key 警告。
- 若在线编辑后的值未通过 `validateConfig`，继续使用上一个合法配置并写限流告警；
  下一次合法保存即可恢复。
- `index.js` 在可选 `ctx.inject(['settings'], ...)` 中调用
  `scope.settings.configure({ auto: false }, ctx.fiber)`，声明此插件自带页面。

**UI 约束**：不使用 `@deepseek-ai/dsh-client-ui-primitives` 或其它 Client 包作为
运行时 import（只 `require('react')`）；控件用原生 HTML + 内联样式，颜色只用
`--dsw-alias-*` theme token；文案通过 `ctx.locale.register(NS, {en, zh})` 和 slot 的
`locale` option 注入；label 用 `htmlFor`，说明用 `aria-describedby`，错误/成功用
`role="alert"/"status"`。

### 4.2 路由模型清单（0.4.0）

配置页新增「路由模型清单」区，给用户看**路由决策实际可选的路由**以及
**DSH 当前可路由的模型目录**：

- 当前路由由 `draft.routes` 解析逐条渲染（id、provider/model、criteria、
  reasoningEffort、移除按钮）。
- 可用模型通过 Client `ctx.remote.models.catalog()` 获取（Host 的
  `ModelCatalog`：`groups[].id/name`、`groups[].models[].id/name/description/
  reasoning`、`failures[]`），按 provider 分组展示；`ctx.remote` 与
  `ctx.remote.models` 已加入客户端 inject。
- 「加入路由」调用 `uniqueRouteId()` 生成合法 id，追加
  `{id, provider, model, criteria: t('newRouteCriteria'), reasoningEffort?}` 到
  `draft.routes` JSON（若模型有 `reasoning.defaultEffort` 则带上）；已存在的
  provider/model 显示「已加入」，防止重复。
- 「移除」删除对应草稿条目；「刷新模型清单」强制重新读取目录；loading/error/
  empty/failures 都有可见文本。
- 所有变更只改草稿，仍由「保存修改」经 settings `mutate` 持久化；这使新增/移除
  与手工编辑 JSON 使用同一条校验/保存路径。
- 纯 helper `parseRoutesText()` 与 `uniqueRouteId()` 在 `test/client.test.mjs`
  中单测；实际从已登录 GUI 加载目录与点击仍是待用户确认的项。

## 5. 事件与 API 使用清单

| API / 事件 | 用途 | 性质 |
|---|---|---|
| `ctx.on('agent/inbox/inserted', ...)` | 发现新的 nextTurn 用户消息，启动请求 + maintenance | Host emit 事件 |
| `ctx.on('agent/inbox/claimed', ...)` | 在 `model.current()` 之前同步应用已就绪的决策 | Host emit 事件，同步 |
| `ctx.on('agent/inbox/discarded', ...)` | 清理被丢弃/取消消息的状态 | Host emit 事件 |
| `ctx.on('agent/turn-stopping', async ...)` | 等待 queued 消息的分类完成 | Host serial 事件，await |
| `agent.model.select(selection)` | 持久化本轮模型选择 | 公开 Agent API |
| `agent.model.current()` | 读取当前选择（仅测试/诊断） | 公开 Agent API |
| `agent.runMaintenance(async (signal) => ...)` | 空闲时暂缓唤醒直到分类完成 | 公开 Agent API |
| `agent.inbox.nextTurn` | 确认消息仍是待处理的下一条用户消息 | 公开 Inbox API |
| `agent.status` | 判断是空闲还是运行中 | 公开 Agent API |
| `ctx.get('credentials')?.resolve(ref)` | 第一优先凭据解析 | 可选 service |
| `ctx.get('llm')?.resolveModelInfo(...)` | 模型可用性校验 | 可选 service |
| `ctx.effect(...)` | 注册并清理插件生命周期 | Cordis effect |
| `ctx.inject(['settings'], ...)` + `settings.configure({auto:false})` | 声明插件自带配置页 | 可选 Host service |
| `ctx.slots.inject('plugins.row.config', ...)` / `ctx.slots.register(...)` | 注册 Plugins 行配置页（Client） | Client slot |
| `ctx.configForms.whileServed(['jev-model-router'], ...)` | settings namespace 存在时才注册页面 | Client service |
| `ctx.locale.register(...)` | 中英文 UI 文案 | Client service |
| `form.mutate(ops, revision)` | 以 settings revision 为 fence 保存 volatile 字段 | Plugins 页面 owner prop |

**不使用**：`agent/request`（已弃用）、`system-prompt/assemble` 修改工具/文本、私有字段、直接调用内部 `preStep`、monkey-patch、同步 HTTP。

## 6. 备选方案与否决原因

| 方案 | 否决原因 |
|---|---|
| 在 `agent/pre-step` 里 `agent.model.select()` | selection 在 waterfall 前已捕获，只能影响下一步；不满足当轮生效 |
| 在 `llm/stream` 里重写 provider/model | 请求头、模型切换提示、费用/模型归因与实际调用不一致；打破日志为唯一事实源 |
| 在 `inbox/claimed` 里直接发 HTTP 并 await | 事件是同步 emit，无法 await；无法在 `model.current()` 前完成 |
| 同步 HTTP / child_process 阻塞事件循环 | 阻塞整个 Host，不可接受 |
| 注册中间件式 `ModelRouterMiddleware` 等价物 | DSH 无对应扩展点；会引入上游 LangChain 版本/依赖，且其行为是每次模型调用而非每用户轮次 |
| 让 `agent.model.current()` 变成异步 | 修改/包装 DSH 内部行为，不满足“只用公开 API” |
| 在用户消息前插入“路由提示”并让模型自己选 | 不是 Jev 决策，且污染上下文、多花费一次 LLM 调用 |

## 7. 质量属性与权衡

- **延迟**：仅一次 Jev HTTP + 一次 `resolveModelInfo`（首次/每 route 缓存）。默认 1.5s 超时后继续无路由。请求发生在模型步骤准备前，所以会给该轮首 token 延迟加最多 1.5s；用户可在 100–30000ms 范围内调整。可在本地实测 Jev 延迟。
- **安全**：Jev 的 “instructions 忽略用户消息内指令”只是降低注入风险，不构成安全边界。插件不参与工具授权，switching model 本身不改变权限。
- **可靠性**：处理函数内所有异常都转向“保持原选择”，trace 不抛出；日志限流。插件卸载时 abort in-flight 请求并注销监听器。
- **可观测性**：成功应用时一条 `info`（route、p、provider/model）；失败一次 `warn`（文本/状态，不含用户内容），相同错误 60s 内不重复。
- **兼容性**：`engines.dsh: ^0.3.0-rc.2`。依赖的 event/API 签名来自当前安装文档（`docs/subsystems/core.md`、`docs/agent-lifecycle.md` 等）。
- **隐私**：state 仅包含最新用户文本和 truncated 标志；不发送历史、工具输出、系统提示、附件；maxStateChars 限制大小。
- **发布**：Host + 小型 Web Client（仅 Plugins 行配置页）；无额外文件权限、无后台轮询。Client 只 import `react`，不依赖其它 Client 包。

## 8. 已知限制

1. 每次新的用户轮次都会重新路由，可能覆盖用户刚手动选择的模型；v0.2 不提供 per-session 暂停。
2. 只在 `agent.inbox.nextTurn` 里处理 message（人类 prompt）。不处理 `nextStep` steering 消息（避免在一轮中间切换）；纯图片无文本不路由。
3. 对 Jev 的可用性与校准没有本地保障；只有在真实业务数据上验证阈值后，才可依赖概率做自动化。
4. 真的调用 Jev 的端到端验收需 `TYPESAFE_API_KEY`；当前开发环境没有该 key（已有桩 E2E 证明代码路径）。
5. 未添加“路由原因”的持久化记录；`model/selection` 本身只记录结果。需要审计时可扩展现有日志或 UI，但 v0.2 不增加自定义 session 事件。
6. 不处理计费、汇率、预算或 provider 限流差异；`fast` 与 `deep` 的语义完全由 `criteria` 描述。

## 9. 变更管理

- 修改 `lib/router.js` 后必须重跑 `npm test` 和 E2E。
- 修改配置 schema 后必须同步更新 `cordis.patch.yml` 默认配置与 README、本设计。
- 修改 `client.js` 或 slot key 后必须重跑 `test/client.test.mjs`，并通过 `cordis_inspect` 确认 `plugins.row.config` occupant active；如可访问页面，还需做 UI 目视检查。
- 版本号、文档与验收记录在交付时同步；当前为 0.4.0。
- 回滚：在 Plugins 中禁用或移除 `jev-model-router`；或把该行 `disabled: true`。移除 bundle 不会改变会话历史，已记录的模型选择保留（会话模型选择是标准数据）。
