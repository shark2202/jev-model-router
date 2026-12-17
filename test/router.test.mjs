import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildSystemOneRequest,
  createJevModelRouter,
  extractUserText,
  interpretChoice,
  isUserPromptMessage,
  makeState,
  snapshotConfig,
  systemOneEndpoint,
  validateConfig,
} from '../lib/router.js'

const ENV_NAME = 'JEV_MODEL_ROUTER_TEST_KEY'

function baseConfig(overrides = {}) {
  return {
    enabled: true,
    apiKeyEnv: ENV_NAME,
    baseURL: 'http://127.0.0.1:9',
    jevModel: 'jev-latest',
    instructions: 'Choose the route.',
    minProbability: 0.55,
    timeoutMs: 1000,
    maxStateChars: 4000,
    routes: [
      { id: 'fast', provider: 'test-provider', model: 'fast-model', criteria: 'Cheap routine work.' },
      {
        id: 'deep',
        provider: 'test-provider',
        model: 'deep-model',
        reasoningEffort: 'high',
        criteria: 'Complex reasoning or debugging.',
      },
    ],
    ...overrides,
  }
}

let messageCounter = 0
function userMessage(text) {
  messageCounter += 1
  return {
    id: `message-${messageCounter}`,
    role: 'user',
    source: { kind: 'user' },
    content: [{ type: 'text', text }],
  }
}

