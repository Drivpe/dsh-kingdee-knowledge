import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { clearCache, composeUrl, html2text, read, search } from '../lib/core.js'

const okJson = (body) => Promise.resolve({ ok: true, status: 200, json: async () => body })

test('search preserves route order, merges question answers, and picks adopted long URL', async () => {
  clearCache()
  const urls = []
  const fakeFetch = async (url) => {
    urls.push(url)
    if (url.includes('text=kw1')) {
      return okJson({
        content: [
          { 'entity-type': 'Answer', id: 'A1', questionId: 'Q1', isAdopt: 'false',
            highlight: { 'question.title': '<em>BOM</em> 报错' }, question: { id: 'Q1', answers: 2, description: '<p>正文</p>' } },
          { 'entity-type': 'Knowledge', knowledgeId: 'K1', title: '知识文档', summary: '<b>摘要</b>', classifies: [{ name: '星空旗舰版' }] },
        ],
      })
    }
    return okJson({
      content: [
        { 'entity-type': 'Answer', id: 'A2', questionId: 'Q1', isAdopt: 'true',
          highlight: { 'question.title': 'BOM 报错' }, question: { id: 'Q1', answers: 3 } },
      ],
    })
  }
  const res = await search(['kw1', 'kw2'], { fetch: fakeFetch, cacheTtlS: 0 })
  assert.equal(res.product, 93)
  assert.ok(urls[0].includes('productIds%5B0%5D=93'))
  assert.deepEqual(res.results.map(r => `${r.type}:${r.id}`), ['question:Q1', 'knowledge:K1'])
  assert.equal(res.results[0].adopted, true)
  assert.equal(res.results[0].answersCount, 3)
  assert.equal(res.results[0].url, 'https://vip.kingdee.com/questions/Q1/answers/A2')
  assert.equal(res.results[1].url, 'https://vip.kingdee.com/knowledge/K1')
})

test('search product=0 omits productIds[0]', async () => {
  clearCache()
  let seenUrl = ''
  await search(['test'], {
    product: 0, cacheTtlS: 0,
    fetch: async (url) => { seenUrl = url; return okJson({ content: [] }) },
  })
  assert.equal(seenUrl.includes('productIds'), false)
})

test('search rejects >100 char keyword, >7 keywords, and fake-200 errorCode (including 0)', async () => {
  clearCache()
  await assert.rejects(() => search(['a'.repeat(101)], { fetch: async () => okJson({}) }), /QueryTooLong/)
  await assert.rejects(
    () => search(['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8'], { fetch: async () => okJson({ content: [] }) }),
    /TooManyKeywords/,
  )
  // Duplicate keywords collapsing to <= 7 should still pass
  const deduped = await search(['k1', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7'], {
    cacheTtlS: 0, fetch: async () => okJson({ content: [] }),
  })
  assert.equal(deduped.keywords.length, 7)
  await assert.rejects(
    () => search(['ok'], { cacheTtlS: 0, fetch: async () => okJson({ errorCode: 409, message: 'too long' }) }),
    /UpstreamError 409/,
  )
  await assert.rejects(
    () => search(['zero'], { cacheTtlS: 0, fetch: async () => okJson({ errorCode: 0, message: 'falsy code' }) }),
    /UpstreamError 0/,
  )
})

test('search partial failure preserves succeeded routes and reports errors', async () => {
  clearCache()
  const res = await search(['good', 'bad'], {
    cacheTtlS: 0,
    fetch: async (url) => url.includes('bad')
      ? okJson({ errorCode: 500, message: 'boom' })
      : okJson({ content: [{ 'entity-type': 'Article', id: 'AR1', title: '文章标题' }] }),
  })
  assert.equal(res.results.length, 1)
  assert.equal(res.results[0].url, 'https://vip.kingdee.com/article/AR1')
  assert.equal(res.errors?.length, 1)
  assert.equal(res.errors[0].keyword, 'bad')
})

test('read question sorts adopted first, expands details, and clips by maxChars', async () => {
  clearCache()
  const fakeFetch = async (url) => {
    if (url.endsWith('/api/questions/Q9')) {
      return okJson({ title: '问答标题', description: '<p>问题描述</p>', isSolved: true, answers: 2 })
    }
    if (url.includes('/api/questions/Q9/answers')) {
      return okJson({
        content: [
          { id: 'A1', isAdopt: 'false', summary: '普通回答' },
          { id: 'A2', isAdopt: 'true', summary: '短' },
        ],
      })
    }
    if (url.endsWith('/api/answers/A2')) {
      return okJson({ id: 'A2', isAdopt: 'true', content: '<p>采纳回答完整正文内容</p>' })
    }
    return okJson({ errorCode: 500, message: 'detail fail' })
  }
  const res = await read('Q9', 'question', { fetch: fakeFetch, cacheTtlS: 0 })
  assert.equal(res.url, 'https://vip.kingdee.com/questions/Q9/answers/A2')
  assert.equal(res.answers[0].id, 'A2')
  assert.equal(res.answers[0].contentText, '采纳回答完整正文内容')
  assert.equal(res.truncated, 'upstream_error')
  assert.match(res.answersError, /UpstreamError 500/)

  await assert.rejects(read('Q9', 'question', { fetch: fakeFetch, cacheTtlS: 0, maxChars: 120 }), RangeError)
})

