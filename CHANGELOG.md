# Changelog

## 0.4.0 — 2026-12-18

- Add the **route model list** to the configuration page:
  - reads DSH's routable model catalog through `ctx.remote.models.catalog()`;
  - shows configured routes with id, provider/model, criteria and remove action;
  - lists available models per provider with provider/model id and an
    "Add route" action that appends a route entry, default criteria and the
    model's default reasoning effort;
  - has a refresh button, loading/error/empty states, duplicate detection and
    route-id generation.
- The config form still stages edits: add/remove changes are written to
  `routes` JSON and take effect when Save is pressed.
- Add two more client tests (15 total).
- Publish as the public npm package `dsh-jev-model-router` (the npm name
  `jev-model-router` was already taken). The installed bundle's row id and
  settings namespace remain `jev-model-router`.

## 0.3.0 — 2026-12-17

- Add direct UI entries for the configuration:
  - a **Jev 路由 / Jev routes** icon in the main sidebar (`sidebar.panellist`),
    opening a full `main` panel with the same config form;
  - a **Jev 模型路由 / Jev model router** page in Settings (`settings.section`),
    plus its navigation icon.
- Keep the existing Plugins row `configure` page; all three surfaces share the
  same settings-backed form and save path.
- Reuse the same form component through a `useSyncExternalStore` adapter over
  `ctx.configForms`, so the sidebar/Settings pages stay live without an owner
  form prop.

## 0.2.0 — 2026-12-17

- Add the browser configuration page on the Plugins row
  (`plugins.row.config`, key `jev-model-router#jev-model-router`).
- Expose editable fields through DSH's settings form projection by making
  `apiKeyEnv`, `baseURL`, `jevModel`, `instructions`, `minProbability`,
  `timeoutMs`, `maxStateChars` and `routes` volatile.
- Re-read volatile config on every routing attempt; invalid live edits keep the
  last valid configuration.
- Add `client.js`, client validation tests and `docs/evidence/ui-config.txt`.
- The row enable switch remains the on/off control; `enabled` stays an ordinary
  (non-volatile) field.

## 0.1.0 — 2026-12-16

- Initial `jev-model-router` Host-only bundle.
- Routes each new user turn with one TypeSafe Jev `Choice` question.
- Adds threshold gating, credential resolution, timeouts, API/JSON error handling,
  model-route validation, throttled logging and cleanup on plugin unload.
- Applies the selection before the turn's first model step through the
  `inbox → maintenance / turn-stopping → claim` flow.
- Adds unit tests, E2E evidence, requirements, design, QA, acceptance and
  delivery documents, locale metadata and an SVG icon.
