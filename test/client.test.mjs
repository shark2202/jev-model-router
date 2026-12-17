import assert from 'node:assert/strict'
import { test } from 'node:test'

import { pathToFileURL } from 'node:url'

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load(spec) {
      loaded = spec
    },
  },
}

await import(pathToFileURL(new URL('../client.js', import.meta.url).pathname).href)

const plugin = loaded.factory((name) => {
  if (name === 'react') return { createElement() {} }
  throw new Error(`unexpected client import: ${name}`)
})
const { draftFrom, parseDraft, parseRoutesText, uniqueRouteId } = plugin.__test

function source() {
  return {
    apiKeyEnv: 'TYPESAFE_API_KEY',
    baseURL: 'https://api.typesafe.ai',
    jevModel: 'jev-latest',
    instructions: 'Choose the route.',
    minProbability: 0.55,
    timeoutMs: 1500,
    maxStateChars: 4000,
    routes: [
      { id: 'fast', provider: 'p', model: 'fast-model', criteria: 'Routine.' },
      { id: 'deep', provider: 'p', model: 'deep-model', criteria: 'Complex.', reasoningEffort: 'high' },
    ],
  }
}

test('client module registers the row configuration page for the expected key', () => {
  assert.equal(loaded.id, 'dsh-jev-model-router')
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'configForms', 'remote', 'remote.models'])
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual(Object.keys(plugin.__test).sort(), ['draftFrom', 'parseDraft', 'parseRoutesText', 'uniqueRouteId'])
})

test('draftFrom and parseDraft round-trip a valid configuration', () => {
  const draft = draftFrom(source())
  const parsed = parseDraft(draft)
  assert.equal(parsed.error, undefined)
  assert.deepEqual(parsed.value, source())
})

test('parseDraft rejects malformed route JSON and invalid route arrays', () => {
  const draft = draftFrom(source())
  assert.equal(parseDraft({ ...draft, routes: '{' }).error, 'invalidJson')
  assert.equal(parseDraft({ ...draft, routes: '[]' }).error, 'invalidRoutes')
  assert.equal(parseDraft({ ...draft, routes: JSON.stringify([source().routes[0]]) }).error, 'invalidRoutes')
  const duplicate = source().routes.map((route) => ({ ...route, id: 'same' }))
  assert.equal(parseDraft({ ...draft, routes: JSON.stringify(duplicate) }).error, 'duplicateRouteId')
})

test('parseDraft rejects invalid route fields and bounds', () => {
  const draft = draftFrom(source())
  const route = { ...source().routes[0], criteria: '' }
  assert.equal(parseDraft({ ...draft, routes: JSON.stringify([route, source().routes[1]]) }).error, 'invalidRoute')
  const badId = { ...source().routes[0], id: 'has space' }
  assert.equal(parseDraft({ ...draft, routes: JSON.stringify([badId, source().routes[1]]) }).error, 'invalidRouteId')
  assert.equal(parseDraft({ ...draft, minProbability: '1.1' }).error, 'invalidMinProbability')
  assert.equal(parseDraft({ ...draft, timeoutMs: '99' }).error, 'invalidTimeoutMs')
  assert.equal(parseDraft({ ...draft, maxStateChars: '199' }).error, 'invalidMaxStateChars')
  assert.equal(parseDraft({ ...draft, baseURL: 'ftp://example.com' }).error, 'invalidURL')
  assert.equal(parseDraft({ ...draft, instructions: '  ' }).error, 'invalidText')
})

test('parseRoutesText and uniqueRouteId support adding catalog models as routes', () => {
  assert.deepEqual(parseRoutesText('[]'), [])
  assert.equal(parseRoutesText('{'), null)
  assert.equal(parseRoutesText('{"not":"an array"}'), null)
  assert.equal(uniqueRouteId([], 'Qwen3.5-35B-A3B'), 'Qwen3-5-35B-A3B')
  assert.equal(uniqueRouteId([{ id: 'Qwen3-5-35B-A3B' }], 'Qwen3.5-35B-A3B'), 'Qwen3-5-35B-A3B-2')
  assert.equal(uniqueRouteId([], '0.8B-Instant-MLX-4bit'), '0-8B-Instant-MLX-4bit')
  assert.equal(uniqueRouteId([], '---'), 'route')
})
