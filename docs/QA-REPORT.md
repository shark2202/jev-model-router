# jev-model-router 质检报告

| 项 | 内容 |
|---|---|
| 质检日期 | 2026-12-18（0.4.0 路由模型清单变更后重跑） |
| 被测版本 | 0.4.0 |
| 运行环境 | macOS；DSH `0.3.0-rc.2`；Node `v24.22.3` |
| 结论 | **技术质检通过（PASS）**；本地 TypeSafe 兼容 Jev 服务已真实联调；公网 `api.typesafe.ai` 与已登录 GUI 目视为待用户验收的保留项 |

## 1. 质检范围

按 [REQUIREMENTS.md](REQUIREMENTS.md) 的 P0/P1 验收标准，检查：

- 配置与 schema 校验；
- 用户消息识别、Jev 请求构造与响应解释；
- 概率阈值和失败时的安全回退；
- 模型选择的时间顺序（`model/selection` → `turn/start` → `request/header`）；
- 空闲和运行中两种消息到达时序；
- 凭据解析、日志脱敏、超时、不可用模型；
- 安装、bundle 结构、locale/icon、打包清单；
- 依赖和 DSH API 兼容性。
- 配置界面：`plugins.row.config` slot、volatile 字段、配置 namespace、客户端校验。

## 2. 质检结果总览

| ID | 检查项 | 方法 | 结果 |
|---|---|---|---|
| QA-01 | 源码语法 | `node --check index.js client.js lib/router.js test/router.test.mjs test/client.test.mjs` | PASS |
| QA-02 | 元数据语法 | Python `json.load`（package.json、en/zh locale）与 SVG XML 解析 | PASS |
| QA-03 | 单元测试 | `npm test`（Node 内置 test runner） | **PASS — 15/15** |
| QA-04 | E2E：deep 路由 | 临时 headless profile + **本地真实 Jev**（127.0.0.1:18099/v1）+ OpenAI-compatible LLM stub | **PASS** — Jev choice=`deep` (p=0.974)，`model/selection` seq 5，`turn/start` seq 6，`request/header` = `deep-model` |
| QA-05 | E2E：fast 路由 | 同上 | **PASS** — Jev choice=`fast` (p=0.904)，`model/selection` seq 5，`request/header` = `fast-model` |
| QA-06 | DSH 安装与激活 | `plugin_manager.install_bundle`、`list_plugins`、`cordis_inspect Config.listConfigs` | PASS — `application: applied`；entry `include:jev-model-router` 为 `enabled: true`、`fiberPhase: active`；Config schema 可读 |
| QA-07 | bundle / 打包清单 | `npm pack` → `dist/dsh-jev-model-router-0.4.0.tgz` | PASS — 含 Host/Client runtime、patch、locale、icon、docs、tests、CHANGELOG、LICENSE；SHA-256 记录在 `dist/SHA256SUMS.txt` |
| QA-08 | 秘密与用户文本不进日志 | 单测断言日志不含测试 key；源码检索无 `console.log`、`session.append`、`child_process` | PASS |
| QA-09 | 不新增会话事件类型 | 源码只调用 `agent.model.select()` 等公开 API；无 `session.append` | PASS — 仅标准 `model/selection` |
| QA-10 | 安装后 Config schema | `cordis_inspect` 读取 schema：字段、默认值、`credential-ref` role、路由对象必填校验、`x-cordis.volatile` | PASS — 8 个可编辑字段均为 volatile |
| QA-11 | icon / locale | locale JSON 解析通过；SVG 可被 `qlmanage` 渲染出缩略图；安装后的实际页面目视 | **目视未验证**（模型不支持图像输入） |
| QA-12 | 本地 TypeSafe 兼容 Jev 服务 | `GET /v1/models`、`POST /v1/systemone`（`0.8B-Instant-MLX-4bit`）与 headless E2E | **PASS** — 模型存在；deep 0.974 / fast 0.904；热调用约 0.04–0.34s，冷调用约 2.1s |
| QA-13 | 配置界面注册 | `cordis_inspect Slots.listSubTree(root: plugins.row.config)`；`Config.listConfigs` | **PASS** — occupant `jev-model-router#jev-model-router`，registrant `jev-model-router`，`active: true`；由 `configForms.whileServed` 注册成功，说明 settings namespace 已 served |
| QA-14 | 配置界面校验逻辑 | `test/client.test.mjs` 5 个测试 | **PASS** — 注册信息、round-trip、JSON/route/数值边界校验、route id 生成 |
| QA-15 | 配置页目视与点击保存 | 已登录的 DSH GUI 页面 | **未验证** — 独立浏览器会话停在 "连接到此 Host" 登录门；本模型不能读图 |
| QA-16 | 公网 `api.typesafe.ai` | 用真实 TypeSafe API key 调用托管服务 | **未执行**（当前环境没有托管服务 key；本地兼容服务已代替验证协议） |
| QA-17 | 直接 UI 入口 | `cordis_inspect Slots.listSubTree` 检查 `sidebar.panellist`、`main`、`settings.section`、`settings.section.icon` | **PASS** — sidebar id/order=20、main key、settings section id/order=30、settings icon 均为 `jev-model-router` 且 active |
| QA-18 | 路由模型清单 UI | `client.js` 调用 `ctx.remote.models.catalog()`；`parseRoutesText` / `uniqueRouteId` 单测；`Config.listConfigs` / slot 检查 | **静态与 helper PASS** — 按 provider 分组的模型清单、当前路由列表、加入/移除、刷新与空/错/loading 状态已实现；实际目录加载与点击未在已登录 GUI 目视 |

