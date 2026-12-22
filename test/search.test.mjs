import test from 'node:test'
import assert from 'node:assert/strict'
import { clearCache, search } from '../lib/core.js'

const article = { 'entity-type': 'Article', id: '1', title: '凭证审核' }
const ok = body => ({ ok: true, status: 200, json: async () => body })
test.beforeEach(clearCache)

const answer = (id, summary, isAdopt = false) => ({ 'entity-type': 'Answer', questionId: 'Q', id, summary, isAdopt })

test('adopted snippet, answerId and link come from the same answer across routes', async () => {
  const fetch = async url => ok({ content: url.includes('text=a')
    ? [answer('A1', '普通回答')]
    : [answer('A2', '<em>采纳回答</em>', true)] })
  const { results: [hit] } = await search(['a', 'b'], { fetch })
  assert.equal(hit.snippet, '采纳回答')
  assert.equal(hit.answerId, 'A2')
  assert.equal(hit.url, 'https://vip.kingdee.com/questions/Q/answers/A2')
  assert.equal(hit.adopted, true)
})

test('a missing adopted snippet or link is not filled from another answer', async () => {
  const adopted = answer(undefined, null, true), ordinary = answer('A1', '普通回答')
  for (const content of [[ordinary, adopted], [adopted, ordinary]]) {
    const { results: [hit] } = await search('a', { fetch: async () => ok({ content }), cacheTtlS: 0 })
    assert.equal(hit.adopted, true)
    assert.equal(hit.answerId, null)
    assert.equal(hit.url, null)
    assert.equal(hit.snippet, null)
  }
})

test('RRF counts a post once per route, preserves ties and tracks normalized keyword indexes', async () => {
  const shared = { ...article, id: 'Q' }
  const fetch = async url => {
    const text = new URL(url).searchParams.get('text')
    if (text === 'bad') return ok({ errorCode: 503 })
    return ok({ content: text === 'a'
      ? [answer('A1', '普通回答'), answer('A2', '采纳回答', true), shared]
      : [article, shared] })
  }
  const { results, errors } = await search(['a', ' a ', 'bad', 'b'], { fetch })
  assert.deepEqual(results.map(r => [r.type, r.id, r.matched]), [
    ['article', 'Q', [0, 2]], ['question', 'Q', [0]], ['article', '1', [2]],
  ])
  assert.equal(results[1].answerId, 'A2')
  assert.equal(errors[0].keyword, 'bad')
})

test('pagination slices the ranked, deduplicated pool without refetching', async () => {
  let calls = 0
  const fetch = async url => {
    calls++
    const text = new URL(url).searchParams.get('text')
    return ok({ content: Array.from({ length: 6 }, (_, i) => ({ ...article, id: i ? text + i : 'shared' })) })
  }
  const page = opts => search(['a', 'b'], { fetch, ...opts })
  const first = await page(), last = await page({ offset: first.nextOffset }), past = await page({ offset: 20 })
  assert.deepEqual([first.total, first.returned, first.hasMore, first.nextOffset], [11, 10, true, 10])
  assert.deepEqual([last.total, last.returned, last.hasMore, last.nextOffset], [11, 1, false, null])
  assert.deepEqual(last.results.map(r => r.id), ['b5'])
  assert.deepEqual(past.results, [])
  assert.equal((await page({ limit: 1, offset: 2 })).nextOffset, 3)
  assert.equal((await page({ limit: 30 })).returned, 11)
  assert.equal(calls, 2)
})

test('invalid limits and offsets are rejected before fetching', async () => {
  const fetch = async () => assert.fail('should not fetch')
  for (const limit of [0, 1.5, 31, '1']) await assert.rejects(search('a', { fetch, limit }), /limit/)
  for (const offset of [-1, 0.5, '0']) await assert.rejects(search('a', { fetch, offset }), /offset/)
})

test('compact results expose actual product, module and date evidence, not the search filter', async () => {
  const content = [
    { ...article, summary: '字'.repeat(150), comments: 1, supports: 2, updatedAt: '2026-05-06T12:00:00Z',
      classifies: [{ type: 'module', name: '库存', id: 77 }, { type: 'product', id: 87, productLineId: 40, name: '苍穹' },
        ...['苍穹', 'A', 'B', 'C'].map(name => ({ name }))] },
    { ...answer('A', '答'), comments: 3, question: { answers: 0, description: '题', moduleName: '库存', productId: '87', productName: '苍穹' } },
    { 'entity-type': 'Knowledge', knowledgeId: 'K', updatedAt: 'bad', moduleName: '出纳' },
  ]
  const { results: [a, q, k] } = await search('a', { fetch: async () => ok({ content }) })
  assert.deepEqual(a.products, ['苍穹', 'A', 'B'])
  assert.deepEqual(a.productIds, [87])
  assert.equal(a.updatedAt, '2026-05-06')
  assert.equal(a.snippet.length, 120)
  assert.deepEqual([q.products, q.productIds, q.module, q.answersCount], [['苍穹'], [87], '库存', 0])
  assert.deepEqual([k.products, k.module], [[], '出纳'])
  assert.equal('productIds' in k || 'updatedAt' in k, false)
  for (const hit of [a, q, k]) {
    for (const key of ['questionBody', 'comments', 'supports', 'score']) assert.equal(key in hit, false)
  }
})

test('empty search is not sticky', async () => {
  let calls = 0
  const fetch = async () => ok({ content: calls++ ? [article] : [] })
  assert.deepEqual((await search('凭证审核', { fetch })).results, [])
  assert.equal((await search('凭证审核', { fetch })).results.length, 1)
})

test('retry failed keywords only; reuse hits across batches, never across products', async () => {
  const seen = []
  const fetch = async url => {
    const text = new URL(url).searchParams.get('text')
    seen.push(text)
    return ok(seen.length === 2 ? { errorCode: 503 } : { content: [{ ...article, id: text }] })
  }
  assert.equal((await search(['a', 'b'], { fetch })).errors.length, 1)
  assert.deepEqual((await search(['a', 'b'], { fetch })).results.map(r => r.id), ['a', 'b'])
  await search(['b', 'c'], { fetch })
  await search('a', { fetch, product: 0 })
  assert.deepEqual(seen, ['a', 'b', 'b', 'c', 'a'])
})

test('malformed or unreadable pages do not masquerade as zero matches', async () => {
  for (const body of [{}, { content: [], totalElements: 3 }, { content: [{ 'entity-type': 'LearningCourse' }] }]) {
    await assert.rejects(search('x', { fetch: async () => ok(body) }), /SearchResponse|NoReadableResults/)
  }
})

test('one extra page within the same product if first page is unreadable', async () => {
  const pages = []
  const fetch = async url => {
    const p = new URL(url).searchParams
    assert.equal(p.get('productIds[0]'), '87')
    pages.push(p.get('page'))
    return ok({ last: false, content: pages.length === 1 ? [{ 'entity-type': 'LearningCourse' }] : [article] })
  }
  assert.equal((await search('x', { fetch, product: 87 })).results.length, 1)
  assert.deepEqual(pages, ['1', '2'])
})

test('merging does not mutate cached routes', async () => {
  const fetch = async url => ok({ content: [{ 'entity-type': 'Answer', questionId: 'Q', id: 'A', isAdopt: url.includes('text=b') }] })
  assert.equal((await search(['a', 'b'], { fetch })).results[0].adopted, true)
  assert.equal((await search('a', { fetch })).results[0].adopted, false)
})
