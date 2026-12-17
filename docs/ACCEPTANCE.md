# jev-model-router 验收记录

| 项 | 内容 |
|---|---|
| 验收版本 | 0.4.0 |
| 验收日期 | 2026-12-18 |
| 依据 | [REQUIREMENTS.md](REQUIREMENTS.md) v1.3、[QA-REPORT.md](QA-REPORT.md) |
| 验收环境 | DSH `0.3.0-rc.2`，启用 desktop profile；E2E 用临时 headless profile + 本地真实 Jev 服务 + LLM stub |
| 结论 | **技术验收通过（有条件通过）**；本地 Jev 已联调；公网 TypeSafe API 与最终用户验收待完成 |

## 1. 验收门槛

- Gate 1：P0 需求全部通过；
- Gate 2：无未解决的 P0/P1 缺陷；
- Gate 3：安装状态为 `applied` 且插件为 `active`；
- Gate 4：用户最终确认（未完成；见第 4 节）。

Gate 1–3 已满足；Gate 4 待用户完成。

## 2. 验收检查表

| 验收项 | 对应需求 | 通过条件 | 证据 | 状态 |
|---|---|---|---|---|
| AC-01 单测 | FR-01..FR-19 / NFR-03 | `npm test` 全部通过 | 15/15 PASS；[evidence/unit-tests.txt](evidence/unit-tests.txt) | **PASS** |
| AC-02 deep 路由 E2E | FR-02/03/04 | 复杂消息 → `deep-model`，且请求头使用它 | 本地 Jev choice=deep p=0.974；session `model/selection` seq=5；`request/header`=deep-model；[e2e-deep.txt](evidence/e2e-deep.txt) | **PASS** |
| AC-03 fast 路由 E2E | FR-02/03/04 | 简单消息 → `fast-model`，且请求头使用它 | 本地 Jev choice=fast p=0.904；request/header=fast-model；[e2e-fast.txt](evidence/e2e-fast.txt) | **PASS** |
| AC-04 同一轮生效 | FR-04/14 | `model/selection` 在 `turn/start` 之前，`request/header` 等于选定路由 | seq5 < seq6；request/header seq13 为 deep-model | **PASS** |
| AC-05 失败安全 | FR-03/08/13 | 概率低、HTTP 500、缺 key、超时、模型校验失败均不切换、不抛异常 | 单测 `low probability...` 与 `invalid configured route...` | **PASS** |
| AC-06 用户消息过滤 | FR-01/11 | 仅 `source.kind='user'` 且非空文本；不发送历史/工具输出；超长截断 | 单测 `extractUserText...`、`makeState`、请求体断言 | **PASS** |
| AC-07 配置与范围 | FR-06/10 | 路由至少两条；id 唯一；非法配置报错；`enabled=false` 不注册监听器 | 单测 `validateConfig...`、`disabled config...` | **PASS** |
| AC-08 凭据与脱敏 | FR-07 | 先 credentials、后 env；日志无 key 和消息文本 | 单测 key 日志断言；源码检查 | **PASS** |
| AC-09 安装/可发现性 | FR-12 | `application: applied`；entry active；Config schema 可读 | `plugin_manager`、`cordis_inspect` 输出；见 QA-06 | **PASS** |
| AC-10 交付材料 | NFR-02/04/07 | 需求、设计、QA、验收、README、CHANGELOG、tarball 齐全 | 本目录及 `dist/`（见 DELIVERY.md） | **PASS** |
| AC-11 本地 Jev 联调 | FR-02 | 用本地 `http://127.0.0.1:18099/v1`、模型 `0.8B-Instant-MLX-4bit`、阈值 0.5 成功路由 | deep p=0.974 → deep-model；fast p=0.904 → fast-model；[evidence/e2e-deep.txt](evidence/e2e-deep.txt)、[evidence/local-jev-probe.txt](evidence/local-jev-probe.txt) | **PASS** |
| AC-12 UI 目视 | FR-12 | Plugins 页显示 title/description/icon 且无诊断错误 | 文件/Config schema 已检查；本模型无法读图、未做目视 | **未验证（非阻断）** |
| AC-13 配置界面入口 | FR-16/17 | `plugins.row.config` slot occupant active；settings namespace served；8 个字段为 volatile | [evidence/ui-config.txt](evidence/ui-config.txt)；`cordis_inspect` Slots / Config | **PASS** |
| AC-14 配置界面校验 | FR-18 | 客户端 JSON/route/数值校验单测通过 | 5 个 client 单测（含于 15/15）；`client.js` | **PASS** |
| AC-15 配置页点击保存/目视 | FR-16/17 | 已登录 GUI 中可见表单，修改并保存后 revision 更新 | 当前未取得已登录 GUI 的检查能力；需用户从已打开窗口确认 | **待用户验收** |
| AC-16 公网 TypeSafe | FR-02 | 使用托管 `api.typesafe.ai` 与真实 key | 未执行；本地兼容服务已验证协议 | **未验证（非阻断）** |
| AC-17 直接 UI 入口 | FR-16 | 左侧栏图标、main 面板、Settings 页面与 Settings 图标均 active | `sidebar.panellist` / `main` / `settings.section` / `settings.section.icon` 的 occupant 均为 `jev-model-router` 且 active；[evidence/ui-config.txt](evidence/ui-config.txt) | **PASS** |
| AC-18 路由模型清单 | FR-19 | 配置页列出当前路由与 DSH 可路由模型；支持加入/移除/刷新 | `parseRoutesText` / `uniqueRouteId` 单测通过；`client.js` 调用 `ctx.remote.models.catalog()` | **静态/单测 PASS；实际目录点击待目视** |

