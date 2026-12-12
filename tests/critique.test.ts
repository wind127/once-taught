import test from 'node:test'
import assert from 'node:assert/strict'
import { extract } from '../src/rules.js'
import { tasks } from '../src/domains.js'
import { canonical, Library } from '../src/store.js'

test('distinguish an observed defect from a temporary instruction or neutral inspection', () => {
  for (const q of [
    '刚才的课件里把标题当成了正文，重新排一下。',
    '这版月报只写了营收，麻烦把成本补充进去。',
    '第二套界面我更喜欢第一套。',
    '前一版海报太暗，把背景提亮一点。',
    'This version of the function still fails on empty input. Add a boundary test.',
    'You left out the counterargument in the article. Include both sides.',
    'The chart is inconsistent with the totals. Check the filters.',
    '这份会议纪要把设想当成了决定，撤掉这一条。',
  ]) {
    const items = extract(q)
    assert.equal(items.length, 1, q)
    assert.equal(items[0].scope, 'project', q)
    assert.notEqual(items[0].signal, 'explicit', q)
  }
  for (const q of [
    '刚才请你写的教案放在哪里？',
    '这次演示文稿太长也没关系。',
    '只在本次会议纪要里换成全名。',
    'This time, the chart is too big.',
    '请检查表格是否有误。',
    '检查翻译有没有漏译。',
    '帮我分析缺少样本可能造成的影响。',
    '写一个处理空数组的函数。',
    '用这段代码做个演示。',
    'Use this spreadsheet to calculate revenue.',
  ])
    assert.deepEqual(extract(q), [], q)
})

test('inferred fixes for individual drafts never turn into general guidelines through repetition', (t) => {
  const a = canonical('.')
  const lib = new Library('', true)
  t.after(() => lib.close())
  lib.register(a, 'codex')
  for (const session_id of ['first', 'next']) {
    lib.hook('codex', {
      session_id,
      cwd: a,
      prompt: '这版周报只写了部门，麻烦把责任人补充进去。',
      hook_event_name: 'UserPromptSubmit',
    })
  }
  const [item] = lib.list()
  assert.equal(item.status, 'candidate')
  assert.equal(item.confirmations, 0)
  assert.equal(lib.search(a, '写本周周报').length, 0)
})

test('ambiguous media require supporting context', () => {
  assert.deepEqual(tasks('请给这个迭代排一下期。'), ['项目管理'])
  assert.deepEqual(tasks('How do I fold bed sheets?'), [])
  assert.deepEqual(tasks('Prepare a sheet with rows for expenses and totals.'), ['电子表格'])
  assert.deepEqual(tasks('根据问卷结果比较各年级的满意度'), ['数据分析'])
  assert.deepEqual(tasks('请给技术汇报准备一份讲稿。'), ['汇报'])
})

test('a descriptive choice or a proposed repair on a past result stays in review', () => {
  for (const q of [
    '两封邮件我选比较平实的那封短版。',
    '新建项目页我选 A 版。',
    '我选有对照实验的那套教学方案。',
    '界面标题挡住了按钮，往上移一点。',
    '表格里的日期写反了，改一下顺序。',
    '插画中杯子画歪了，向右旋转两度。',
  ]) {
    const [item] = extract(q)
    assert.equal(item?.scope, 'project', q)
    assert.ok(['inferred', 'choice'].includes(item.signal), q)
  }
  assert.deepEqual(extract('仅限本次，课件的图片糊了，重新导出。'), [])
  assert.deepEqual(extract('我选择周一来上课。'), [])
})
