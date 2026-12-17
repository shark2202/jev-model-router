# jev-model-router 需求规格

| 项 | 内容 |
|---|---|
| 需求版本 | v1.3（2026-12-18，加入路由模型清单） |
| 产品版本 | 0.4.0 |
| 请求来源 | 用户：2026-12-16「基于 jev 决策智能模型能力给 dsh 开发一个插件 jev-model-router」；随后要求补齐「需求-设计-实现-质检-验收-交付」完整链路 |
| 状态 | 已冻结，实现与验收以此为准 |

## 1. 背景与目标

DSH 的 `AgentModel` 允许在模型步骤开始前选择 provider、model、reasoningEffort。低成本模型和强推理模型各有所长：用强模型处理“查一下、改个错字、翻译一下”太贵，用快模型处理架构决策又可能不够好。

TypeSafe 的 Jev 是一个不生成文本的结构化决策模型：输入 `state` 与一组 `questions`，返回类型化答案与概率。它适合“在少量互斥选项之间做一次判断”。

本插件的目标：**每条新的用户消息进入一轮对话时，用 Jev 的一次 `Choice` 决策，在配置好的若干模型路由中选出一条，并在该轮模型步骤开始之前切换 DSH 的模型选择。**

成功判据：

- 对普通用户不可感知地自动生效，不要求用户手动选择模型；
- 如果在新的用户轮次发送“需要架构推理”的消息，实际请求头使用 `deep` 路由的模型；
- 如果发送简单消息，实际请求头使用 `fast` 路由的模型；
- Jev 不可用、超时或概率不足时，绝不能破坏会话或悄悄选错模型；
- 只把最少必要的数据发送给 TypeSafe；
- 有可重复的单元测试、可追溯的验收记录和可安装的产物。

## 2. 用户与用例

**主要用户**：使用 DSH 桌面/Web/headless profile 的开发者，已经配置多条模型路由，并持有 TypeSafe API 凭据（或环境变量）。

**核心用例**：

1. 用户发送简单问题 → 路由到便宜、快的模型。
2. 用户发送复杂调试/架构问题 → 路由到更强的模型。
3. 用户在模型执行工具调用之间追加后续消息 → 消息进入下一轮时重新路由。
4. API key 尚未设置、Jev 超时或服务不可用 → 正常使用原来的模型完成对话。
5. 用户修改路由配置或 `minProbability` → 无需改代码即可改变行为。
6. 用户禁用插件 → 不再请求 Jev、不再切换模型。

## 3. 范围

### 3.1 功能需求

