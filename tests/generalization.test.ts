import test from 'node:test'
import assert from 'node:assert/strict'
import { rank } from '../src/rules.js'
import { tasks } from '../src/domains.js'
import { Library, canonical } from '../src/store.js'
import { discover } from '../src/discover.js'
import { skipRecall } from '../src/rules.js'

test('a topic about habits and preferences is not a history opt-out', () => {
  for (const prompt of [
    '请分析数据，分别统计两组的用户偏好。',
    '做数据分析，识别不同年龄的消费习惯。',
    '请分析数据，不要遗漏用户偏好。',
  ])
    assert.equal(skipRecall(prompt), false, prompt)
})

test('a speaker can suspend stored preferences without specifying a task type', () => {
  for (const input of [
    '这一轮不要采纳旧的经验',
    '这次以前的偏好不适用',
    'Use none of my saved preferences',
    'Leave all prior habits out this time',
    'Don’t draw on preferences from the past',
  ])
    assert.ok(skipRecall(input), input)
})
test('support requests across independent sentences', () => {
  assert.deepEqual(tasks('The quarter has six weekly reports. Estimate seasonality from those numbers.'), [
    '数据分析',
  ])
  assert.deepEqual(tasks('把这段报价逻辑移植成一个 Java 方法。'), ['编程'])
})
import { metrics } from '../eval/v5/metrics.js'

test('a turn-level opt-out also applies to shortened tool queries and example lookup', (t) => {
  const db = new Library('', true)
  t.after(() => db.close())
  const cwd = canonical('.')
  db.register(cwd, 'codex')
  const r = db.save({ kind: 'workflow', title: '写作', domains: ['写作'], rule: '重点放在最前面' }, cwd)
  const api = db.backend('codex')
  for (const prompt of [
    '写篇文章。请把偏好放一边。',
    '写篇文章。' + '素材'.repeat(2200) + '这次忽略以前的偏好。',
    'Ignore past preferences. Write an article.',
  ]) {
    const hook = db.hook('codex', { prompt, cwd, session_id: 'turn', hook_event_name: 'UserPromptSubmit' })
    const ticket = /ticket=(\w+)/.exec(hook.hookSpecificOutput?.additionalContext ?? '')![1]
    assert.deepEqual(api.search(ticket, '写一篇文章'), [])
    assert.throws(() => api.examples(ticket, r.id))
  }
  assert.equal(db.impact().all.delivered, 0)
})

test('a request for bold text overrides learned plain formatting, code syntax is not markdown', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const [r] = lib.collect(
    { domain: '写作', before: '**一次徒步活动**', after: '一次徒步活动' },
    'a',
    's',
    'manual',
  )
  lib.save(r, 'a', r.id, 'active', r.version)
  assert.equal(lib.search('a', '写一篇文章').length, 1)
  assert.equal(lib.search('a', '写一篇文章，标题请使用 Markdown 粗体。').length, 0)
  for (const before of ['def greet(): return 0', 'def __init__(self): pass']) {
    assert.deepEqual(
      discover({
        before,
        after: '# Greeting helper\n' + before.replace('__init__', 'enable'),
        domain: '编程',
      }),
      [],
    )
  }
})

test('separate sources from requested deliverables and preserve editing intent', () => {
  for (const [prompt, label] of [
    ['参照技术周报做一套路演幻灯片', '演示文稿'],
    ['把这本工作簿拆成三份', '电子表格'],
    ['Use the project board as background for a short story', '写作'],
    ['Draw a portrait based on the design report', '绘图'],
    ['Summarize the decisions and follow-ups from our meeting', '会议'],
    ['用 Excel 做一本差旅账', '电子表格'],
    ['Turn this slide into a two-column comparison', '演示文稿'],
  ])
    assert.deepEqual(tasks(prompt), [label], prompt)
  assert.deepEqual(tasks('第一件事是起草一篇文章，第二件是剪一段短视频'), ['写作', '视频'])
})

test('respect opt-outs before or after a request, while keeping actionable questions', (t) => {
  const db = new Library('', true)
  t.after(() => db.close())
  const method = db.save({ kind: 'workflow', title: '写作', domains: ['写作'], rule: '重点放在最前面' }, 'a')
  for (const prompt of [
    '以前的偏好先放一边。写一封邀请邮件。',
    '写一封邀请邮件。不要再使用上月的偏好。',
    'Write an article. Set aside my saved habits.',
    '读完文章又饿了，晚饭吃什么？',
  ])
    assert.deepEqual(rank(prompt, [method]), [], prompt)
  assert.equal(rank('这个文案有点绕，能改得直接一点吗？', [method])[0]?.domain, '写作')
})

test('wrong, missed, extra and empty predictions have different denominators', () => {
  const r = metrics([
    { expected: ['a', 'b'], actual: ['a'] },
    { expected: ['a'], actual: ['a', 'b'] },
    { expected: [], actual: [] },
  ])
  assert.equal(r.exact.n, 1)
  assert.equal(r.abstain.n, 1)
  assert.equal(r.recall.n, 2)
  assert.equal(r.recall.total, 3)
  assert.equal(r.precision.total, 3)
  assert.equal(r.interference.n, 1)
  assert.equal(metrics([]).precision.rate, null)
})