## 3. 阶段结论

| 阶段 | 状态 | 产出 |
|---|---|---|
| 需求 | 完成 | [REQUIREMENTS.md](REQUIREMENTS.md) |
| 设计 | 完成 | [DESIGN.md](DESIGN.md) |
| 实现 | 完成 | `index.js`、`client.js`、`lib/router.js`、`cordis.patch.yml`、locale、icon |
| 质检 | 完成 | [QA-REPORT.md](QA-REPORT.md)、15 个单测、2 个真实本地 Jev E2E、slot/config 验证 |
| 验收 | 技术验收通过 | 本文档 |
| 交付 | 已交付，待用户最终确认 | [DELIVERY.md](DELIVERY.md)、tarball |

## 4. 待用户执行的三项

1. 本地 Jev 服务已配置：`baseURL=http://127.0.0.1:18099/v1`、`jevModel=0.8B-Instant-MLX-4bit`、`minProbability=0.5`、`TYPESAFE_API_KEY=local`（credentials ref）。发送一条新用户消息，确认所选模型与预期一致。若要改用托管服务，替换 baseURL/model/key。
2. 从任一新入口打开配置页：左侧栏 **Jev 路由** 图标，或 **Settings / 设置 → Jev 模型路由**；也可以继续使用 Plugins → `jev-model-router` 行的 configure。确认配置页显示端点、路由判断、routes 三组字段。
3. 在配置页做一次保存（例如把 `minProbability` 改 0.01 再改回 0.5），确认出现 “Saved.” 且设置保留；如有异常请反馈截图/错误文本。

建议验收消息：

- 简单：`Reply with the single word OK.`（期望 fast 路由）
- 复杂：`Design a multi-step migration architecture and debug the plan.`（期望 deep 路由；本地 Jev 实测 p=0.974）

## 5. 签署

| 角色 | 结论 | 时间 |
|---|---|---|
| 开发 / 质检（DSH Agent `lead`） | 技术验收通过，提交最终用户验收 | 2026-12-18 |
| 产品 / 最终用户 | ☐ 待确认 | — |