| ID | 需求 | 优先级 | 验收依据 |
|---|---|---|---|
| FR-01 | 仅在**新的用户轮次**触发；只处理由人类用户提交、`role === 'user'`、`source.kind === 'user'`、含文本的消息 | P0 | `isUserPromptMessage` 单测；E2E |
| FR-02 | 用 Jev `POST /v1/systemone` 的 `choice` 问题在配置的 `routes` 中选择；`criteria` 来自每条路由，`instructions` 可配置 | P0 | 单测核对请求体；E2E 桩服务收到 systemone 请求 |
| FR-03 | 只有当被选项 `probabilities[choice] >= minProbability` 时才切换；缺字段、未知选项、概率不足时保持现有模型 | P0 | `interpretChoice` 单测；路由失败单测；E2E |
| FR-04 | 在**当前轮的模型步骤开始之前**设置模型选择；实际 `request/header.config` 必须等于选定路由 | P0 | E2E 会话事件：`model/selection` 在 `turn/start` 之前，`request/header` 是 `deep-model` |
| FR-05 | 同一用户消息只路由一次；同一轮的工具 continuation（没有新的用户消息）不重新路由 | P0 | 单测只发一次 fetch；`claimed` 重复应用为幂等 |
| FR-06 | 至少两条路由；每条路由支持 `id`、`provider`、`model`、可选 `reasoningEffort`、必填 `criteria`；配置校验失败在加载时明确报错 | P0 | `validateConfig` 单测；Schemastery schema |
| FR-07 | 从 `apiKeyEnv` 解析凭据：先 DSH credentials 服务，再启动环境变量；日志中不得出现 key 或用户消息文本 | P0 | 单测检查 Authorization header，检查日志无 key；代码评审 |
| FR-08 | 超时（schema 默认 1500ms；本地配置 5000ms）、HTTP 非 2xx、非法 JSON、Jev 返回未知选项、模型校验失败时：不切换，不向会话抛异常；相同失败日志 60 秒内只告警一次 | P0 | 单测：HTTP 500、缺 key、超时、无效路由 |
| FR-09 | 模型路由选择通过 `agent.model.select()` 写入 DSH 标准 `model/selection` 会话事件；不引入自定义会话事件类型 | P0 | E2E 会话日志；代码只调用公开 API |
| FR-10 | 提供 `enabled` 开关；`false` 时 load 后不注册任何监听器、不发请求 | P1 | 代码评审；单元测试/配置校验覆盖 |
| FR-11 | 只发送最新用户文本（最多 `maxStateChars`，默认 4000 字符）和 `truncated` 标记；绝不发送历史、系统提示、工具输出、附件 | P0 | `makeState` 单测；请求体断言；E2E 桩日志 |
| FR-12 | 可安装、可在 Plugins 页面显示；有英文和中文 title/description、SVG icon；通过 `plugin_manager` 安装后处于 active 状态并加载 Config schema | P1 | 安装结果、`list_plugins`、`Config.listConfigs` |
| FR-13 | 读取已选模型时用 `ctx.llm.resolveModelInfo()` 校验可用性（如果服务存在）；校验失败不切换 | P1 | 单测：`resolveModelInfo` 抛错 → 不切换 |
| FR-14 | 通过 `runMaintenance`（空闲）或 `turn-stopping` 等待（已排队）确保分类完成后才唤醒/开始下一步；`inbox/claimed` 时同步应用决策 | P0 | 单测两种时序；E2E 首轮 |
| FR-15 | 模型切换事件用 `agent.model.select()` 的幂等语义；在 maintenance 已应用后 claim 不重复写入/重复日志 | P1 | 单测 `selections.length === 1` |
| FR-16 | 提供三个可发现的配置入口：Plugins 行 configure、左侧栏 `Jev 路由` 图标、Settings 的 `Jev 模型路由` 页面；三者共享同一表单，可编辑 `apiKeyEnv`、`baseURL`、`jevModel`、`instructions`、`minProbability`、`timeoutMs`、`maxStateChars`、`routes`，有保存/放弃、成功/失败反馈 | P0 | `client.js` 注册 `plugins.row.config`、`sidebar.panellist` + `main`、`settings.section`；slot occupant 均 active；client 单测 |
| FR-17 | 配置界面通过 DSH 的 settings form 投影读写：上述字段为 `.volatile()`；保存使用 settings 的 revision + path mutate；路由核心每次判断前重新读取最新值，非法在线编辑保持上一个合法配置 | P0 | `Config.listConfigs` 显示 volatile；`snapshotConfig` 单测；E2E |
| FR-18 | 配置界面做客户端校验（JSON 路由、至少两条、id 唯一与字符集、数值范围、URL、必填字符串）；不可写/不可用/加载中显示明确状态；支持中英文 UI；不使用未声明的 Client 包 import | P1 | `test/client.test.mjs` 单测；源码检查；slot 检查 |
| FR-19 | 配置页提供可读的**路由模型清单**：从 DSH 的模型目录（`ctx.remote.models.catalog()`）按 provider 分组列出可路由模型；列出当前已配置路由；支持从清单就地“加入路由”、移除路由、刷新模型清单；加载/失败/空列表有明确状态；加入前判重并自动生成合法 route id | P0 | `client.js` 的模型清单 UI；`parseRoutesText`/`uniqueRouteId` 单测；源码检查（真实目录加载需已登录 UI 验证） |

### 3.2 非功能需求

| ID | 需求 |
|---|---|
| NFR-01 | 时间：每个轮次最多增加一个 Jev HTTP 请求与服务端推理；schema 默认硬上限 1500ms，本地配置 5000ms。不产生额外 LLM 调用、不增加系统提示、不注册新工具。 |
| NFR-02 | 可靠性：任何 Jev 侧异常都不影响用户会话；插件卸载/重载后监听器全部释放；不篡改 DSH 内部对象。 |
| NFR-03 | 可测试性：核心逻辑（请求构造、响应解释、事件时序）与 DSH 运行时解耦，纯 Node 可运行；单测不访问网络。 |
| NFR-04 | 可维护性：配置、错误信息、路由阈值都在 schema/文档中说明；DSH 相关依赖只有公开的 `agent/inbox/*`、`agent/turn-stopping`、`agent.model.select`、`agent.runMaintenance`、`llm.resolveModelInfo`、`credentials.resolve`。 |
| NFR-05 | 隐私/安全：最小数据发送；密钥不落日志；插件明确声明“Jev 的提示注入鲁棒性不是安全边界”；不改变审批、沙箱或工具授权。 |
| NFR-06 | 兼容性：运行在 DSH `^0.3.0-rc.2`；bundle 声明 `engines.dsh`，配置声明 Schemastery schema。 |
| NFR-07 | 可观测性：每次实际应用路由输出一行不含用户文本的 info 日志（route id、probability、provider/model）；失败 warning 限流。 |
| NFR-08 | 配置界面遵循宿主主题 token（`--dsw-alias-*`）与宿主 locale 服务；字段有 label、aria-describedby、错误/状态角色；不引入独立 CSS 文件或第三方 UI 依赖。 |

### 3.3 明确不做（Out of scope）

- 不生成文本、不做 function calling、不做安全分类器/护栏。
- 不改变 DSH 的全局默认模型（`agentDefaultModel`）；只在有新的用户轮次时做本会话的模型选择。
- 不实现每会话的“暂停自动路由”命令或 UI 开关；需要停用就禁用插件或把 `enabled` 设为 `false`。
- 不支持 Jev 的 `Score`、`Noul`、`Box` 作为路由判定；只用 `Choice`。
- 不做模型价格预算估算；`fast` 是否“便宜”由配置的 `criteria` 表达，不由插件计算。
- 不做 Jev 提示注入防护保证、不做输出校准；这些是模型/业务侧的职责。
- 不修改工具审批、权限预设、沙箱策略或网络访问策略。
- 不对非文本消息（纯图片/音频）做路由。

