/**
 * Browser half of jev-model-router.
 *
 * Registers a configuration page for the Plugins row
 * `dsh-jev-model-router#jev-model-router`. The page edits the volatile fields that
 * the Host settings service projects from the plugin's Config schema; ordinary
 * fields (notably the row enable switch) stay with the Plugins page itself.
 */
window.__ModuleLoader__.load({
  id: 'dsh-jev-model-router',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'jev-model-router'
    const SETTINGS_NAMESPACE = 'jev-model-router'
    const ROW_CONFIG_KEY = 'dsh-jev-model-router#jev-model-router'
    let requestModelCatalog = null

    const en = {
      summary: 'Route each new user message with TypeSafe Jev.',
      nav: 'Jev model router',
      panel: 'Jev routes',
      loading: 'Loading configuration…',
      unavailable: 'This configuration is not available in the current profile.',
      formUnavailable: 'The configuration form is not available. Open this page from the Plugins page when the settings service is mounted.',
      readOnly: 'This profile does not allow configuration changes.',
      sectionEndpoint: 'Endpoint',
      apiKeyEnv: 'Credential reference',
      apiKeyEnvHint: 'Credential record or environment variable name holding the TypeSafe API key.',
      baseURL: 'Jev API base URL',
      baseURLHint: 'HTTP(S) base URL of the TypeSafe System One API. Both https://host and https://host/v1 (api_base) are accepted; the plugin posts to /v1/systemone.',
      jevModel: 'Jev model',
      jevModelHint: 'Model alias or versioned id, for example jev-latest or 0.8B-Instant-MLX-4bit.',
      sectionDecision: 'Routing decision',
      minProbability: 'Minimum probability',
      minProbabilityHint: '0–1. Switch only when the chosen route probability is at least this value.',
      timeoutMs: 'Timeout (ms)',
      timeoutMsHint: '100–30000. On timeout the current model is kept.',
      maxStateChars: 'Max message characters',
      maxStateCharsHint: '200–200000. Only this prefix of the latest user message is sent to Jev.',
      instructions: 'Routing instructions',
      instructionsHint: 'Instructions for the Jev Choice question. Route criteria are defined below.',
      sectionRoutes: 'Routes',
      routes: 'Routes (JSON)',
      routesHint: 'Array of at least two routes: id, provider, model, criteria, and optional reasoningEffort.',
      modelList: 'Route model list',
      modelListHint: 'Models DSH currently exposes as routable. Use “Add route” to add a route entry, edit its criteria, then save.',
      refreshModels: 'Refresh model list',
      currentRoutes: 'Configured routes',
      noRoutes: 'No routes configured yet. Add at least two routes.',
      availableModels: 'Models available to route',
      addRoute: 'Add route',
      inRoutes: 'In list',
      removeRoute: 'Remove',
      modelsLoading: 'Loading model list…',
      modelsUnavailable: 'Could not load the model list.',
      noModels: 'No routable models are currently available.',
      routeAdded: 'Route added. Edit its criteria and save.',
      routeRemoved: 'Route removed. Save to apply.',
      newRouteCriteria: 'Describe when this route should be chosen.',
      save: 'Save changes',
      discard: 'Discard changes',
      saved: 'Saved.',
      saveFailed: 'Could not save. Check the values and try again.',
      invalidJson: 'Routes must be valid JSON.',
      invalidRoutes: 'Routes must be an array with at least two entries.',
      invalidRouteId: 'Route ids must use letters, digits, underscores or hyphens.',
      duplicateRouteId: 'Route ids must be unique.',
      invalidRoute: 'Each route needs id, provider, model and criteria strings.',
      invalidText: 'Credential reference, URL, model and instructions must be non-empty.',
      invalidURL: 'The API base URL must be an http(s) URL.',
      invalidMinProbability: 'Minimum probability must be a number from 0 to 1.',
      invalidTimeoutMs: 'Timeout must be a number from 100 to 30000.',
      invalidMaxStateChars: 'Max message characters must be a number from 200 to 200000.',
      privacy: 'Privacy: each new user message sends its latest text (up to the limit above) to the Jev API. History, system prompts, tool output and attachments are not sent.',
      enabledNote: 'Enable or disable the router with the switch on the Plugins row. Fields on this page apply immediately.',
      unsaved: 'Unsaved changes',
    }

    const zh = {
      summary: '用 TypeSafe Jev 为每条新的用户消息选择模型路由。',
      nav: 'Jev 模型路由',
      panel: 'Jev 路由',
      loading: '正在加载配置…',
      unavailable: '当前 profile 不提供此配置。',
      formUnavailable: '配置表单不可用。请在设置服务挂载后从 Plugins 页面打开此页。',
      readOnly: '当前 profile 不允许修改配置。',
      sectionEndpoint: '端点',
      apiKeyEnv: '凭据引用',
      apiKeyEnvHint: '保存 TypeSafe API key 的 credentials 记录名或环境变量名。',
      baseURL: 'Jev API 基础地址',
      baseURLHint: 'TypeSafe System One API 的 HTTP(S) 地址；https://host 和 https://host/v1（api_base）都可以，插件会请求 /v1/systemone。',
      jevModel: 'Jev 模型',
      jevModelHint: '模型别名或版本 id，例如 jev-latest 或 0.8B-Instant-MLX-4bit。',
      sectionDecision: '路由判断',
      minProbability: '最低概率',
      minProbabilityHint: '0–1。仅当被选路由的 probability 达到此值时才切换模型。',
      timeoutMs: '超时（毫秒）',
      timeoutMsHint: '100–30000。超时后保持当前模型不变。',
      maxStateChars: '最大消息字符数',
      maxStateCharsHint: '200–200000。只把最新用户消息的这个前缀发送给 Jev。',
      instructions: '路由指令',
      instructionsHint: '发给 Jev Choice 问题的 instructions；各路由的 criteria 在下方定义。',
      sectionRoutes: '路由',
      routes: '路由（JSON）',
      routesHint: '至少两条路由的数组：id、provider、model、criteria，以及可选的 reasoningEffort。',
      modelList: '路由模型清单',
      modelListHint: 'DSH 当前可路由的模型。点“加入路由”会新增一条路由；编辑 criteria 后保存。',
      refreshModels: '刷新模型清单',
      currentRoutes: '已配置路由',
      noRoutes: '还没有路由，请至少添加两条。',
      availableModels: '可加入路由的模型',
      addRoute: '加入路由',
      inRoutes: '已加入',
      removeRoute: '移除',
      modelsLoading: '正在加载模型清单…',
      modelsUnavailable: '无法加载模型清单。',
      noModels: '当前没有可路由的模型。',
      routeAdded: '已加入路由，编辑 criteria 后保存。',
      routeRemoved: '已移除路由，保存后生效。',
      newRouteCriteria: '说明什么时候应该选择这条路由。',
      save: '保存修改',
      discard: '放弃修改',
      saved: '已保存。',
      saveFailed: '保存失败，请检查数值后重试。',
      invalidJson: '路由必须是合法的 JSON。',
      invalidRoutes: '路由必须是至少包含两项的数组。',
      invalidRouteId: '路由 id 只能包含字母、数字、下划线和连字符。',
      duplicateRouteId: '路由 id 不能重复。',
      invalidRoute: '每条路由都需要字符串类型的 id、provider、model 和 criteria。',
      invalidText: '凭据引用、地址、模型和 instructions 不能为空。',
      invalidURL: 'API 基础地址必须是 http(s) URL。',
      invalidMinProbability: '最低概率必须是 0 到 1 的数字。',
      invalidTimeoutMs: '超时必须是 100 到 30000 的数字。',
      invalidMaxStateChars: '最大消息字符数必须是 200 到 200000 的数字。',
      privacy: '隐私：每条新的用户消息都会把最新文本（最多为上面的字符数）发送给 Jev API；不会发送历史、系统提示、工具输出或附件。',
      enabledNote: '启用/停用由 Plugins 页的行开关控制；此页字段会立即生效。',
      unsaved: '有未保存的修改',
    }

    const styles = {
      root: { display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '760px' },
      section: {
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '12px',
        padding: '14px 16px',
        background: 'var(--dsw-alias-bg-layer-1)',
      },
      sectionTitle: {
        margin: '0 0 12px',
        fontSize: '14px',
        fontWeight: 600,
        color: 'var(--dsw-alias-label-primary)',
      },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' },
      field: { display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 },
      label: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      input: {
        font: 'inherit',
        fontSize: '13px',
        color: 'var(--dsw-alias-label-primary)',
        background: 'var(--dsw-alias-bg-base)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: '8px',
        padding: '7px 9px',
        width: '100%',
        boxSizing: 'border-box',
      },
      textarea: {
        font: 'inherit',
        fontSize: '13px',
        lineHeight: 1.45,
        color: 'var(--dsw-alias-label-primary)',
        background: 'var(--dsw-alias-bg-base)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: '8px',
        padding: '7px 9px',
        width: '100%',
        boxSizing: 'border-box',
        resize: 'vertical',
      },
      routesTextarea: {
        minHeight: '220px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      },
      hint: { margin: 0, fontSize: '12px', lineHeight: 1.45, color: 'var(--dsw-alias-label-secondary)' },
      notice: { margin: 0, fontSize: '12px', lineHeight: 1.45, color: 'var(--dsw-alias-label-secondary)' },
      actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' },
      primaryButton: {
        font: 'inherit',
        fontSize: '13px',
        fontWeight: 600,
        color: '#fff',
        background: 'var(--dsw-alias-brand-primary)',
        border: 'none',
        borderRadius: '8px',
        padding: '7px 13px',
        cursor: 'pointer',
      },
      secondaryButton: {
        font: 'inherit',
        fontSize: '13px',
        color: 'var(--dsw-alias-label-primary)',
        background: 'transparent',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: '8px',
        padding: '7px 13px',
        cursor: 'pointer',
      },
      error: { margin: 0, fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)' },
      success: { margin: 0, fontSize: '12px', color: 'var(--dsw-alias-state-success-primary)' },
      message: { margin: 0, fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' },
      panel: {
        height: '100%',
        overflowY: 'auto',
        boxSizing: 'border-box',
        padding: '24px 28px',
        background: 'var(--dsw-alias-bg-base)',
      },
      panelInner: {
        maxWidth: '820px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      },
      panelTitle: {
        margin: 0,
        fontSize: '20px',
        fontWeight: 650,
        color: 'var(--dsw-alias-label-primary)',
      },
      panelSubtitle: {
        margin: '-6px 0 2px',
        fontSize: '13px',
        lineHeight: 1.45,
        color: 'var(--dsw-alias-label-secondary)',
      },
      sectionHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        margin: '0 0 10px',
      },
      sectionHeaderTitle: {
        margin: 0,
        fontSize: '14px',
        fontWeight: 600,
        color: 'var(--dsw-alias-label-primary)',
      },
      subTitle: {
        margin: '14px 0 8px',
        fontSize: '12px',
        fontWeight: 600,
        color: 'var(--dsw-alias-label-primary)',
      },
      list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' },
      row: {
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '12px',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '8px',
        padding: '9px 10px',
        background: 'var(--dsw-alias-bg-base)',
      },
      rowInfo: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 },
      modelName: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      code: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        color: 'var(--dsw-alias-label-secondary)',
        overflowWrap: 'anywhere',
      },
      smallButton: {
        font: 'inherit',
        fontSize: '12px',
        color: 'var(--dsw-alias-label-primary)',
        background: 'transparent',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: '7px',
        padding: '5px 9px',
        cursor: 'pointer',
        flexShrink: 0,
      },
      addedLabel: { fontSize: '12px', color: 'var(--dsw-alias-state-success-primary)', flexShrink: 0 },
      providerBlock: { marginTop: '10px' },
      providerName: {
        margin: '0 0 6px',
        fontSize: '12px',
        fontWeight: 600,
        color: 'var(--dsw-alias-label-secondary)',
      },
    }

    function text(value) {
      return typeof value === 'string' ? value : ''
    }

    function draftFrom(value) {
      const source = value && typeof value === 'object' ? value : {}
      return {
        apiKeyEnv: text(source.apiKeyEnv),
        baseURL: text(source.baseURL),
        jevModel: text(source.jevModel),
        instructions: text(source.instructions),
        minProbability: source.minProbability === undefined ? '' : String(source.minProbability),
        timeoutMs: source.timeoutMs === undefined ? '' : String(source.timeoutMs),
        maxStateChars: source.maxStateChars === undefined ? '' : String(source.maxStateChars),
        routes: JSON.stringify(Array.isArray(source.routes) ? source.routes : [], null, 2),
      }
    }

    function parseDraft(draft) {
      for (const key of ['apiKeyEnv', 'baseURL', 'jevModel', 'instructions']) {
        if (draft[key].trim() === '') return { error: 'invalidText' }
      }
      try {
        const url = new URL(draft.baseURL.trim())
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: 'invalidURL' }
      } catch {
        return { error: 'invalidURL' }
      }

      const minText = draft.minProbability.trim()
      const timeoutText = draft.timeoutMs.trim()
      const maxText = draft.maxStateChars.trim()
      const minProbability = Number(minText)
      const timeoutMs = Number(timeoutText)
      const maxStateChars = Number(maxText)
      if (minText === '' || !Number.isFinite(minProbability) || minProbability < 0 || minProbability > 1) {
        return { error: 'invalidMinProbability' }
      }
      if (timeoutText === '' || !Number.isFinite(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000) {
        return { error: 'invalidTimeoutMs' }
      }
      if (maxText === '' || !Number.isFinite(maxStateChars) || maxStateChars < 200 || maxStateChars > 200_000) {
        return { error: 'invalidMaxStateChars' }
      }

      let parsedRoutes
      try {
        parsedRoutes = JSON.parse(draft.routes)
      } catch {
        return { error: 'invalidJson' }
      }
      if (!Array.isArray(parsedRoutes) || parsedRoutes.length < 2) return { error: 'invalidRoutes' }
      const ids = new Set()
      const routes = []
      for (const route of parsedRoutes) {
        if (route === null || typeof route !== 'object' || Array.isArray(route)) return { error: 'invalidRoute' }
        for (const key of ['id', 'provider', 'model', 'criteria']) {
          if (typeof route[key] !== 'string' || route[key].trim() === '') return { error: 'invalidRoute' }
        }
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(route.id)) return { error: 'invalidRouteId' }
        if (ids.has(route.id)) return { error: 'duplicateRouteId' }
        ids.add(route.id)
        const clean = {
          id: route.id,
          provider: route.provider,
          model: route.model,
          criteria: route.criteria,
        }
        if (route.reasoningEffort !== undefined && route.reasoningEffort !== null) {
          if (typeof route.reasoningEffort !== 'string' || route.reasoningEffort.trim() === '') {
            return { error: 'invalidRoute' }
          }
          clean.reasoningEffort = route.reasoningEffort
        }
        routes.push(clean)
      }

      return {
        value: {
          apiKeyEnv: draft.apiKeyEnv.trim(),
          baseURL: draft.baseURL.trim(),
          jevModel: draft.jevModel.trim(),
          instructions: draft.instructions.trim(),
          minProbability,
          timeoutMs,
          maxStateChars,
          routes,
        },
      }
    }

    function Field({ id, label, hint, children }) {
      return h('div', { style: styles.field },
        h('label', { htmlFor: id, style: styles.label }, label),
        children,
        hint ? h('p', { id: id + '-hint', style: styles.hint }, hint) : null,
      )
    }

    function parseRoutesText(textValue) {
      try {
        const parsed = JSON.parse(textValue)
        return Array.isArray(parsed) ? parsed : null
      } catch {
        return null
      }
    }

    function uniqueRouteId(routes, modelId) {
      let base = String(modelId || 'route').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^[-_]+/, '').replace(/-+$/, '')
      if (base === '') base = 'route'
      else if (!/^[A-Za-z0-9]/.test(base)) base = 'route-' + base
      base = base.slice(0, 48) || 'route'
      let candidate = base
      let suffix = 2
      while (routes.some((route) => route && route.id === candidate)) candidate = `${base}-${suffix++}`
      return candidate
    }

    function useModelCatalog() {
      const [state, setState] = React.useState({ status: 'loading', value: null, error: null })
      const requestRef = React.useRef(0)
      const load = React.useCallback((force) => {
        if (requestModelCatalog === null) {
          setState({ status: 'error', value: null, error: 'model catalog is unavailable' })
          return
        }
        const sequence = ++requestRef.current
        setState((previous) => ({ ...previous, status: 'loading', error: null }))
        requestModelCatalog(force).then((value) => {
          if (requestRef.current === sequence) setState({ status: 'ready', value, error: null })
        }, (error) => {
          if (requestRef.current === sequence) {
            setState({
              status: 'error',
              value: null,
              error: error instanceof Error ? error.message : String(error),
            })
          }
        })
      }, [])
      React.useEffect(() => { load(false) }, [load])
      return [state, () => load(true)]
    }

    function ConfigFields({ form, snapshot, t }) {
      const [draft, setDraft] = React.useState(() => draftFrom(snapshot.value))
      const [busy, setBusy] = React.useState(false)
      const [message, setMessage] = React.useState(null)
      const [modelCatalog, refreshModelCatalog] = useModelCatalog()
      const revision = snapshot.revision

      React.useEffect(() => {
        setDraft(draftFrom(snapshot.value))
      }, [revision])

      const disabled = !snapshot.writable || busy
      const update = (field) => (event) => {
        const value = event.target.value
        setDraft((previous) => ({ ...previous, [field]: value }))
        setMessage(null)
      }
      const dirty = JSON.stringify(draft) !== JSON.stringify(draftFrom(snapshot.value))

      const save = async () => {
        const parsed = parseDraft(draft)
        if (parsed.error !== undefined) {
          setMessage({ kind: 'error', key: parsed.error })
          return
        }
        setBusy(true)
        try {
          const ops = Object.entries(parsed.value).map(([field, value]) => ({
            op: 'set',
            path: [field],
            value,
          }))
          const accepted = await form.mutate(ops, snapshot.revision)
          setMessage(accepted ? { kind: 'success', key: 'saved' } : { kind: 'error', key: 'saveFailed' })
        } catch {
          setMessage({ kind: 'error', key: 'saveFailed' })
        } finally {
          setBusy(false)
        }
      }

      const discard = () => {
        setDraft(draftFrom(snapshot.value))
        setMessage(null)
      }

      const fieldProps = (name) => ({
        id: 'jev-route-' + name,
        'aria-describedby': 'jev-route-' + name + '-hint',
      })
      const input = (name, type, inputMode) => h('input', {
        ...fieldProps(name),
        type,
        inputMode,
        value: draft[name],
        disabled,
        spellCheck: false,
        onChange: update(name),
        style: styles.input,
      })

      const parsedRouteList = parseRoutesText(draft.routes)
      const routeList = parsedRouteList === null ? [] : parsedRouteList
      const isInRoutes = (group, model) => routeList.some((route) => (
        route !== null && typeof route === 'object' && route.provider === group.id && route.model === model.id
      ))

      const addModel = (group, model) => {
        const routes = parseRoutesText(draft.routes)
        if (routes === null) {
          setMessage({ kind: 'error', key: 'invalidJson' })
          return
        }
        if (routes.some((route) => route && route.provider === group.id && route.model === model.id)) return
        const route = {
          id: uniqueRouteId(routes, model.id),
          provider: group.id,
          model: model.id,
          criteria: t('newRouteCriteria'),
        }
        if (model.reasoning && typeof model.reasoning.defaultEffort === 'string') {
          route.reasoningEffort = model.reasoning.defaultEffort
        }
        setDraft((previous) => ({ ...previous, routes: JSON.stringify([...routes, route], null, 2) }))
        setMessage({ kind: 'success', key: 'routeAdded' })
      }

      const removeRoute = (index) => {
        const routes = parseRoutesText(draft.routes)
        if (routes === null) {
          setMessage({ kind: 'error', key: 'invalidJson' })
          return
        }
        setDraft((previous) => ({
          ...previous,
          routes: JSON.stringify(routes.filter((_route, position) => position !== index), null, 2),
        }))
        setMessage({ kind: 'success', key: 'routeRemoved' })
      }

      const modelCatalogSection = h('section', { style: styles.section, 'aria-label': t('modelList') },
        h('div', { style: styles.sectionHeader },
          h('h3', { style: styles.sectionHeaderTitle }, t('modelList')),
          h('button', {
            type: 'button',
            onClick: () => refreshModelCatalog(),
            disabled: modelCatalog.status === 'loading',
            style: { ...styles.secondaryButton, opacity: modelCatalog.status === 'loading' ? 0.5 : 1 },
          }, t('refreshModels')),
        ),
        h('p', { style: styles.notice }, t('modelListHint')),
        h('h4', { style: styles.subTitle }, `${t('currentRoutes')} (${routeList.length})`),
        parsedRouteList === null
          ? h('p', { style: styles.error }, t('invalidJson'))
          : routeList.length === 0
            ? h('p', { style: styles.hint }, t('noRoutes'))
            : h('ul', { style: styles.list },
                routeList.map((route, index) => h('li', {
                  key: `${route && route.id ? route.id : 'route'}-${index}`,
                  style: styles.row,
                },
                h('div', { style: styles.rowInfo },
                  h('span', { style: styles.modelName }, route && route.id ? route.id : '—'),
                  h('code', { style: styles.code }, `${route && route.provider ? route.provider : '?'} / ${route && route.model ? route.model : '?'}`),
                  h('span', { style: styles.hint }, route && typeof route.criteria === 'string' ? route.criteria : ''),
                  route && route.reasoningEffort
                    ? h('span', { style: styles.hint }, `reasoningEffort: ${route.reasoningEffort}`)
                    : null,
                ),
                h('button', {
                  type: 'button',
                  onClick: () => removeRoute(index),
                  disabled,
                  style: { ...styles.smallButton, opacity: disabled ? 0.5 : 1 },
                }, t('removeRoute')),
                )),
              ),
        h('h4', { style: styles.subTitle }, t('availableModels')),
        modelCatalog.status === 'loading'
          ? h('p', { style: styles.message }, t('modelsLoading'))
          : modelCatalog.status === 'error'
            ? h('p', { role: 'alert', style: styles.error }, `${t('modelsUnavailable')} ${modelCatalog.error ?? ''}`)
            : modelCatalog.value && Array.isArray(modelCatalog.value.groups) && modelCatalog.value.groups.length > 0
              ? h('div', {},
                  modelCatalog.value.groups.map((group) => h('div', { key: group.id, style: styles.providerBlock },
                    h('h5', { style: styles.providerName }, group.name ? `${group.name} (${group.id})` : group.id),
                    h('ul', { style: styles.list },
                      (group.models ?? []).map((model) => h('li', {
                        key: `${group.id}-${model.id}`,
                        style: styles.row,
                      },
                      h('div', { style: styles.rowInfo },
                        h('span', { style: styles.modelName }, model.name || model.id),
                        h('code', { style: styles.code }, model.id),
                        model.description ? h('p', { style: styles.hint }, model.description) : null,
                        model.reasoning && model.reasoning.defaultEffort
                          ? h('p', { style: styles.hint }, `reasoningEffort: ${model.reasoning.defaultEffort}`)
                          : null,
                      ),
                      isInRoutes(group, model)
                        ? h('span', { style: styles.addedLabel }, t('inRoutes'))
                        : h('button', {
                            type: 'button',
                            onClick: () => addModel(group, model),
                            disabled,
                            style: { ...styles.smallButton, opacity: disabled ? 0.5 : 1 },
                          }, t('addRoute')),
                      )),
                    ),
                  )),
                  (modelCatalog.value.failures ?? []).map((failure) => h('p', {
                    key: failure.id,
                    style: styles.hint,
                  }, `${failure.name || failure.id}: ${failure.message}`)),
                )
              : h('p', { style: styles.hint }, t('noModels')),
      )

      return h('div', { style: styles.root },
        h('p', { style: styles.notice }, t('enabledNote')),
        h('p', { style: styles.notice }, t('privacy')),
        !snapshot.writable ? h('p', { role: 'status', style: styles.message }, t('readOnly')) : null,

        h('section', { style: styles.section, 'aria-label': t('sectionEndpoint') },
          h('h3', { style: styles.sectionTitle }, t('sectionEndpoint')),
          h('div', { style: styles.grid },
            h(Field, { id: 'jev-route-apiKeyEnv', label: t('apiKeyEnv'), hint: t('apiKeyEnvHint') }, input('apiKeyEnv', 'text')),
            h(Field, { id: 'jev-route-baseURL', label: t('baseURL'), hint: t('baseURLHint') }, input('baseURL', 'text')),
            h(Field, { id: 'jev-route-jevModel', label: t('jevModel'), hint: t('jevModelHint') }, input('jevModel', 'text')),
          ),
        ),

        h('section', { style: styles.section, 'aria-label': t('sectionDecision') },
          h('h3', { style: styles.sectionTitle }, t('sectionDecision')),
          h('div', { style: styles.grid },
            h(Field, { id: 'jev-route-minProbability', label: t('minProbability'), hint: t('minProbabilityHint') },
              input('minProbability', 'text', 'decimal')),
            h(Field, { id: 'jev-route-timeoutMs', label: t('timeoutMs'), hint: t('timeoutMsHint') },
              input('timeoutMs', 'text', 'numeric')),
            h(Field, { id: 'jev-route-maxStateChars', label: t('maxStateChars'), hint: t('maxStateCharsHint') },
              input('maxStateChars', 'text', 'numeric')),
          ),
          h('div', { style: { marginTop: '12px' } },
            h(Field, { id: 'jev-route-instructions', label: t('instructions'), hint: t('instructionsHint') },
              h('textarea', {
                ...fieldProps('instructions'),
                value: draft.instructions,
                disabled,
                rows: 4,
                onChange: update('instructions'),
                style: styles.textarea,
              }),
            ),
          ),
        ),

        h('section', { style: styles.section, 'aria-label': t('sectionRoutes') },
          h('h3', { style: styles.sectionTitle }, t('sectionRoutes')),
          h(Field, { id: 'jev-route-routes', label: t('routes'), hint: t('routesHint') },
            h('textarea', {
              ...fieldProps('routes'),
              value: draft.routes,
              disabled,
              rows: 12,
              spellCheck: false,
              onChange: update('routes'),
              style: { ...styles.textarea, ...styles.routesTextarea },
            }),
          ),
        ),

        modelCatalogSection,

        message === null ? null : h('p', {
          role: message.kind === 'error' ? 'alert' : 'status',
          style: message.kind === 'error' ? styles.error : styles.success,
        }, t(message.key)),

        h('div', { style: styles.actions },
          h('button', {
            type: 'button',
            onClick: save,
            disabled: disabled || !dirty,
            style: { ...styles.primaryButton, opacity: disabled || !dirty ? 0.5 : 1 },
          }, busy ? t('save') + '…' : t('save')),
          h('button', {
            type: 'button',
            onClick: discard,
            disabled: disabled || !dirty,
            style: { ...styles.secondaryButton, opacity: disabled || !dirty ? 0.5 : 1 },
          }, t('discard')),
          dirty ? h('span', { style: styles.message }, t('unsaved')) : null,
        ),
      )
    }

    function ConfigForm({ form, t }) {
      const snapshot = form.state
      if (snapshot.status === 'loading') {
        return h('p', { style: styles.message }, t('loading'))
      }
      if (snapshot.status !== 'ready' || snapshot.value === undefined) {
        return h('p', { style: styles.message }, t('unavailable'))
      }
      return h(ConfigFields, { form, snapshot, t })
    }

    function ConfigPage(props) {
      const { view, form } = props
      const t = props.t ?? ((key) => en[key] ?? key)
      if (view === 'summary') return t('summary')
      if (form === undefined) {
        return h('p', { style: styles.message }, t('formUnavailable'))
      }
      return h(ConfigForm, { form, t })
    }

    function useConfigPageForm(configForm) {
      const snapshot = React.useSyncExternalStore(
        (listener) => configForm.subscribe(listener),
        () => configForm.getSnapshot(),
      )
      return React.useMemo(() => ({
        state: snapshot,
        mutate: (ops, revision) => configForm.mutate(ops, revision),
      }), [snapshot, configForm])
    }

    function JevSettingsSection({ configForm, t }) {
      const form = useConfigPageForm(configForm)
      return h(ConfigForm, { form, t })
    }

    function JevMainPanel({ configForm, t }) {
      const form = useConfigPageForm(configForm)
      return h('div', { style: styles.panel },
        h('div', { style: styles.panelInner },
          h('h1', { style: styles.panelTitle }, t('nav')),
          h('p', { style: styles.panelSubtitle }, t('summary')),
          h(ConfigForm, { form, t }),
        ),
      )
    }

    function JevPanelIcon({ size = 36, active = false }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', opacity: active ? 1 : 0.78 },
      },
      h('circle', { cx: '5.8', cy: '18', r: '2.3', fill: 'currentColor' }),
      h('path', { d: 'M8.1 18H14.1', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' }),
      h('path', { d: 'M14.1 18L20.3 10.2H28.2', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M25.4 7.6L28.2 10.2L25.4 12.8', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M14.1 18L20.3 25.8H28.2', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M25.4 23.2L28.2 25.8L25.4 28.4', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function createModelCatalogLoader(ctx) {
      let cache = null
      return (force) => {
        if (!force && cache !== null) return cache
        const request = ctx.remote.models.catalog().then((result) => {
          if (!result.ok) throw new Error(result.error.message || result.error.code)
          return result.value
        })
        cache = request
        request.catch(() => { if (cache === request) cache = null })
        return request
      }
    }

    function apply(ctx) {
      requestModelCatalog = createModelCatalogLoader(ctx)
      ctx.effect(() => ctx.locale.register(NS, { en, zh }))
      ctx.effect(() => ctx.configForms.whileServed([SETTINGS_NAMESPACE], () => {
        const offRow = ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: ROW_CONFIG_KEY,
          locale: NS,
        }, ConfigPage))
        const configForm = ctx.configForms.get(SETTINGS_NAMESPACE)
        const offSection = ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'jev-model-router',
          order: 30,
          label: () => ctx.locale.bind(NS)('nav'),
          locale: NS,
          inject: () => ({ configForm }),
        }, JevSettingsSection))
        const offSectionIcon = ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'jev-model-router',
          locale: NS,
        }, JevPanelIcon))
        const offPanel = ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'jev-model-router',
          locale: NS,
          inject: () => ({ configForm }),
        }, JevMainPanel))
        const offPanelIcon = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'jev-model-router',
          order: 20,
          locale: NS,
          label: () => ctx.locale.bind(NS)('panel'),
        }, JevPanelIcon))
        return () => {
          offRow()
          offSection()
          offSectionIcon()
          offPanel()
          offPanelIcon()
        }
      }))
    }

    return {
      name: 'jev-model-router',
      inject: ['slots', 'locale', 'configForms', 'remote', 'remote.models'],
      apply,
      // Internal helpers used by test/client.test.mjs; not a public API.
      __test: { draftFrom, parseDraft, parseRoutesText, uniqueRouteId },
    }
  },
})
