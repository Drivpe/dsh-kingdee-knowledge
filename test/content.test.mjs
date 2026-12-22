import test from 'node:test'
import assert from 'node:assert/strict'
import { parseContent } from '../lib/content.js'

const base = 'https://vip.kingdee.com'

test('article screenshots retain their locations; numbering is local to each body', () => {
  const article = parseContent(`<h1>二、方法</h1><p>如下图</p>
    <p><img src="/download/01009fa64c8970a94b6f99cc2f2edc3299fd.png" alt="上传图片"></p>
    <p><IMG title="x > y" DATA-SRC='//cdn.example/image?a=1&amp;b=2' src="placeholder"></p>
    <p>效果：<img src=download/result.png></p>`)
  assert.deepEqual(article, {
    contentText: '# 二、方法\n如下图\n[图1]\n[图2]\n效果：[图3]',
    images: [
      { index: 1, url: `${base}/download/01009fa64c8970a94b6f99cc2f2edc3299fd.png` },
      { index: 2, url: 'https://cdn.example/image?a=1&b=2' },
      { index: 3, url: `${base}/download/result.png` },
    ],
  })
  assert.deepEqual(parseContent('<a href="/knowledge/123"><img src="/example" alt="示例"></a>'), {
    contentText: '[图1][链接1]',
    images: [{ index: 1, url: `${base}/example` }],
    references: [{ index: 1, url: `${base}/knowledge/123`, title: '示例', kind: 'knowledge', id: '123' }],
  })
})

test('answer links keep visible labels, query parameters and exact string IDs', () => {
  const id = '797024898144545792', qid = '9007199254740993123'
  const result = parseContent(`<p><a target="_blank" rel="noopener noreferrer nofollow"
    href="${base}/article/${id}?productLineId=40&amp;lang=zh-CN"><b>变更单</b>同步</a></p>
    <p>参考<a href='/questions/${qid}/answers/880776039348277248#reply'>这个</a>要自己配置的</p>`)
  assert.deepEqual(result, {
    contentText: '变更单同步[链接1]\n参考这个[链接2]要自己配置的',
    references: [
      { index: 1, title: '变更单同步', url: `${base}/article/${id}?productLineId=40&lang=zh-CN`, kind: 'article', id },
      { index: 2, title: '这个', url: `${base}/questions/${qid}/answers/880776039348277248#reply`, kind: 'question', id: qid },
    ],
  })
})

test('only exact community hosts and routes get a read target', () => {
  const urls = ['https://vip.kingdee.com.example.org/article/1', 'https://vip.kingdee.com:8000/article/1',
    'https://example.org/?next=https://vip.kingdee.com/knowledge/12', `${base}/article/1x`, `${base}/knowledge/12/extra`,
    `${base}/questions/1/answers/no`, `${base}/other/questions/1`]
  const result = parseContent(urls.map(url => `<a href="${url}">详情</a>`).join(''))
  assert.deepEqual(result.references, urls.map((url, i) => ({ index: i + 1, title: '详情', url })))
})

test('unsafe or invalid URLs are omitted without losing labels; hidden HTML emits nothing', () => {
  const hidden = '<img src="/hidden"><a href="/article/2">隐藏</a>'
  const result = parseContent(`<script>${hidden}</script><!--${hidden}--><STYLE>${hidden}</STYLE>
    <a href="jav&#x61;script&colon;alert(1)">甲</a><img src="data:image/png;base64,a">
    <a href="file:///x">乙</a><img src="https://[invalid"><img title="src='/attribute'">
    <a href="https://vip.kingdee.com@evil.example/article/2">丙</a><a href="#here">丁</a>`)
  assert.deepEqual(result, { contentText: '甲\n乙\n丙丁' })
})

test('headings, lists and table cells retain structure and embedded markers', () => {
  const result = parseContent(`<h2>步骤</h2><ol><li><p>打开</p><ul><li>子项</li></ul></li><li>保存</li></ol>
    <table><thead><tr><th>参数</th><th>值</th></tr></thead><tbody>
    <tr><td><p>A|B</p></td><td><a href="/knowledge/42">说明</a><img src="/img"></td></tr></tbody></table>`)
  assert.equal(result.contentText, '## 步骤\n1. 打开\n  - 子项\n2. 保存\n| 参数 | 值 |\n| --- | --- |\n| A\\|B | 说明[链接1][图1] |')
})

test('pre and code preserve indentation, blank lines, entity literals and embedded backticks', () => {
  const result = parseContent('<p>示例 <code>x  +  y</code>：</p><pre><code><span>if (x &lt; 1) {</span>\r\n' +
    '\tprint(&quot;&lt;img src=/x&gt;&quot;);<br><br>&nbsp;&nbsp;return;\n}</code></pre>' +
    '<code>  a\n    ```</code>')
  assert.deepEqual(result, { contentText: '示例 `x  +  y`：\n```\nif (x < 1) {\n\tprint("<img src=/x>");\n\n  return;\n}\n```\n````\n  a\n    ```\n````' })
})

test('empty and text-only inputs omit resource arrays and decode entities once', () => {
  assert.deepEqual(parseContent(null), { contentText: '' })
  assert.deepEqual(parseContent('  1 < 2  &amp; 3 > 2\n&#x1f44d; &#39; &amp;lt; &#99999999;'),
    { contentText: "1 < 2 & 3 > 2\n👍 ' &lt; �" })
})