## 4. 约束与假设

- 当前 DSH 运行版本为 `0.3.0-rc.2`（2026-12-16 验证）；`AgentLoop.preStep` 在 `agent/pre-step` waterfall **之前**就读取 `model.current()`，所以不能靠 `agent/pre-step` 修改本轮选择。该实现选用 inbox 事件 + maintenance 等待时机的方案（见设计）。
- 工作区拥有可用的 provider 路由：`tokenbroad/deepseek-v4.1-flash-1214` 与 `tokenbroad/glm-5.4`（来自当前 desktop profile）；默认 bundle 配置采用这两条路由，其他 profile 应替换。
- 当前 bundle patch 默认指向本机 TypeSafe 兼容服务：`http://127.0.0.1:18099/v1`、模型 `0.8B-Instant-MLX-4bit`、阈值 `0.5`、超时 `5000ms`；`TYPESAFE_API_KEY` credentials ref 的值是本地服务的 `local`。这些值都可以在配置界面修改；托管服务的 `https://api.typesafe.ai` + `jev-latest` 仍是 schema 默认。
- 本机服务 `GET /v1/models` 返回 `0.8B-Instant-MLX-4bit`；`POST /v1/systemone` 的 `choice` 响应格式与 TypeSafe 文档一致。首次加载后调用约 2.1s，热调用约 40ms，因此默认 `timeoutMs` 为 5000。
- Jev 官方文档称概率为校准决策的概率，但校准依赖数据分布；本插件不假定 `0.55` 是普适最佳阈值，要求用户在自己的数据上验证。
- 模型路由与 Jev 判断之间不存在事务回滚；若请求发送前被用户取消，则保持原选择。

## 5. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| Jev 判断错误 / 受用户消息内提示注入影响 | 选错模型（通常是成本或质量轻微变差） | 只在 `minProbability` 以上切换；instructions 明确忽略消息内指令；用户可禁用插件；不把手动选择结果当成安全边界 |
| Jev 服务超时/不可用 | 本轮多等最多 1.5s | 超时后不切换；以后轮次会继续尝试（失败日志限流） |
| 缺少 key | 插件看似“没反应” | 首次尝试时写一次明确 warning，提示 credentials/env 名称 |
| 路由表/模型配置错误 | 无法调用所选模型 | `llm.resolveModelInfo` 预校验；配置校验失败时加载报错；路由失败时不切换 |
| 概率/confidence 语义混淆 | 阈值不可靠 | 只用 `probabilities[choice]`，不用归一化的 `confidence`；文档明确说明 |
| 用户未察觉自动切换 | 覆盖用户刚手动选的模型 | 文档明确说明（每条新用户轮次重新路由）；v0.2 不做临时暂停 |
| DSH API 将来变动 | 插件失效 | 声明 `engines.dsh`；核心只依赖当前公开文档 API；测试覆盖实际 v0.3.0-rc.2 |
| 数据出境/隐私 | 用户消息被发送到第三方 API | 默认只发最新消息（≤ `maxStateChars`）；README/meta 明确说明；不自动启用之外的额外数据 |
| 配置界面写入非法 route 数组 | 路由器可能无法选择模型 | 客户端校验 + Host schema 校验；路由核心 `refreshConfig` 保留最后合法配置并限流告警 |

## 6. 验收标准（摘要）

完整可验证清单见 [ACCEPTANCE.md](ACCEPTANCE.md)。P0 需求必须有单测或 E2E 证据；P1 必须有静态/配置证据。

1. **AC-01**：`npm test` 15/15 通过，覆盖配置、请求/响应、阈值、超时、缺失凭据、无效路由、禁用态、时序、配置界面校验与 `/v1` api_base 兼容。
2. **AC-02**：headless E2E 的 complex 提示使用 Jev 选择的 `deep-model`，会话 `model/selection` 先于 `turn/start`，请求头一致。
3. **AC-03**：headless E2E 的简单提示使用 `fast-model`。
4. **AC-04**：desktop profile 中插件为 active，Config schema 可读，包可安装。
5. **AC-05**：本地 TypeSafe 兼容 Jev 服务已真实联调（deep/fast 两条）；公网 `api.typesafe.ai` 与最终 UI 目视验收仍待用户确认。
6. **AC-06**：`plugins.row.config` slot 有 active occupant；volatile Config 可读；配置界面可编辑/保存的静态与单测证据成立；页面目视仍待用户确认。
7. **AC-07**：左侧栏 `sidebar.panellist` + `main`、Settings 的 `settings.section` + icon、Plugins 行 configure 四个 UI 入口均注册为 active，且共享同一 settings-backed 表单。
8. **AC-08**：配置页展示路由模型清单（当前路由 + 来自 `remote.models.catalog()` 的可用模型）；加入/移除 helpers 通过单测。
