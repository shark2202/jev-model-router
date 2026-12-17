# jev-model-router 交付说明

| 项 | 内容 |
|---|---|
| 交付版本 | 0.4.0 |
| 交付日期 | 2026-12-18 |
| 交付状态 | 技术验收通过；已安装到 desktop profile；已对接并真实联调本地 Jev 服务 |
| 交付物 | Host + Web Client DSH bundle + 生命周期文档 + 可安装 tarball |

## 1. 交付目录

| 文件 / 目录 | 说明 |
|---|---|
| [../index.js](../index.js) | Host 入口；Schemastery `Config` 与 `apply(ctx, config)` |
| [../client.js](../client.js) | Web Client：Plugins 行配置页、中英文 locale、客户端校验 |
| [../lib/router.js](../lib/router.js) | 路由核心：事件时序、Jev 请求、阈值、错误处理 |
| [../cordis.patch.yml](../cordis.patch.yml) | bundle patch；id `jev-model-router` 与两条默认路由 |
| [../locale/en.json](../locale/en.json)、[../locale/zh.json](../locale/zh.json) | Plugins 页的英文/中文 title 与 description |
| [../icon.svg](../icon.svg) | 36×36 原创路由分叉图标 |
| [../README.md](../README.md) | 安装、配置、隐私和使用说明 |
| [../CHANGELOG.md](../CHANGELOG.md) | 版本记录 |
| [../test/router.test.mjs](../test/router.test.mjs)、[../test/client.test.mjs](../test/client.test.mjs) | 15 个 Node 单测（核心 10 + 配置界面 5） |
| [REQUIREMENTS.md](REQUIREMENTS.md) | 用户需求、范围、P0/P1 验收标准 |
| [DESIGN.md](DESIGN.md) | 架构、时序、API 契约、备选方案与限制 |
| [QA-REPORT.md](QA-REPORT.md) | 质检结果、缺陷记录、未覆盖风险 |
| [ACCEPTANCE.md](ACCEPTANCE.md) | 验收检查表与签署状态 |
| `docs/evidence/` | 单测输出、deep/fast E2E 与配置界面 slot/volatile 证据 |

## 2. 安装状态

- 已通过 `plugin_manager` 安装到 **desktop** profile：
  - bundle：`jev-model-router@0.4.0`
  - patch entry：`include:jev-model-router`
  - `enabled: true`、`fiberPhase: active`
  - 安装返回：`application: applied`、`warnings: []`
- desktop profile 的 `node_modules/jev-model-router` 是指向本工作目录的 link；
  修改源码后，下次 profile 重组会重新加载。
- 当前 bundle patch 指向本地 TypeSafe 兼容 Jev 服务：`http://127.0.0.1:18099/v1`，
  `jevModel: 0.8B-Instant-MLX-4bit`，`minProbability: 0.5`，`timeoutMs: 5000`，
  `maxStateChars: 4000`；`TYPESAFE_API_KEY` credentials ref 的值为 `local`。
- schema 默认仍是托管服务 `https://api.typesafe.ai` / `jev-latest` / 0.55 / 1500ms；
  可在配置界面或 `cordis.patch.yml` 改回。
- 默认路由对应当前 profile 的 `tokenbroad` provider：
  - `fast` → `deepseek-v4.1-flash-1214`
  - `deep` → `glm-5.4`

如果迁移到另一个 profile，请按该 profile 的 `llm-pi-ai` 配置替换
`routes[].provider/model` 与 criteria；不要直接套用 `tokenbroad` 路由。

## 3. 使用与激活

### 3.1 设置凭据

本地 Jev 的 `api_key: local` 已作为 DSH credentials 的 `TYPESAFE_API_KEY` ref 保存，
已可直接使用。若改用托管服务，在 Models 页面/credentials 中替换该 ref 的值，并同步
改 `baseURL`/`jevModel`。也可以用启动环境变量 `TYPESAFE_API_KEY` 作为回退；配置字段
`apiKeyEnv` 可以改成你自己的凭据记录名。key 不会写入日志或会话。

### 3.2 使用

发送一条新的用户消息即可。插件只会在新的用户轮次判断，之后同一轮的工具调用不重复判断。

### 3.2.1 配置界面

任一入口都可打开同一配置页：

1. 左侧栏 **Jev 路由** 图标（`sidebar.panellist` + `main`）；
2. **Settings / 设置 → Jev 模型路由**（`settings.section`）；
3. **Plugins** → `Jev model router` bundle → `jev-model-router` 行 → configure。

- 端点：`apiKeyEnv`、`baseURL`、`jevModel`
- 路由判断：`minProbability`、`timeoutMs`、`maxStateChars`、`instructions`
- 路由：`routes` JSON