function choiceResponse(route = 'deep', probability = 0.82) {
  const probabilities = route === 'deep'
    ? { fast: 1 - probability, deep: probability }
    : { fast: probability, deep: 1 - probability }
  return {
    model: 'jev-1.13.0',
    answers: {
      route: {
        type: 'choice',
        choice: route,
        probabilities,
        confidence: 0.6,
      },
    },
    usage: { input_tokens: 120, output_tokens: 2 },
  }
}

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function waitFor(check, attempts = 100) {
  for (let i = 0; i < attempts; i += 1) {
    if (check()) return
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
  throw new Error('waitFor: condition did not become true')
}

function makeContext({ fetch, credentials, llm } = {}) {
  const listeners = new Map()
  const logs = { info: [], warn: [] }
  const ctx = {
    fetchImpl: fetch,
    logger: {
      info: (...args) => logs.info.push(args.join(' ')),
      warn: (...args) => logs.warn.push(args.join(' ')),
    },
    on(event, handler) {
      const handlers = listeners.get(event) ?? []
      handlers.push(handler)
      listeners.set(event, handlers)
      return () => {
        const current = listeners.get(event) ?? []
        const index = current.indexOf(handler)
        if (index >= 0) current.splice(index, 1)
      }
    },
    get(service) {
      if (service === 'credentials') return credentials
      if (service === 'llm') return llm
      return undefined
    },
    async emit(event, payload) {
      for (const handler of [...(listeners.get(event) ?? [])]) {
        await handler(payload)
      }
    },
    listenerCount(event) {
      return (listeners.get(event) ?? []).length
    },
  }
  return { ctx, logs }
}

function makeAgent({ status = 'idle' } = {}) {
  const agent = {
    status,
    inbox: { nextTurn: [], nextStep: [] },
    selection: null,
    selections: [],
    maintenanceActive: false,
    maintenancePromise: null,
    model: {
      current: () => agent.selection,
      select(selection) {
        agent.selection = selection
        agent.selections.push(selection)
      },
    },
    runMaintenance(task) {
      if (agent.maintenanceActive) throw new Error('another maintenance task owns the agent')
      agent.maintenanceActive = true
      const controller = new AbortController()
      agent.maintenancePromise = (async () => {
        try {
          await task(controller.signal)
        } finally {
          agent.maintenanceActive = false
        }
      })()
      return agent.maintenancePromise
    },
  }
  return agent
}

test('validateConfig applies defaults and validates routes', () => {
  const config = validateConfig({
    routes: baseConfig().routes,
  })
  assert.equal(config.enabled, true)
  assert.equal(config.apiKeyEnv, 'TYPESAFE_API_KEY')
  assert.equal(config.baseURL, 'https://api.typesafe.ai')
  assert.equal(config.jevModel, 'jev-latest')
  assert.equal(config.minProbability, 0.55)
  assert.equal(config.routes[1].reasoningEffort, 'high')

  assert.throws(
    () => validateConfig(baseConfig({ routes: [baseConfig().routes[0]] })),
    /at least two routes/,
  )
  assert.throws(
    () => validateConfig(baseConfig({ routes: [baseConfig().routes[0], baseConfig().routes[0]] })),
    /duplicate route id/,
  )
  assert.throws(() => validateConfig(baseConfig({ minProbability: 1.1 })), /between 0 and 1/)
  assert.throws(() => validateConfig(baseConfig({ routes: [{ ...baseConfig().routes[0], id: 'bad id' }] })), /must match/)
})

test('extractUserText and isUserPromptMessage only accept human user text', () => {
  const message = {
    ...userMessage('hello'),
    content: [{ type: 'text', text: 'hello' }, { type: 'image', url: 'ignored' }],
  }
  assert.equal(extractUserText(message), 'hello')
  assert.equal(isUserPromptMessage(message), true)
  assert.equal(isUserPromptMessage({ ...message, role: 'assistant' }), false)
  assert.equal(isUserPromptMessage({ ...message, source: { kind: 'agent-instructions' } }), false)
  assert.equal(isUserPromptMessage({ ...message, content: [{ type: 'image' }] }), false)
})

test('buildSystemOneRequest and interpretChoice use the choice probability', () => {
  const config = validateConfig(baseConfig())
  const state = makeState('x'.repeat(10), 4)
  assert.deepEqual(state, { latest_user_message: 'xxxx', truncated: true })

  const request = buildSystemOneRequest(config, state)
  assert.equal(request.model, 'jev-latest')
  assert.deepEqual(Object.keys(request.questions.route.criteria), ['fast', 'deep'])
  assert.equal(request.questions.route.type, 'choice')
  assert.equal(request.state.truncated, true)

  const answer = interpretChoice(config, choiceResponse('deep', 0.82))
  assert.equal(answer.route.id, 'deep')
  assert.equal(answer.probability, 0.82)
  assert.equal(interpretChoice(config, choiceResponse('deep', 0.54)), null)
  assert.equal(interpretChoice(config, { answers: { route: { type: 'choice', choice: 'deep' } } }), null)
  assert.equal(interpretChoice(config, { answers: { route: { type: 'choice', choice: 'other', probabilities: { other: 0.99 } } } }), null)
})

test('systemOneEndpoint accepts a root URL and a TypeSafe-style /v1 api_base', () => {
  assert.equal(systemOneEndpoint('https://api.typesafe.ai'), 'https://api.typesafe.ai/v1/systemone')
  assert.equal(systemOneEndpoint('http://127.0.0.1:18099/v1'), 'http://127.0.0.1:18099/v1/systemone')
  assert.equal(systemOneEndpoint('http://127.0.0.1:18099/v1/'), 'http://127.0.0.1:18099/v1/systemone')
})

test('idle insert holds the wake in maintenance, routes once, then uses the claim event', async () => {
  delete process.env[ENV_NAME]
  const pending = deferred()
  const fetchCalls = []
  const credentials = { resolve: async () => ({ value: 'test-key' }) }
  const { ctx, logs } = makeContext({
    credentials,
    fetch: async (url, options) => {
      fetchCalls.push({ url, options, body: JSON.parse(options.body) })
      return pending.promise
    },
  })
  const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
  const agent = makeAgent()
  const message = userMessage('Design a robust migration architecture.')
  agent.inbox.nextTurn.push(message)

  await ctx.emit('agent/inbox/inserted', { agent, message })
  assert.equal(fetchCalls.length, 1)
  assert.equal(agent.maintenanceActive, true)
  assert.equal(agent.selection, null)
  assert.equal(fetchCalls[0].url, 'http://127.0.0.1:9/v1/systemone')
  assert.equal(fetchCalls[0].options.headers.Authorization, 'Bearer test-key')
  assert.equal(fetchCalls[0].body.questions.route.instructions, 'Choose the route.')
  assert.equal(fetchCalls[0].body.state.latest_user_message, message.content[0].text)

  pending.resolve(response(choiceResponse('deep', 0.82)))
  await waitFor(() => agent.selection !== null)
  assert.deepEqual(agent.selection, { provider: 'test-provider', model: 'deep-model', reasoningEffort: 'high' })
  assert.equal(agent.selections.length, 1)
  assert.equal(logs.info.some((line) => line.includes('deep')), true)
  assert.equal([...logs.info, ...logs.warn].some((line) => line.includes('test-key')), false)

  // Claiming the message must not apply the same decision a second time.
  await ctx.emit('agent/inbox/claimed', { agent, message })
  assert.equal(agent.selections.length, 1)

  // Cleanup removes every listener.
  dispose()
  const before = fetchCalls.length
  await ctx.emit('agent/inbox/inserted', { agent, message })
  assert.equal(fetchCalls.length, before)
})

test('a queued message is routed at claim, not during the running turn', async () => {
  delete process.env[ENV_NAME]
  const pending = deferred()
  const { ctx } = makeContext({
    credentials: { resolve: async () => ({ value: 'test-key' }) },
    fetch: async () => pending.promise,
  })
  const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
  const agent = makeAgent({ status: 'running' })
  const message = userMessage('Debug this intermittent failure.')
  agent.inbox.nextTurn.push(message)

  await ctx.emit('agent/inbox/inserted', { agent, message })
  assert.equal(agent.maintenanceActive, false)
  assert.equal(agent.selection, null)

  pending.resolve(response(choiceResponse('deep', 0.9)))
  // turn-stopping awaits the pending classification, but must not select.
  await ctx.emit('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
  assert.equal(agent.selection, null)

  await ctx.emit('agent/inbox/claimed', { agent, message })
  assert.deepEqual(agent.selection, { provider: 'test-provider', model: 'deep-model', reasoningEffort: 'high' })
  assert.equal(agent.selections.length, 1)
  dispose()
})

test('low probability, HTTP failure, missing key and timeout keep the current model', async () => {
  delete process.env[ENV_NAME]
  // Low probability.
  {
    const { ctx } = makeContext({
      credentials: { resolve: async () => ({ value: 'test-key' }) },
      fetch: async () => response(choiceResponse('fast', 0.54)),
    })
    const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
    const agent = makeAgent()
    const message = userMessage('hello')
    agent.inbox.nextTurn.push(message)
    await ctx.emit('agent/inbox/inserted', { agent, message })
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(agent.selection, null)
    dispose()
  }

  // HTTP failure.
  {
    const { ctx, logs } = makeContext({
      credentials: { resolve: async () => ({ value: 'test-key' }) },
      fetch: async () => response({ detail: 'nope' }, 500),
    })
    const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
    const agent = makeAgent()
    const message = userMessage('hello')
    agent.inbox.nextTurn.push(message)
    await ctx.emit('agent/inbox/inserted', { agent, message })
    await waitFor(() => logs.warn.length > 0)
    assert.equal(agent.selection, null)
    assert.match(logs.warn[0], /HTTP 500/)
    dispose()
  }

  // Missing key: no request and one warning.
  {
    let fetchCalls = 0
    const { ctx, logs } = makeContext({
      credentials: { resolve: async () => undefined },
      fetch: async () => { fetchCalls += 1; return response(choiceResponse()) },
    })
    const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
    const agent = makeAgent()
    const message = userMessage('hello')
    agent.inbox.nextTurn.push(message)
    await ctx.emit('agent/inbox/inserted', { agent, message })
    await waitFor(() => logs.warn.length > 0)
    assert.equal(fetchCalls, 0)
    assert.equal(agent.selection, null)
    assert.match(logs.warn[0], /JEV_MODEL_ROUTER_TEST_KEY/)
    dispose()
  }

  // Timeout: the fetch is aborted and the current model stays.
  {
    const { ctx } = makeContext({
      credentials: { resolve: async () => ({ value: 'test-key' }) },
      fetch: async (_url, options) => new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason ?? new Error('aborted')), { once: true })
      }),
    })
    const dispose = createJevModelRouter(ctx, baseConfig({ timeoutMs: 100 }), { logger: ctx.logger, fetch: ctx.fetchImpl })
    const agent = makeAgent()
    const message = userMessage('hello')
    agent.inbox.nextTurn.push(message)
    await ctx.emit('agent/inbox/inserted', { agent, message })
    await waitFor(() => !agent.maintenanceActive, 200)
    assert.equal(agent.selection, null)
    dispose()
  }
})

