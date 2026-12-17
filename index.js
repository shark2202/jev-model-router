/** Host entry for the Jev model router bundle. */
import Schema from '@deepseek-ai/schemastery'
import { createJevModelRouter, DEFAULT_INSTRUCTIONS } from './lib/router.js'

export const name = 'jev-model-router'

const routeSchema = Schema.object({
  id: Schema.string().required(),
  provider: Schema.string().required(),
  model: Schema.string().required(),
  reasoningEffort: Schema.string(),
  criteria: Schema.string().required(),
})

export const Config = Schema.object({
  enabled: Schema.boolean().default(true),
  apiKeyEnv: Schema.string().role('credential-ref').default('TYPESAFE_API_KEY').volatile(),
  baseURL: Schema.string().default('https://api.typesafe.ai').volatile(),
  jevModel: Schema.string().default('jev-latest').volatile(),
  instructions: Schema.string().default(DEFAULT_INSTRUCTIONS).volatile(),
  minProbability: Schema.number().min(0).max(1).default(0.55).volatile(),
  timeoutMs: Schema.number().min(100).max(30_000).default(1500).volatile(),
  maxStateChars: Schema.number().min(200).max(200_000).default(4000).volatile(),
  routes: Schema.array(routeSchema).default([]).volatile(),
})

export function apply(ctx, config) {
  if (!config || config.enabled === false) return
  // The settings service exposes volatile fields to the Plugins page form.
  // Declare a custom page policy when the optional settings service exists.
  ctx.inject(['settings'], (scope) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })
  ctx.effect(() => createJevModelRouter(ctx, config))
}