页面有保存/放弃、未保存修改提示与成功/失败反馈。保存通过 DSH settings 的 revision
`mutate` 写入；8 个字段均为 volatile，路由核心在下一次判断前读取新值，无需重启。
Plugins 行的开关控制 `enabled`，配置页不重复提供。客户端会校验 JSON、至少两条路由、
id 唯一与字符集、数值范围、URL 和必填文本。

配置页底部的 **路由模型清单** 会显示当前路由，并读取 `ctx.remote.models.catalog()`
按 provider 分组列出 DSH 可路由模型；可以从清单「加入路由」、移除当前路由、「刷新
模型清单」。加入/移除是草稿修改，仍须点「保存修改」写入 Host。

### 3.3 停用 / 回滚

- 在 Plugins 中禁用 **Jev model router**；
- 或使用该行的 enable/disable 开关（等价于把 `enabled` 设为 `false`）；
- 或在 Plugins 中移除该 bundle。

已发生的模型选择属于 DSH 标准会话历史，不会因为插件被移除而改写。

## 4. 验证与证据

| 验证 | 结果 | 证据 |
|---|---|---|
| 单元测试 | 15/15 PASS | [evidence/unit-tests.txt](evidence/unit-tests.txt) |
| deep 路由 E2E | Jev → deep；model/selection 先于 turn/start；请求头 deep-model | [evidence/e2e-deep.txt](evidence/e2e-deep.txt) |
| fast 路由 E2E | Jev → fast；请求头 fast-model | [evidence/e2e-fast.txt](evidence/e2e-fast.txt) |
| 安装 | `application: applied`；entry active | [QA-REPORT.md](QA-REPORT.md) §QA-06 |
| 配置界面 | `plugins.row.config` occupant active；8 个字段 volatile；5 个客户端校验测试 | [evidence/ui-config.txt](evidence/ui-config.txt) |
| 直接入口 | `sidebar.panellist` / `main` / `settings.section` / `settings.section.icon` 均 active | [evidence/ui-config.txt](evidence/ui-config.txt) |
| 静态 / 打包 | `node --check`、JSON/SVG 解析、`npm pack --dry-run` 通过 | [QA-REPORT.md](QA-REPORT.md) |

E2E 使用临时 headless profile、**本地真实 Jev 服务**（`127.0.0.1:18099/v1`）和本地
LLM stub；该 profile 与测试 session 在测试后已删除。本地 Jev 原始响应见
[evidence/local-jev-probe.txt](evidence/local-jev-probe.txt)。公网 `api.typesafe.ai`
未调用（无托管 key）；配置页的已登录 GUI 目视/点击保存也留待用户确认。

## 5. 可安装交付物

`dist/dsh-jev-model-router-0.4.0.tgz` 是 `npm pack` 生成的安装包；校验值在同目录
`SHA256SUMS.txt`。它包含 runtime、patch、locale、icon、README、CHANGELOG、docs 与 tests。

重新安装方式（任选）：

1. Plugins → Add plugin → 填入公共 npm 包名 `dsh-jev-model-router`；
2. 或选择本目录 `/Users/mac/codes/dsh-z/jev-model-router` 做本地安装；
3. 或在具备 `plugin_manager` 工具的环境使用 `action: install_bundle`，target 为 `dsh-jev-model-router`（或该目录）；
4. 或从 `dist/dsh-jev-model-router-0.4.0.tgz` 安装（需 profile 支持 tarball 安装）。

本工作区的 desktop profile 已指向目录链接，无需重复安装。

## 6. 已知限制与后续

1. **本地服务已联调**：发送新消息时用本地 `0.8B-Instant-MLX-4bit`、阈值 0.5；若要改用托管服务需替换 `baseURL`/`jevModel`/`TYPESAFE_API_KEY`。请按 [ACCEPTANCE.md](ACCEPTANCE.md) §4 做最终确认。
2. **阈值**：当前 0.5；请在自己的数据上测准确率/覆盖率后再调整。
3. 每条新用户轮次都会自动覆盖当前模型；v0.2 没有 per-session 暂停。
4. 只处理 nextTurn 的人类文本消息；steering 消息和纯图片消息不路由。
5. 仅在 DSH `0.3.0-rc.2` 验证；升级 DSH 后应先重跑 `npm test` 和 E2E。
6. “Jev 零幻觉/已校准”不能当作事实假设；插件仅用 `probabilities[choice]` 阈值，失败即保持原模型。
7. 配置页需要已登录的 DSH GUI；本环境无法用未认证浏览器检查视觉呈现，slot occupant 与 settings namespace 已通过 Host/Client inspect 确认。

## 7. 交付判定

**开发交付完成**：需求、设计、实现、质检、验收记录在目录内闭合，代码和 tarball 可安装，
技术质检 P0 通过，本地 Jev 服务真实联调通过。最终验收（公网服务与页面目视）留给用户确认。