test('invalid configured route is not selected when the llm service rejects it', async () => {
  delete process.env[ENV_NAME]
  const { ctx, logs } = makeContext({
    credentials: { resolve: async () => ({ value: 'test-key' }) },
    fetch: async () => response(choiceResponse('deep', 0.9)),
    llm: {
      resolveModelInfo: async () => {
        throw new Error('model is not available')
      },
    },
  })
  const dispose = createJevModelRouter(ctx, baseConfig(), { logger: ctx.logger, fetch: ctx.fetchImpl })
  const agent = makeAgent()
  const message = userMessage('hello')
  agent.inbox.nextTurn.push(message)
  await ctx.emit('agent/inbox/inserted', { agent, message })
  await waitFor(() => logs.warn.length > 0)
  assert.equal(agent.selection, null)
  assert.match(logs.warn[0], /not available/)
  dispose()
})

test('disabled config registers no listeners and makes no request', async () => {
  delete process.env[ENV_NAME]
  let fetchCalls = 0
  const { ctx } = makeContext({
    credentials: { resolve: async () => ({ value: 'test-key' }) },
    fetch: async () => {
      fetchCalls += 1
      return response(choiceResponse('deep', 0.9))
    },
  })
  const dispose = createJevModelRouter(
    ctx,
    baseConfig({ enabled: false, routes: [] }),
    { logger: ctx.logger, fetch: ctx.fetchImpl },
  )
  for (const event of ['agent/inbox/inserted', 'agent/inbox/claimed', 'agent/inbox/discarded', 'agent/turn-stopping']) {
    assert.equal(ctx.listenerCount(event), 0)
  }
  const agent = makeAgent()
  const message = userMessage('hello')
  agent.inbox.nextTurn.push(message)
  await ctx.emit('agent/inbox/inserted', { agent, message })
  assert.equal(fetchCalls, 0)
  assert.equal(agent.selection, null)
  dispose()
})