test('read question preserves the accepted answer when the answers page fails', async () => {
  clearCache()
  const fakeFetch = async (url) => {
    if (url.endsWith('/api/questions/Q10')) {
      return okJson({
        title: '回答页失败测试',
        description: '<p>问题正文</p>',
        isSolved: true,
        answers: 4,
        bestAnswer: [{ id: 'B1', isAdopt: 'true', content: '<p>最佳回答</p>' }],
      })
    }
    return okJson({ errorCode: 503, message: 'answers unavailable' })
  }
  const res = await read('Q10', 'question', { fetch: fakeFetch, cacheTtlS: 0 })
  assert.equal(res.title, '回答页失败测试')
  assert.equal(res.contentText, '问题正文')
  assert.equal(res.bestAnswerId, 'B1')
  assert.equal(res.url, 'https://vip.kingdee.com/questions/Q10/answers/B1')
  assert.deepEqual(res.answers.map(a => a.contentText), ['最佳回答'])
  assert.equal(res.truncated, 'upstream_error')
  assert.match(res.answersError, /UpstreamError 503/)
})

test('read supports knowledge and article kinds with charTruncated', async () => {
  clearCache()
  const fakeFetch = async (url) => {
    if (url.endsWith('/knowledgeapi/knowledge/K1')) {
      return okJson({
        title: '知识标题',
        content: `<p>${'正文内容'.repeat(50)}</p>`,
        products: [{ name: '星空旗舰版' }],
        updatedAt: '2026-01-01',
      })
    }
    if (url.endsWith('/api/articles/AR1')) {
      return okJson({
        title: '文章标题',
        content: '<p>社区文章正文</p>',
        classifies: [{ name: '苍穹' }],
        updatedAt: '2026-01-02',
      })
    }
    throw new Error(`unexpected url: ${url}`)
  }
  const k = await read('K1', 'knowledge', { fetch: fakeFetch, cacheTtlS: 0, maxChars: 280 })
  assert.equal(k.type, 'knowledge')
  assert.equal(k.url, 'https://vip.kingdee.com/knowledge/K1')
  assert.deepEqual(k.products, ['星空旗舰版'])
  assert.equal(k.charTruncated, true)
  assert.ok(k.contentText.length > 0)
  assert.ok(JSON.stringify(k).length <= 280)

  const a = await read('AR1', 'article', { fetch: fakeFetch, cacheTtlS: 0 })
  assert.equal(a.type, 'article')
  assert.equal(a.url, 'https://vip.kingdee.com/article/AR1')
  assert.equal(a.contentText, '社区文章正文')
  assert.deepEqual(a.products, ['苍穹'])
  assert.equal(a.charTruncated, undefined)
})

test('in-memory cache deduplicates concurrent calls, caches hits, and skips failures', async () => {
  clearCache()
  let calls = 0
  const slowOk = async () => {
    calls++
    await new Promise(r => setTimeout(r, 15))
    return okJson({ content: [{ 'entity-type': 'Knowledge', knowledgeId: 'K7', title: 'T' }] })
  }
  const [a, b] = await Promise.all([
    search(['same'], { fetch: slowOk, cacheTtlS: 120 }),
    search(['same'], { fetch: slowOk, cacheTtlS: 120 }),
  ])
  const c = await search(['same'], { fetch: slowOk, cacheTtlS: 120 })
  assert.equal(calls, 1)
  assert.deepEqual(a, b)
  assert.deepEqual(b, c)

  let failCalls = 0
  const flaky = async () => {
    failCalls++
    if (failCalls === 1) return okJson({ errorCode: 500, message: 'temp' })
    return okJson({ content: [] })
  }
  await assert.rejects(() => search(['retry'], { fetch: flaky, cacheTtlS: 120 }), /UpstreamError/)
  await search(['retry'], { fetch: flaky, cacheTtlS: 120 })
  assert.equal(failCalls, 2)
})

test('composeUrl never falls back to broken short question url and html2text strips tags', () => {
  assert.equal(composeUrl('question', 'Q1', []), null)
  assert.equal(html2text('<script>x</script><p>Hello &amp; <b>World</b></p>'), 'Hello & World')
})