### QA-03 单元测试明细

```text
✔ validateConfig applies defaults and validates routes
✔ client module registers the row configuration page for the expected key
✔ draftFrom and parseDraft round-trip a valid configuration
✔ parseDraft rejects malformed route JSON and invalid route arrays
✔ parseDraft rejects invalid route fields and bounds
✔ parseRoutesText and uniqueRouteId support adding catalog models as routes
✔ extractUserText and isUserPromptMessage only accept human user text
✔ buildSystemOneRequest and interpretChoice use the choice probability
✔ idle insert holds the wake in maintenance, routes once, then uses the claim event
✔ a queued message is routed at claim, not during the running turn
✔ low probability, HTTP failure, missing key and timeout keep the current model
✔ invalid configured route is not selected when the llm service rejects it
✔ disabled config registers no listeners and makes no request
✔ snapshotConfig unwraps volatile refs and the router rereads live values
✔ systemOneEndpoint accepts a root URL and a TypeSafe-style /v1 api_base
ℹ tests 15
ℹ pass 15
ℹ fail 0
```

完整输出见 [evidence/unit-tests.txt](evidence/unit-tests.txt)。

### QA-04 / QA-05 E2E 设置

- DSH profile：临时 `jev-router-local-e2e`（从 headless 模板创建，测试后已删除）；
- provider：本地 stub（`jevstub`），两条模型 `fast-model` / `deep-model`；
- Jev：**真实本地服务** `http://127.0.0.1:18099/v1`，模型 `0.8B-Instant-MLX-4bit`，`minProbability=0.5`，`timeoutMs=5000`，凭据 `TYPESAFE_API_KEY=local`；
- LLM：本地 OpenAI-compatible stub，仅用于观察路由后的 model id；不是真实模型调用；
- 任务：
  - deep：`Design a multi-step migration architecture and debug the plan.`
  - fast：`Reply with the single word OK.`
- 结束状态均为 `completed`，模型文本输出 `OK`。

关键观察（两个方向均成立）：

```text
model/selection seq=5  {"provider":"jevstub","model":"deep-model"}
turn/start      seq=6  {"turn":1}
request/header  seq=13 {"config":{"provider":"jevstub","model":"deep-model"}}
```

这说明路由决策确实写入了 **本轮第一个模型请求** 的请求头，而不是拖延到下一步。完整摘录见
[evidence/e2e-deep.txt](evidence/e2e-deep.txt) 与 [evidence/e2e-fast.txt](evidence/e2e-fast.txt)。
本地 Jev 的原始选择记录见 [evidence/local-jev-probe.txt](evidence/local-jev-probe.txt) 与
[evidence/local-jev-probe.json](evidence/local-jev-probe.json)。

### QA-06 安装证据

`plugin_manager` 对 `/Users/mac/codes/dsh-z/jev-model-router` 的安装返回：

