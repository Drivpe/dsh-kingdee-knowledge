import type { Kind } from './core.js'
import type { Content } from './content.js'

interface Discussion extends Content {
  creator: string | null
  discussionIndex?: number
}

interface Answer extends Content {
  id: string
  url: string | null
  adopted: boolean
  creator: string | null
  discussion: Discussion[]
}

export interface ReadDoc extends Content {
  id: string
  type: Kind
  title: string | null
  url: string | null
  products?: string[]
  productIds?: number[]
  module?: string
  updatedAt?: string | null
  bestAnswerId?: string
  isSolved?: boolean | null
  answersTotal?: number
  truncated?: 'answer_limit' | 'upstream_error'
  answersError?: string
  answers?: Answer[]
}

type Page = ReadDoc & { charTruncated?: true; nextOffset?: number }
interface Span<T extends Content = Content> { start: number; end: number; body: T; segments?: Intl.Segments }
const graphemes = new Intl.Segmenter('zh')

function alignToGraphemeOrMarker(spans: Span[], at: number): number {
  const span = spans.find(s => s.start < at && at < s.end)
  if (!span) return at
  const { body: { contentText: text }, start } = span
  span.segments ??= graphemes.segment(text)
  const index = span.segments.containing(at - start)!.index
  const open = text.lastIndexOf('[', index - 1)
  if (open >= 0) {
    const marker = /^\[(?:图|链接)\d+\]/.exec(text.slice(open))
    if (marker && open + marker[0].length > index) return start + open
  }
  return start + index
}

function fragment<T extends Content>(body: T, contentText: string): T {
  const out = { ...body, contentText }
  if (!body.images && !body.references) return out
  const markers = new Set(contentText.match(/\[(?:图|链接)\d+\]/g))
  if (body.images) {
    out.images = body.images.filter(it => markers.has(`[图${it.index}]`))
    if (!out.images.length) delete out.images
  }
  if (body.references) {
    out.references = body.references.filter(it => markers.has(`[链接${it.index}]`))
    if (!out.references.length) delete out.references
  }
  return out
}

function layout(doc: ReadDoc) {
  const spans: Span[] = []
  let total = 0
  function locate<T extends Content>(body: T): Span<T> {
    const start = total
    total += body.contentText.length
    const span = { start, end: total, body }
    spans.push(span)
    return span
  }
  const root = locate(doc)
  const answers = doc.answers?.map(a => ({ answer: locate(a), discussion: a.discussion.map(locate) }))
  return { spans, total, root, answers }
}

function windowOf({ root, answers, total }: ReturnType<typeof layout>, offset: number, end: number): Page {
  function take<T extends Content>({ start, end: stop, body }: Span<T>): T | undefined {
    if (start === stop) return start >= offset && (start < end || end === total) ? { ...body } : undefined
    if (stop <= offset || start >= end) return
    return fragment(body, body.contentText.slice(Math.max(0, offset - start), end - start))
  }
  const page: Page = take(root) ?? fragment(root.body, '')
  if (answers) page.answers = answers.flatMap(({ answer, discussion }) => {
    const part = take(answer)
    const replies = discussion.flatMap((item, discussionIndex) => {
      const piece = take(item)
      return piece ? [{ ...piece, discussionIndex }] : []
    })
    if (!part && !replies.length) return []
    return [{ ...(part ?? fragment(answer.body, '')), discussion: replies }]
  })
  return end === total ? page : { ...page, charTruncated: true, nextOffset: end }
}

export function pageRead(doc: ReadDoc, offset: number, maxChars: number): Page {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new RangeError('offset must be a non-negative integer')
  if (!Number.isSafeInteger(maxChars) || maxChars < 0) throw new RangeError('maxChars must be a non-negative integer')
  const fits = (page: Page) => !maxChars || JSON.stringify(page).length <= maxChars
  if (!offset && fits(doc)) return doc

  const index = layout(doc)
  const { spans, total } = index
  if (offset > total) throw new RangeError('offset exceeds content length')
  if (alignToGraphemeOrMarker(spans, offset) !== offset) throw new RangeError('offset splits a grapheme or media marker')

  if (offset && (!maxChars || total - offset <= maxChars)) {
    const lastPage = windowOf(index, offset, total)
    if (fits(lastPage)) return lastPage
  }
  let low = offset + 1, high = Math.min(total - 1, offset + maxChars)
  let best: Page | undefined
  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    const end = alignToGraphemeOrMarker(spans, mid)
    if (end === offset) { low = mid + 1; continue }
    const page = windowOf(index, offset, end)
    if (fits(page)) {
      best = page
      low = mid + 1
    } else high = end - 1
  }
  if (!best) throw new RangeError('maxChars too small for metadata and one complete text unit')
  return best
}