test('client.js registers plugins.bundle.config slot for dsh-kingdee-knowledge', () => {
  const src = readFileSync(new URL('../src/client.js', import.meta.url), 'utf8')
  let loaded = null
  const sandbox = { window: { __ModuleLoader__: { load(def) { loaded = def } } } }
  vm.runInNewContext(src, sandbox)
  assert.equal(loaded.id, 'dsh-kingdee-knowledge')

  const fakeRequire = (id) => {
    if (id === 'react') return { useCallback: (fn) => fn }
    if (id === 'react/jsx-runtime') return { jsx: (t, p) => ({ t, p }), jsxs: (t, p) => ({ t, p }) }
    if (id === '@deepseek-ai/dsh-client-ui-primitives/client') {
      return {
        SettingsFormModel: class {
          bind(fn) { return fn }
          shell() { return { writable: true } }
          field(k) { return { key: k } }
          actions() { return { save() {}, discard() {}, edit() {}, resetField() {} } }
          dispose() {}
        },
        settingsNumberField: (k) => k,
        SettingsForm: 'SettingsForm',
        SettingsValueField: 'SettingsValueField',
      }
    }
    throw new Error(`unexpected require: ${id}`)
  }
  const mod = loaded.factory(fakeRequire)
  let registered = null
  const ctx = {
    effect(fn) { fn() },
    locale: { register() { return () => {} } },
    configForms: {
      get() { return {} },
      whileServed(_ns, fn) { fn(); return () => {} },
    },
    slots: {
      inject(_name, fn) { fn(); return () => {} },
      register(opts) { registered = opts; return () => {} },
    },
  }
  mod.apply(ctx)
  assert.equal(registered?.name, 'plugins.bundle.config')
  assert.equal(registered?.key, 'dsh-kingdee-knowledge')
})

test('host index.js exports Config and registers kingdee_search, kingdee_read, and skill', async t => {
  const host = await import('../lib/index.js')
  assert.equal(host.name, 'kingdee-knowledge')
  assert.deepEqual(host.inject, ['tools', 'skills'])
  assert.ok(host.Config)

  const tools = []
  let providerFactory = null
  const ctx = {
    tools: { register(t) { tools.push(t) } },
    skills: { registerProvider(fn) { providerFactory = fn } },
  }
  let defaultProductId = 87
  host.apply(ctx, {
    defaultProductId: { get: () => defaultProductId },
    cacheTtlS: { get: () => 0 },
    readMaxChars: { get: () => 16000 },
  })
  assert.deepEqual(tools.map(t => t.name), ['kingdee_search', 'kingdee_read'])
  const { TOOLS } = await import('../lib/tools.js')
  assert.deepEqual(tools.map(t => t.parameters), TOOLS.map(t => t.inputSchema))
  const provider = providerFactory()
  const list = await provider.list()
  assert.equal(list[0].name, 'kingdee-knowledge')
  assert.deepEqual(list[0].invocation, { modelInvocable: true, userInvocable: true })
  const def = await provider.get(list[0])
  assert.ok(def.content.includes('93'))
  assert.ok(def.content.startsWith('# 金蝶云社区检索规范'))

  t.mock.method(globalThis, 'fetch', () => okJson({ content: [] }))
  const [searchTool] = tools
  const query = { keywords: ['员工和对应的岗位'] }
  assert.deepEqual(searchTool.parameters.required, ['keywords'])
  assert.equal((await searchTool.execute(query)).product, 87)
  assert.equal((await searchTool.execute({ ...query, product: 1 })).product, 1)
  assert.equal((await searchTool.execute({ ...query, product: 0 })).product, 0)
  assert.equal((await searchTool.execute(query)).product, 87)
  defaultProductId = 1
  assert.equal((await searchTool.execute(query)).product, 1)
  const product = searchTool.parameters.properties.product.description
  assert.match(product, /省略/)
  for (const text of [product, list[0].description, def.content]) {
    assert.match(text, /设置/)
    assert.match(text, /不询问产品线或版本/)
    assert.match(text, /搜不到.*时可自行换线/)
  }
  assert.match(def.content, /product: 0.*无需用户确认/)
})

test('registered tools honor search offsets, read budgets and the configured cap', async t => {
  const { apply } = await import('../lib/index.js')
  const tools = []
  apply({ tools: { register: tool => tools.push(tool) }, skills: { registerProvider() {} } }, { readMaxChars: 800, cacheTtlS: 0 })
  const [find, open] = tools
  t.mock.method(globalThis, 'fetch', url => okJson(url.includes('/api/search?')
    ? { content: ['1', '2', '3'].map(id => ({ 'entity-type': 'Article', id })) }
    : { content: '正文'.repeat(1000) }))
  const page = await find.execute({ keywords: ['测试'], limit: 1, offset: 1 })
  assert.deepEqual(page.results.map(r => r.id), ['2'])
  assert.equal(page.nextOffset, 2)
  const doc = { id: '2', kind: 'article' }
  const first = await open.execute({ ...doc, maxChars: 400 })
  const second = await open.execute({ ...doc, maxChars: 5000, offset: first.nextOffset })
  assert.ok(JSON.stringify(first).length <= 400)
  assert.ok(JSON.stringify(second).length <= 800)
  assert.equal(second.nextOffset, first.nextOffset + second.contentText.length)
  await assert.rejects(async () => open.execute({ ...doc, maxChars: 0 }), /maxChars/)
})

test('package exposes the host and web client without a CLI', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.exports['.'], './lib/index.js')
  assert.equal(pkg.exports['./client'], './src/client.js')
  assert.equal(pkg.bin, undefined)
  assert.equal(pkg.exports['./mcp'], undefined)
})
