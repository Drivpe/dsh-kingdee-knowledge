import test from 'node:test'
import assert from 'node:assert/strict'
import { pageRead } from '../lib/page.js'

const article = { id: 'K1', type: 'knowledge', title: '标题', url: 'https://vip.kingdee.com/knowledge/K1', contentText: '正文' }
const answer = { id: 'A1', url: null, creator: '甲', adopted: true, contentText: '解答', discussion: [] }
const size = value => JSON.stringify(value).length
const bodies = doc => [doc, ...(doc.answers ?? []).flatMap(a => [a, ...a.discussion])]
const text = doc => bodies(doc).map(b => b.contentText).join('')

function collect(doc, limit) {
  const original = structuredClone(doc), source = text(doc), pages = []
  let offset = 0
  while (true) {
    const page = pageRead(doc, offset, limit)
    pages.push(page)
    assert.ok(size(page) <= limit)
    assert.equal(text(page), source.slice(offset, page.nextOffset))
    assert.ok(bodies(page).every(b => b.contentText.isWellFormed()))
    if (!page.charTruncated) {
      assert.equal(page.nextOffset, undefined)
      break
    }
    assert.equal(page.charTruncated, true)
    assert.ok(page.nextOffset > offset && page.nextOffset < source.length)
    offset = page.nextOffset
  }
  assert.deepEqual(doc, original)
  assert.equal(pages.map(text).join(''), source)
  return pages
}

test('exact fit and unlimited reads return the original, continuation still honors offset', () => {
  const doc = { ...article, type: 'question', answers: [answer] }
  assert.equal(pageRead(doc, 0, size(doc)), doc)
  assert.equal(pageRead(doc, 0, 0), doc)
  assert.equal(text(pageRead(doc, 1, 0)), '文解答')
  assert.equal(text(pageRead(doc, 2, 0)), '解答')
  assert.equal(text(pageRead(doc, 4, 0)), '')
})

test('JSON escaping and multi-code-point emoji count against the complete page budget', () => {
  const doc = { ...article, type: 'article', contentText: '文\n"\\\t\u0000😀👩🏾‍💻'.repeat(120) }
  const pages = collect(doc, 190)
  assert.ok(pages.length > 5)
  const boundaries = new Set([...new Intl.Segmenter('zh').segment(doc.contentText)].map(s => s.index))
  for (const page of pages.slice(0, -1)) assert.ok(boundaries.has(page.nextOffset))
})

test('one stream preserves long answers, same-author discussion identity and upstream status', () => {
  const doc = { ...article, type: 'question', bestAnswerId: 'A1', answersTotal: 20, truncated: 'upstream_error',
    answersError: 'failed', contentText: '问题'.repeat(350), answers: [
      { ...answer, contentText: '答😀'.repeat(450), discussion: [
        { creator: '乙', contentText: '追问'.repeat(420) }, { creator: '乙', contentText: '补充'.repeat(400) },
      ] },
      { ...answer, id: 'A2', adopted: false, contentText: '', discussion: [{ creator: null, contentText: '后续'.repeat(250) }] },
    ] }
  const pages = collect(doc, 490)
  assert.ok(pages.every(p => p.truncated === doc.truncated && p.bestAnswerId === 'A1' && p.answersError === 'failed'))
  for (const original of doc.answers) {
    const chunks = pages.flatMap(p => p.answers).filter(a => a.id === original.id)
    assert.equal(chunks.map(a => a.contentText).join(''), original.contentText)
    original.discussion.forEach((item, index) => {
      const parts = chunks.flatMap(a => a.discussion).filter(d => d.discussionIndex === index)
      assert.equal(parts.map(p => p.contentText).join(''), item.contentText)
    })
  }
})

test('each level keeps only local media for whole markers, with original indexes and targets', () => {
  const media = { contentText: '前'.repeat(260) + '[图1]' + '中'.repeat(275) + '[链接12]' + '后'.repeat(270),
    images: [{ index: 1, url: 'https://img/1' }],
    references: [{ index: 12, url: article.url, title: '原文', kind: 'knowledge', id: article.id }] }
  const doc = { ...article, type: 'question', ...media, answers: [
    { ...answer, ...media, discussion: [{ creator: null, ...media }] },
  ] }
  const parts = collect(doc, 430).flatMap(bodies)
  assert.equal(parts.filter(b => b.contentText.includes('[图1]')).length, 3)
  assert.equal(parts.filter(b => b.contentText.includes('[链接12]')).length, 3)
  for (const b of parts) {
    assert.deepEqual(b.images, b.contentText.includes('[图1]') ? media.images : undefined)
    assert.deepEqual(b.references, b.contentText.includes('[链接12]') ? media.references : undefined)
  }
})

test('empty discussions on a page boundary travel once with the next character', () => {
  const doc = { id: 'q', type: 'question', url: null, title: null, contentText: '', answers: [
    { ...answer, id: 'a', creator: null, contentText: 'X'.repeat(200), discussion: [
      { creator: '1', contentText: '' }, { creator: '2', contentText: '😀'.repeat(500) },
    ] },
  ] }
  const pages = collect(doc, 456)
  assert.equal(pages[0].nextOffset, 200)
  const entries = pages.flatMap(p => p.answers[0].discussion)
  assert.equal(entries.filter(d => d.discussionIndex === 0).length, 1)
})

test('invalid offsets or impossible budgets fail explicitly rather than stalling', () => {
  const doc = { ...article, contentText: '😀[图1]', images: [{ index: 1, url: 'x'.repeat(800) }] }
  for (const offset of [-1, 0.5, 1, 3, 7]) assert.throws(() => pageRead(doc, offset, 0), /offset/)
  for (const limit of [-1, 0.5, 1, NaN]) assert.throws(() => pageRead(doc, 0, limit), /maxChars/)
  assert.throws(() => pageRead({ ...article, title: '标'.repeat(500), contentText: '' }, 0, 200), /maxChars/)
  assert.equal(pageRead(doc, 0, 200).nextOffset, 2)
  assert.throws(() => pageRead(doc, 2, 200), /maxChars/)
  assert.deepEqual(pageRead(doc, 2, 0).images, doc.images)
})