test('snapshotConfig unwraps volatile refs and the router rereads live values', async () => {
  delete process.env[ENV_NAME]
  const ref = (value) => {
    let current = value
    return { get: () => current, set: (next) => { current = next } }
  }
  const threshold = ref(0.9)
  const raw = {
    enabled: true,
    apiKeyEnv: ref(ENV_NAME),
    baseURL: ref('http://127.0.0.1:9'),
    jevModel: ref('jev-latest'),
    instructions: ref('Choose the route.'),
    minProbability: threshold,
    timeoutMs: ref(1000),
    maxStateChars: ref(4000),
    routes: ref(baseConfig().routes),
  }
  assert.equal(snapshotConfig(raw).minProbability, 0.9)
  assert.equal(snapshotConfig(raw).apiKeyEnv, ENV_NAME)
  assert.equal(snapshotConfig(raw).routes.length, 2)

  let fetchCalls = 0
  const { ctx } = makeContext({
    credentials: { resolve: async () => ({ value: 'test-key' }) },
    fetch: async () => {
      fetchCalls += 1
      return response(choiceResponse('deep', 0.8))
    },
  })
  const dispose = createJevModelRouter(ctx, raw, { logger: ctx.logger, fetch: ctx.fetchImpl })
  const agent = makeAgent()

  const first = userMessage('first')
  agent.inbox.nextTurn.push(first)
  await ctx.emit('agent/inbox/inserted', { agent, message: first })
  await waitFor(() => !agent.maintenanceActive)
  assert.equal(agent.selection, null)
  await ctx.emit('agent/inbox/claimed', { agent, message: first })
  agent.inbox.nextTurn.length = 0

  threshold.set(0.5)
  const second = userMessage('second')
  agent.inbox.nextTurn.push(second)
  await ctx.emit('agent/inbox/inserted', { agent, message: second })
  await waitFor(() => agent.selection !== null)
  assert.deepEqual(agent.selection, { provider: 'test-provider', model: 'deep-model', reasoningEffort: 'high' })
  assert.equal(fetchCalls, 2)
  dispose()
})
