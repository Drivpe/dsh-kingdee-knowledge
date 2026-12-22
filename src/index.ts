import { readFileSync } from 'node:fs'
import { TOOLS } from './tools.js'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { BUNDLED_SKILL_RANK } from '@deepseek-ai/dsh-skill'
import z from '@deepseek-ai/schemastery'
import { clearCache, read, search, type Kind } from './core.js'

export { clearCache, read, search }

export const name = 'kingdee-knowledge'
export const inject = ['tools', 'skills']

export const Config = z.object({
  defaultProductId: z.number().default(93).volatile(),
  cacheTtlS: z.number().default(120).volatile(),
  readMaxChars: z.number().default(16000).volatile(),
})

const SKILL_MD = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8')
  .replace(/^---[\s\S]*?\n---\s*/, '')

const readCfg = <T>(v: any, fallback: T): T => (typeof v?.get === 'function' ? v.get() : v) ?? fallback

export function apply(ctx: any, config: any = {}): void {
  const ttl = () => readCfg(config.cacheTtlS, 120)
  for (const { name, description, inputSchema } of TOOLS) {
    const required: readonly string[] = inputSchema.required
    const parameters = Object.fromEntries(Object.entries(inputSchema.properties).map(([key, spec]) =>
      [key, required.includes(key) ? { ...spec, required: true } : spec]))
    ctx.tools.register(defineTool({
      name, description, parameters,
      output: { schema: { type: 'json' }, render: (_args: any, value: any) => [{ type: 'text', text: JSON.stringify(value) }] },
      execute: name === 'kingdee_search'
        ? (a: { keywords: string[]; product?: number; limit?: number; offset?: number }) => search(a.keywords, {
            product: a.product ?? readCfg(config.defaultProductId, 93), cacheTtlS: ttl(), limit: a.limit, offset: a.offset,
          })
        : (a: { id: string; kind: Kind; offset?: number; maxChars?: number; answerLimit?: number }) => {
            const cap = readCfg(config.readMaxChars, 16000)
            if (a.maxChars !== undefined && (!Number.isSafeInteger(a.maxChars) || a.maxChars < 1)) throw new RangeError('maxChars must be positive')
            const maxChars = cap > 0 ? Math.min(cap, a.maxChars ?? cap) : a.maxChars ?? cap
            return read(a.id, a.kind, { cacheTtlS: ttl(), maxChars, offset: a.offset, answerLimit: a.answerLimit })
          },
    }))
  }

  const candidate = {
    name: 'kingdee-knowledge',
    description: '用户询问金蝶产品的配置、操作、报错、字段或接口时，检索金蝶云社区并引用原文。优先按设置检索，搜不到时可自行换线，不询问产品线或版本。',
    invocation: { modelInvocable: true, userInvocable: true },
    provider: 'kingdee-knowledge',
    source: 'bundled',
    rank: BUNDLED_SKILL_RANK,
    locator: new URL(import.meta.url),
  }
  ctx.skills.registerProvider(() => ({
    name: 'kingdee-knowledge',
    list: () => Promise.resolve([candidate]),
    get: () => Promise.resolve({ ...candidate, content: SKILL_MD }),
  }))
}
