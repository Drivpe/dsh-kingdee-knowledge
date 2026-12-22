import test from 'node:test'
import assert from 'node:assert/strict'
import { clearCache, read } from '../lib/core.js'

const mock = respond => async url => ({ ok: true, status: 200, json: async () => respond(url) })
test.beforeEach(clearCache)

for (const kind of ['knowledge', 'question']) {
  test(`${kind}: the serialized result fits, and continuation restores the text`, async () => {
    const text = '正文😀"\n'.repeat(4000).trim()
    const best = { id: '22', isAdopt: true, description: text }
    const fetch = mock(url => {
      if (kind === 'knowledge') return { title: '单据', content: text }
      if (url.endsWith('/answers/22')) return best
      if (url.includes('/answers?')) return { content: [best] }
      return { title: '单据', description: '问', answers: 1, bestAnswer: [best] }
    })
    let offset = 0, result = ''
    do {
      const page = await read('100', kind, { fetch, offset })
      assert.ok(JSON.stringify(page).length <= 16000, 'serialized JSON exceeds 16000')
      result += kind === 'knowledge' ? page.contentText : page.answers[0].contentText
      if (page.nextOffset === undefined) break
      assert.ok(page.nextOffset > offset)
      offset = page.nextOffset
    } while (offset <= text.length + 1)
    assert.equal(result.length, text.length)
    assert.equal(result, text)
  })
}

test('accepted answer is returned once, with its own link and the linked article', async () => {
  const best = { id: '22', description: '<a href="/article/797024898144545792">配置</a>' }
  const fetch = mock(url => {
    if (url.includes('/answers?')) return { content: [{ id: '11', summary: '普通回答' }, { id: '22', summary: '较长但没有链接的摘要' }] }
    if (url.endsWith('/answers/22')) return best
    if (url.endsWith('/answers/11')) return { id: '11', description: '普通回答' }
    return { title: '配置', answers: 2, bestAnswer: [best], productId: 93, moduleName: '采购管理' }
  })
  const doc = await read('100', 'question', { fetch })
  assert.equal(doc.bestAnswerId, '22')
  assert.equal(doc.bestAnswer, undefined)
  assert.deepEqual(doc.answers.map(a => a.id), ['22', '11'])
  assert.equal(doc.answers[0].adopted, true)
  assert.equal(doc.answers[0].references[0].id, '797024898144545792')
  assert.equal(doc.answers[1].url, 'https://vip.kingdee.com/questions/100/answers/11')
  assert.deepEqual(doc.productIds, [93])
  assert.equal(doc.module, '采购管理')
})

test('screenshots keep their position in the article and use an absolute URL', async () => {
  const fetch = mock(() => ({ content: '<p>步骤<img src="/download/a.png">效果</p>' }))
  const doc = await read('11', 'article', { fetch })
  assert.match(doc.contentText, /步骤\s*\[图1\]\s*效果/)
  assert.equal(doc.images[0].url, 'https://vip.kingdee.com/download/a.png')
})

test('answerLimit includes an accepted answer missing from page one and isolates cached selections', async () => {
  const fetch = mock(url => {
    if (url.includes('/answers?')) return { content: [{ id: '11' }, { id: '12' }] }
    if (url.includes('/api/answers/')) return { description: '答' }
    return { answers: 3, bestAnswer: [{ id: '22', description: '答' }] }
  })
  const one = await read('3', 'question', { fetch, answerLimit: 1 })
  assert.deepEqual(one.answers.map(a => a.id), ['22'])
  assert.equal(one.truncated, 'answer_limit')
  const all = await read('3', 'question', { fetch })
  assert.deepEqual(all.answers.map(a => a.id), ['22', '11', '12'])
  assert.equal(all.truncated, undefined)
  for (const options of [{ answerLimit: 6 }, { maxChars: -1 }, { offset: 1.5 }]) {
    await assert.rejects(read('3', 'question', { fetch, ...options }), RangeError)
  }
})
