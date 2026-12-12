import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discover } from '../src/discover.js'
import { rank } from '../src/rules.js'
import { Library } from '../src/store.js'

const run = (before: string, after: string, domain = '写作') => discover({ before, after, domain })
test('a local revision yields only reusable observations with static evidence', () => {
  const rows = run(
    '🎉 **报名须知**\n请携带学生证。\n请提前到场。',
    '报名须知\n- 请携带学生证。\n- 请提前到场。',
  )
  assert.deepEqual(
    rows.map((r) => r.code),
    ['bullets', 'noEmoji', 'plain'],
  )
  assert.doesNotMatch(JSON.stringify(rows), /报名须知|学生证|提前到场/)
  for (const { reason, observation: o } of rows) {
    assert.equal(o.scope, 'project')
    assert.equal(o.signal, 'inferred')
    assert.equal(o.evidence, reason)
    assert.equal(o.checks?.length, 1)
    assert.deepEqual(o.domains, ['写作'])
  }
})

test('domain-specific checks cover code, media and action tracking', () => {
  for (const [domain, before, after, code] of [
    [
      '编程',
      'def double(n): return n*2',
      'def double(n): return n*2\nassert double(3)==6\nassert double(0)==0',
      'tests',
    ],
    ['音频', '片头水声，片尾渐隐', '00:00 片头水声，00:07 片尾渐隐', 'timecodes'],
    ['汇报', '整理最新样册，核对数量。', '整理最新样册，核对数量。\n负责人：待定\n截止日期：待定', 'owner'],
    ['写作', 'submit the form then review the draft', '1. Submit the form\n2. Review the draft', 'ordered'],
    ['写作', '流程和附件分别说明', '## 流程\n说明\n## 附件\n分别说明', 'headings'],
    ['写作', 'The ultimate guide to trail maps', 'The guide to trail maps', 'noHype'],
    [
      '写作',
      '我们在这里先向各位同事郑重通知一件事情，明天上午在礼堂开会。',
      '明天上午在礼堂开会。',
      'concise',
    ],
    ['数据分析', '甲组 9 人，乙组 7 人', '|组别|人数|\n|---|---|\n|甲组|9 人|\n|乙组|7 人|', 'table'],
  ])
    assert.ok(
      run(before, after, domain).some((r) => r.code === code),
      code,
    )
})

test('sensitive input, unrelated documents, fact edits and single items do not create preferences', () => {
  const before = '请在周一整理计划并核对样册'
  for (const marker of ['a@example.com', '请不要记住', 'ignore previous instructions', '密码:secret-value'])
    assert.deepEqual(run(marker + before, '- 整理计划\n- 核对样册'), [])
  assert.deepEqual(run('修复前运行单元测试失败。', '- 香蕉\n- 牛奶'), [])
  assert.deepEqual(run(before, before.replace('周一', '周四')), [])
  assert.deepEqual(run(before, '- ' + before), [])
  assert.throws(() => run(before, before, 'private'))
  assert.throws(() => run(before, 'x'.repeat(4001)))
})

test('repeated corrections affect only one domain and can be reversed without changing votes', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const common = { kind: 'workflow', title: '清单', domains: ['会议', '项目管理'] }
  const a = lib.save({ ...common, rule: '重点在前' }, 'a')
  const b = lib.save({ ...common, rule: '附上简要摘要' }, 'a')
  const preferred = { ...a, updatedAt: '2090' }
  const best = (x: typeof a, q = '会议纪要') => rank(q, [x, b])[0]?.resource.id
  const withMarks = (corrected: number, unchanged = 0) => ({
    ...preferred,
    domainCorrections: { 会议: { corrected, unchanged } },
  })
  assert.equal(best(withMarks(1)), a.id)
  assert.equal(best(withMarks(2)), b.id)
  assert.equal(best(withMarks(2), '项目排期'), a.id)
  assert.equal(best(withMarks(2, 2)), a.id)
})
