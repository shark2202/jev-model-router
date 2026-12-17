# Jev model router

`dsh-jev-model-router` 是一个 DSH Host + Web Client 插件（插件 id 与设置命名空间为 `jev-model-router`）：在每条新的用户消息进入一轮对话时，把最新用户消息交给 TypeSafe 的 **Jev 决策模型**，让它在一个小型 `Choice` 问题里选择配置好的模型路由，然后通过 DSH 的 `agent.model.select()` 切换本轮的模型。Plugins 页面为它提供配置界面。

它解决的是“**判断多、生成少**”的路由问题：让 Jev 做“这条消息值得用哪个模型”的一次廉价判断，把真正的生成留给所选模型。

源码在 [GitHub](https://github.com/shark2202/jev-model-router)，npm 包为 [`dsh-jev-model-router`](https://www.npmjs.com/package/dsh-jev-model-router)，许可证为 MIT。

## 行为

- 只处理**新的用户轮次**：`agent/inbox/inserted` 中出现、`source.kind === 'user'` 且位于 `agent.inbox.nextTurn` 的消息。工具结果、技能注入、模型切换提示、压缩摘要等不会触发路由。
- 只看**最新一条用户消息的文本**（默认最多 4000 字符），不读取历史消息、系统提示或工具输出。
- 用 Jev 的 `Choice` 原语在路由之间选择，并用被选选项的 **probability**（不是归一化后的 confidence）与 `minProbability` 比较；低于阈值时不切换模型。
- 成功时调用 `agent.model.select({ provider, model, reasoningEffort? })`，产生 DSH 标准的 `model/selection` 会话事件。不写入新的会话事件类型。
- 每个新用户轮次只路由一次；同一轮内发生工具调用后不会再次路由。
- 路由器在模型步骤准备**之前**写入选择：空闲时用 `agent.runMaintenance()` 暂缓唤醒，已排队时在 `agent/turn-stopping` 等待分类结果，并在 `agent/inbox/claimed` 同步应用选择。因此它不会等到模型已经回答完才生效。
- API key 缺失、超时、HTTP 错误、无法解析的响应、未知路由、概率不够，都会**静默保持当前模型**；只在日志中留下一次告警（失败日志按相同消息限流 60 秒）。

不配置 `TYPESAFE_API_KEY` 时插件保持已加载但不起作用；第一次尝试路由时在 Host 日志提醒一次。

## 安装

本目录就是一个 DSH bundle 包，已发布为公共 npm 包 **`dsh-jev-model-router`**。在 **Plugins** 页面选择 **Add plugin**，在「包名或地址」中填入 `dsh-jev-model-router` 并确认安装；或使用支持本 profile 的 `plugin_manager`：`action: install_bundle`、`target: dsh-jev-model-router`。也可以填入本目录的绝对路径做本地安装。

需要 DSH `^0.3.0-rc.2`（本次开发时运行的版本），以及 `@deepseek-ai/schemastery` 的 peer 解析。重启或 profile 重组后生效。

## 配置界面

有三个入口可以打开同一个配置页：

1. **左侧栏**新增的 **Jev 路由 / Jev routes** 图标（直接打开完整配置页）；
2. **Settings / 设置** → **Jev 模型路由**；
3. **Plugins** → `Jev model router` bundle → `jev-model-router` 行 → configure。

页面提供：

- **端点**：`apiKeyEnv`（凭据引用）、`baseURL`、`jevModel`；
- **路由判断**：`minProbability`、`timeoutMs`、`maxStateChars`、`instructions`；
- **路由**：`routes` JSON（至少两条，字段为 `id`、`provider`、`model`、`criteria`、可选 `reasoningEffort`）。

点 **保存修改** 后通过 DSH settings 的 revision + `mutate` 写入；成功/失败有提示，未保存修改会标记为 “Unsaved changes”。这些字段在 schema 中是 `.volatile()`，保存后路由器会在下一次判断时读取新值，无需重启 Host。`enabled` 由 Plugins 行自带的开关控制（配置界面不重复提供）。

三个入口共享同一份 settings-backed 表单；客户端会在提交前校验 JSON、至少两条路由、id 唯一与字符集、数值范围、URL 和必填文本。配置页只由 `client.js` 使用 React 和 `--dsw-alias-*` 主题 token 实现，不依赖其它 Client UI 包。

### 路由模型清单

配置页底部有「路由模型清单」区：

- **已配置路由**：逐条显示 route id、`provider / model`、criteria、reasoningEffort，并带移除按钮；
- **可加入路由的模型**：从 `ctx.remote.models.catalog()` 读取 DSH 当前可路由的模型，按 provider 分组显示名称、id、描述和默认 reasoning effort；
- 点「加入路由」会向 `routes` JSON 追加一条（自动生成合法 route id 和默认 criteria，并带默认 reasoningEffort）；已存在的 provider/model 显示「已加入」；
- 「刷新模型清单」重新读取目录；加载中、加载失败、空清单都有明确提示。

加入/移除只修改当前草稿里的 `routes` JSON，仍然点 **保存修改** 才会写入 Host。

## 配置

bundle 自带的 `cordis.patch.yml` 默认指向本机 TypeSafe 兼容 Jev 服务
（`http://127.0.0.1:18099/v1`，模型 `0.8B-Instant-MLX-4bit`），并使用当前
desktop profile 的 `tokenbroad` 路由：

```yaml
- insert:
    - id: jev-model-router
      name: jev-model-router
      config:
        enabled: true
        apiKeyEnv: TYPESAFE_API_KEY       # credentials 记录名或环境变量名
        baseURL: http://127.0.0.1:18099/v1  # 也接受不带 /v1 的 API root
        jevModel: 0.8B-Instant-MLX-4bit
        minProbability: 0.5                 # 被选路由的 probability 阈值
        timeoutMs: 5000                     # 本机首次加载约 2.1s，热调用约 40ms
        maxStateChars: 4000
        instructions: >-
          Choose the route that can complete the user's request reliably at
          the lowest cost. ...
        routes:
          - id: fast
            provider: tokenbroad
            model: deepseek-v4.1-flash-1214
            criteria: >-
              Routine questions, lookups, short edits, translations...
          - id: deep
            provider: tokenbroad
            model: glm-5.4
            criteria: >-
              Multi-step reasoning, complex debugging or architecture...
```

`routes` 至少需要两条，`id` 必须唯一（字母、数字、下划线、连字符）。每条路由的 `criteria` 会成为 Jev 的选项说明；`provider`、`model`、`reasoningEffort` 与 DSH 的 `ModelSelection` 字段一致。如果用了别的模型，请同步替换路由的 provider/model 与 criteria。

`baseURL` 可以是 `http://host:port` 或 `http://host:port/v1`（即常见配置里的
`api_base`）；插件会把请求发到 `/v1/systemone`。本机服务的 `GET /v1/models`
返回 `0.8B-Instant-MLX-4bit`，`POST /v1/systemone` 的 `choice` 响应可直接使用。

如果 profile 的 `cordis.patch.yml` 也覆盖了该行，它会整行替换 bundle 的 config；请把本行需要的其他字段一并写出。通过配置界面保存的 volatile 字段立即生效；修改 `cordis.patch.yml` 的普通字段（例如 `enabled`）则由 DSH 的配置热重载流程重建状态。

### API key

`apiKeyEnv` 默认是 `TYPESAFE_API_KEY`。路由器先用 `ctx.credentials.resolve(apiKeyEnv)` 查找 DSH credentials 记录，找不到再查启动环境的同名环境变量。本地 Jev 服务给的 `api_key: local` 已作为 `TYPESAFE_API_KEY` 的 credentials ref 保存；如果改用 TypeSafe 托管服务，把该 ref 的值换成真实 key 即可。也可以：

```sh
export TYPESAFE_API_KEY=...
```

再启动/重启 DSH。插件不会把 key 写进日志或会话。

## 隐私与安全边界

**启用后，每条新的、可路由的用户消息会从 `baseURL`（当前为本地 `http://127.0.0.1:18099/v1`；可在配置界面改为 `https://api.typesafe.ai`）发送到 Jev 服务。** 发送内容只包含 `state.latest_user_message`（截断后的文本）与 `truncated`，不包含对话历史、工具输出或附件。若消息含敏感信息，请不要启用或先修改消息；企业如需更强保证，应查阅 TypeSafe 的 DPA/ZDR 条款。

Jev 官方文档明确说明它可能受输入中的对抗文本影响；路由器在 `instructions` 里要求忽略消息内的指令，但**这不是安全边界**，只能降低而不是消除被误导的可能。路由结果用概率阈值分流；概率并不保证在你自己的数据上校准。`minProbability` 应该在你的业务分布上验证后再调。

路由器会在每条新的用户消息上覆盖当前选择；想暂停自动路由，使用 Plugins 行的开关（即 `enabled: false`）或在 Plugins 中禁用插件。没有基于会话的临时关闭开关。它不修改工具授权、审批或沙箱策略。

## 开发与验证

核心逻辑在 `lib/router.js`，不依赖 DSH 包；配置界面的校验逻辑在 `client.js` 中，可直接用 Node 测试：

```sh
node --test test/*.test.mjs
```

测试覆盖配置校验、用户消息提取、Jev 请求/响应解释、概率阈值、无 key/超时/无效路由时不切换、`inbox/inserted → maintenance → inbox/claimed` 的选择时机、volatile 配置实时读取，以及配置界面的 JSON/边界校验。

`index.js` 导出 Schemastery `Config` 并在 `apply(ctx, config)` 中注册路由器与可选的 settings page policy。`client.js` 在 `plugins.row.config`（key `dsh-jev-model-router#jev-model-router`，即 `<npm 包名>#<row id>`）注册配置页。核心使用的所有 `runMaintenance`、`agent.model.select`、`agent.inbox` 都是当前 DSH 0.3.0-rc.2 的公开 Host API；没有 monkey-patch，也不依赖私有字段。

## 生命周期文档

- [需求规格](docs/REQUIREMENTS.md)
- [技术设计](docs/DESIGN.md)
- [质检报告](docs/QA-REPORT.md)
- [验收记录](docs/ACCEPTANCE.md)
- [交付说明](docs/DELIVERY.md)
