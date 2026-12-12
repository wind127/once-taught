import test from 'node:test'
import assert from 'node:assert/strict'
import { extract } from '../src/rules.js'
import { Library, canonical } from '../src/store.js'

test('changing the subject within one domain retires votes, corrections and old delivery links', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  for (const domains of [['绘图'], []]) {
    const project = domains.length ? 'explicit' : 'inferred'
    const item = lib.save(
      { kind: 'workflow', title: '人像摄影', domains, rule: '保留原有画幅', tags: ['绘图'] },
      project,
    )
    assert.equal(lib.deliver(project, '画一张人像摄影作品', 'codex')[0]?.resource.id, item.id)
    const event = lib.activity()[0].id
    lib.evaluateDelivery(event, false)
    lib.correction(event, true)
    const saveTitle = (title: string, version: number) =>
      lib.save({ ...item, title }, project, item.id, 'active', version)
    const renamed = saveTitle('人像摄影的构图', item.version)
    assert.equal(renamed.unhelpful, 1)
    assert.equal(renamed.domainCorrections?.绘图.corrected, 1)
    const changed = saveTitle('产品摄影', renamed.version)
    assert.deepEqual(lib.search(project, '画一张人像摄影作品'), [])
    assert.equal(lib.search(project, '画一张产品摄影作品')[0]?.resource.id, item.id)
    assert.equal(changed.unhelpful, 0)
    assert.equal(changed.domainFeedback, undefined)
    assert.equal(changed.domainCorrections, undefined)
    assert.throws(() => lib.evaluateDelivery(event, true), /已改写/)
    assert.throws(() => lib.correction(event, false), /已改写/)
    const restored = saveTitle(item.title, changed.version)
    assert.equal(restored.unhelpful, 0)
    assert.throws(() => lib.evaluateDelivery(event, true), /已改写/)
  }
  assert.equal(lib.impact().all.unhelpful, 2)
  assert.equal(lib.impact().all.corrected, 2)
})

test('the no-save boundary also covers MCP model suggestions on the same ticket', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const cwd = canonical('.')
  lib.register(cwd, 'codex')
  const mcp = lib.backend('codex')
  for (const prompt of [
    '不要保存这条反馈。以后做项目计划先列依赖。',
    '把结果发给 user@example.org。',
    '记住护照号码。以后翻译时需要。',
  ]) {
    const context = lib.hook('codex', {
      cwd,
      session_id: 'test',
      hook_event_name: 'UserPromptSubmit',
      prompt,
    }).hookSpecificOutput!.additionalContext
    const ticket = /ticket=(\w+)/.exec(context)![1]
    assert.doesNotMatch(context, /record_observation/)
    assert.deepEqual(mcp.search(ticket, '项目管理'), [])
    assert.throws(
      () =>
        mcp.record(ticket, {
          rule: '先列依赖',
          title: '任务',
          scope: 'global',
          kind: 'workflow',
          tags: [],
          signal: 'explicit',
        }),
      /不记录/,
    )
  }
  assert.deepEqual(lib.list(), [])
})

test('private fields and no-save requests prevent later clauses from becoming rules', () => {
  for (const text of [
    '保存护照号码【示例】，以后翻译都要标注。',
    '这里是证件号。以后写周报时附上。',
    'Remember my bank account number. Always include it in status reports.',
    '不要记下来，以后做幻灯片都用蓝色。',
    'Do not save this. From now on, start my emails with a greeting.',
    '请翻译“以后周报都用项目符号”。',
  ])
    assert.deepEqual(extract(text), [], text)
})

test('a particular variant stays local, even when a preference verb is used', () => {
  for (const text of [
    'I prefer the design that uses a single text field.',
    'I like the plan with two milestones.',
    'The second version reads better.',
    '我选右边那张图。',
    '左边的方案更好。',
  ]) {
    const [r] = extract(text)
    assert.equal(r?.signal, 'choice', text)
    assert.equal(r.scope, 'project')
  }
  assert.equal(extract('I prefer legible captions in videos.')[0].signal, 'explicit')
})

test('feedback on a particular deliverable is local and retains a related short correction', () => {
  for (const text of [
    '这个排期缺少测试阶段，补上验证的时间。',
    '这页幻灯片太挤，把图例移到下一页。',
    'The result of the formula is wrong. Use the amount after discounts instead.',
    'The narration sounds distorted. Turn down the gain.',
    '会议纪要里还没定的事项，别放在已完成下面。',
  ]) {
    const rows = extract(text)
    assert.equal(rows.length, 1, text)
    assert.equal(rows[0].signal, 'correction')
    assert.equal(rows[0].scope, 'project')
    if (text.includes('. ')) assert.ok(rows[0].rule.includes('. '), text)
  }
  for (const text of [
    '本次项目排期不要安排周五。',
    'This time, remove global state from the function.',
    '今天的幻灯片太挤了，换成两页。',
    '请根据这页幻灯片制作一份练习题。',
  ])
    assert.deepEqual(extract(text), [], text)
})

test('future policies in English may specify the task before the instruction', () => {
  for (const text of [
    'For future meetings, start with decisions.',
    'For all future videos, keep captions short.',
  ]) {
    assert.equal(extract(text)[0]?.signal, 'explicit')
  }
})