```text
stage: enable
target: jev-model-router
enabled: true
changed: true
application: applied
warnings: []
```

随后 `list_plugins` 中可见：

```text
entryId: include:jev-model-router
moduleName: jev-model-router
enabled: true
fiberPhase: active
patchId: jev-model-router
```

`Config.listConfigs` 返回 `status: schema`，并给出可供配置界面使用的完整 JSON Schema；
`packageDir` 为 `/Users/mac/.dsh/profiles/desktop/node_modules/jev-model-router`，是到 workspace 的符号链接。
0.4.0 的 8 个可编辑字段在 schema 中带 `x-cordis.volatile: true`；`enabled` 保持普通字段。

## 3. 按照进缺陷记录

| 编号 | 类型 | 描述 | 处置 |
|---|---|---|---|
| D-001 | 测试工具问题 | 初版单测没有把注入的 `fetch` 传给路由器，测试实际走了全局 fetch | 测试改为显式传 `fetch`；核心代码无变化；重跑通过 |
| D-002 | 测试工具问题 | 超时用例的等待循环用 `setImmediate`，远快于 100ms 超时 | 改用 2ms 间隔轮询；重跑通过 |
| D-003 | 安装提示 | pnpm 对本地 link 的 peerDependencies 给出提示 | 非阻断；随后 `Config.listConfigs` 读到 schema、插件 active，说明 DSH runtime 已解析 `@deepseek-ai/schemastery`；未改包结构 |
| D-004 | 设计发现 | `AgentLoop.preStep()` 在 `agent/pre-step` waterfall 前就固定了 `modelSelection`，所以不能在 pre-step 里为当前步选模型 | 改为 `inbox/inserted → runMaintenance / turn-stopping → inbox/claimed` 方案；E2E 证明生效 |
| D-005 | 设计/需求缺口 | 初版只有 Config schema 与 Plugins 页，没有面向用户的配置界面 | 0.4.0 新增 `client.js`、`plugins.row.config` 页面、volatile 字段和 settings namespace 接入；slot occupant 已 active |

没有遗留的 P0/P1 代码缺陷。

## 4. 未覆盖与保留风险

1. **公网 TypeSafe API 未调用**：没有托管服务 key；已用本地 TypeSafe 兼容服务验证真实 HTTP 格式、解析和切换时序，但没有验证公网服务延迟、错误码边界与账号限流。
2. **页面目视未验证**：本模型不能读取图片，也没有通过浏览器/辅助功能树检查 Plugins 页；只确认 locale/icon 文件有效、与安装状态、Config schema。图标由 `qlmanage` 成功生成缩略图。
3. **阈值校准是业务侧责任**：当前配置 `minProbability=0.5`（schema 默认 0.55）；没有在真实数据上测 ECE/Brier 或误路由成本。
4. **无多消息排队 E2E**：单测覆盖了“运行中队列 → turn-stopping → claim”时序；真实 headless E2E 只覆盖了单条消息。这是 P2 级扩展覆盖，不影响 P0 结论。
5. **配置页点击保存未做真实验证**：已确认 slot occupant active、settings namespace served、schema volatile、客户端校验单测；但没有在已登录 GUI 中实际点击保存/观察 revision 变化。需要用户在 Plugins 页做一次目视与保存确认。
6. **配置变更热重载**：`refreshConfig` 的 volatile 重读有单测（`snapshotConfig` 用例）覆盖；没有做“在 GUI 改值后下一条消息”的真实 E2E。

## 5. 质检结论

**通过技术验收（PASS）**：

- P0 验收标准全部有单测或 E2E 证据；
- 15/15 单测通过（含 5 个配置界面校验测试与 `/v1` api_base 测试），deep/fast 两种端到端路由在真实本地 Jev 上重跑通过；
- 安装结果为 `applied`，插件 `active`，Config schema 正常；
- 配置界面 slot `jev-model-router#jev-model-router` 为 active，配置页注册与客户端校验通过；
- 直接入口全部 active：左侧栏 `sidebar.panellist`、主面板 `main`、Settings `settings.section` 与导航 icon；
- 失败路径不会切换模型；
- 未发现遗留的代码级缺陷。

**带条件的交付**：本地服务已配置并验证；公网托管服务与已登录 GUI 的目视/点击保存仍需用户确认。
