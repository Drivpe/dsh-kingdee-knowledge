import test from 'node:test'
import assert from 'node:assert/strict'
import { clearCache, search } from '../lib/core.js'

const article = { 'entity-type': 'Article', id: '1', title: '凭证审核' }
const ok = body => ({ ok: true, status: 200, json: async () => body })
test.beforeEach(clearCache)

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
