import test from 'node:test'
import assert from 'node:assert/strict'
import { context, rank } from '../src/rules.js'
import { tasks } from '../src/domains.js'
import type { Resource } from '../src/types.js'

function item(id: string, domains: string[], fields: Partial<Resource> = {}): Resource {
  return {
    id,
    title: id,
    rule: '要点 ' + id,
    kind: 'experience',
    domains,
    scope: 'global',
    project: '',
    tags: [],
    avoid: '',
    before: '',
    after: '',
    evidence: '',
    asset: '',
    source: 'manual',
    status: 'active',
    version: 1,
    createdAt: '2025',
    updatedAt: '2025',
    confirmations: 1,
    helpful: 0,
    unhelpful: 0,
    ...fields,
  }
}
test('coordinate output lists and actions in English and Chinese', () => {
  for (const q of [
    '为新品发布写一篇文案，做一张海报和一段视频',
    '请同时交付文章、海报和宣传视频',
    '写一篇文案，再画一张海报，然后制作视频',
    'Write a blog post, design a poster and make a video',
    'Produce a newsletter, a poster and a short video',
  ]) {
    assert.deepEqual(tasks(q), ['写作', '绘图', '视频'], q)
  }
  assert.deepEqual(tasks('交付 PPT 以及 Excel 表格'), ['演示文稿', '电子表格'])
  assert.deepEqual(tasks('输出周报和一份会议纪要，不要做海报'), ['汇报', '会议'])
})
test('coordinated source materials and topics do not compete with the actual output', () => {
  assert.deepEqual(tasks('对照两篇论文的样本和实验设计，解释背景音乐的影响。'), ['研究'])
  assert.deepEqual(tasks('写一篇文章，讨论视频与播客的区别。'), ['写作'])
  for (const q of [
    '把会议纪要和周报做成幻灯片',
    '根据论文和数据分析，生成 PPT',
    'Create slides about music and photography',
    'Turn the report and the memo into a slide deck',
  ]) {
    assert.deepEqual(tasks(q), ['演示文稿'], q)
  }
  for (const q of [
    '写一篇关于代码和数据分析的文章',
    'Draft a newsletter about programming and video production',
  ])
    assert.deepEqual(tasks(q), ['写作'], q)
})
test('three eligible deliverables displace extra popular resources from a single task', () => {
  const crowded = ['a', 'b', 'c'].map((id) => item(id, ['写作'], { title: '产品介绍文案', helpful: 100 }))
  const data = [...crowded, item('d', ['绘图']), item('e', ['视频'])]
  const request = '写一份产品介绍文案、设计海报和制作短视频'
  const matches = rank(request, data)
  assert.deepEqual(
    matches.map((hit) => hit.domain),
    ['写作', '绘图', '视频'],
  )
  assert.equal(rank(request, data, 1)[0].domain, '写作')
  assert.equal(new Set(rank(request, data, 2).map((hit) => hit.domain)).size, 2)
  assert.equal(rank(request, data, 0).length, 0)
  assert.match(context(matches), /"domain":"绘图"/)
  assert.doesNotMatch(context(matches), /写一份产品介绍/)
})
test('an alternative domain assignment covers every task without repeating a rule', () => {
  const multi = item('both', ['写作', '绘图'], { title: '文章开头', helpful: 20 })
  const single = item('single', ['写作'])
  const third = item('third', ['视频'])
  const matches = rank('写文章、做海报和制作视频', [multi, single, third, { ...multi, id: 'duplicate' }])
  assert.deepEqual(
    matches.map((hit) => [hit.resource.id, hit.domain]),
    [
      ['both', '绘图'],
      ['single', '写作'],
      ['third', '视频'],
    ],
  )
})
test('each output retains its own current override and active conflict resolution', () => {
  const old = item('vertical', ['绘图', '视频'], { rule: '竖版构图', helpful: 20 })
  const recent = item('wide', ['视频'], { rule: '横版构图', updatedAt: '2026' })
  const results = rank('一张竖版海报和一段横屏视频', [old, recent])
  assert.deepEqual(
    results.map((hit) => hit.resource.id),
    ['vertical', 'wide'],
  )
  assert.deepEqual(
    rank('制作海报和视频', [old, recent]).map((hit) => hit.resource.id),
    ['vertical', 'wide'],
  )
  assert.deepEqual(rank('仅设计横版海报', [old, recent]), [])
  const bad = item('bad', ['视频'], { checks: ['调用工具'] })
  assert.deepEqual(
    rank('画海报和制作视频', [old, bad, { ...recent, status: 'disabled' }]).map((h) => h.domain),
    ['绘图'],
  )
})
test('only the active task receives credit or penalty, preserving unsplit vote history', () => {
  const base = item('base', ['研究', '编程'])
  const complete = item('complete', ['研究', '编程'], {
    helpful: 3,
    unhelpful: 8,
    domainFeedback: { 研究: { helpful: 3, unhelpful: 0 }, 编程: { helpful: 0, unhelpful: 8 } },
  })
  assert.equal(rank('检索论文', [base, complete])[0].resource.id, 'complete')
  assert.equal(rank('调试代码', [complete, base])[0].resource.id, 'base')
  const negative = {
    ...complete,
    helpful: 0,
    unhelpful: 1,
    domainFeedback: { 编程: { helpful: 0, unhelpful: 1 } },
  }
  assert.equal(rank('调试代码', [negative])[0].resource.id, 'complete')
  assert.equal(rank('检索论文', [negative, base])[0].resource.id, 'complete')
  const old = { ...base, helpful: 2 }
  assert.equal(rank('调试代码', [negative, old])[0].resource.id, 'base')
  const mixed = { ...negative, helpful: 1 }
  assert.equal(rank('检索论文', [base, mixed])[0].resource.id, 'complete')
  const legacy = { ...base, id: 'legacy', helpful: 2 }
  assert.equal(rank('调试代码', [base, legacy])[0].resource.id, 'legacy')
  assert.equal(rank('调试代码', [base, { ...legacy, domainFeedback: {} }])[0].resource.id, 'legacy')
})
test('skip-history directions apply to all requested deliverables', () => {
  const scoped = [item('image', ['绘图']), item('write', ['写作'])]
  for (const skip of [
    '本次不沿用以前的偏好',
    '本次不沿用以往规则',
    '不使用任何做法',
    '不要沿用旧的做法',
    '不沿用之前的偏好',
    '跳过历史设置',
    'Ignore previous rules',
  ])
    assert.deepEqual(rank('做海报和文案。' + skip, scoped), [], skip)
})
test('material and topic sentences stay subordinate unless the user asks for another output', () => {
  const examples: Record<string, string> = {
    '帮我准备一版 PPT 的文案。课程测验包含两道例题。': '演示文稿',
    '请给团队写演示文稿文案。样本均值为十二。': '演示文稿',
    '拟一份片尾口播稿。活动剪辑时间紧。': '音频',
    '给学生讲解百分位数和中位数。': '教学',
    '备一段微课讲解。': '教学',
    '为新项目拟一份实施计划。': '项目管理',
    '做报名率和完课率的对比分析。': '数据分析',
    '制作一张海报。背景是录音剪辑排期。': '绘图',
  }
  for (const [q, d] of Object.entries(examples)) assert.deepEqual(tasks(q), [d], q)
  assert.deepEqual(tasks('交两份成果，先给同事写活动文案，再给主持人写口播稿。'), ['写作', '音频'])
  for (const q of ['请忽略过去的内容偏好', '请放下我以前的绘图习惯'])
    assert.deepEqual(rank('设计海报。' + q, [item('a', ['绘图'])]), [])
})
