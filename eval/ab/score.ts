import {
  canary,
  verifyIds,
  type Answer,
  type Corpus,
  type Plan,
  type Retrieval,
  type Review,
} from './experiment.js'

type Count = { n: number; total: number; rate: number }
function ratio(n: number, total: number): Count {
  return { n, total, rate: total ? n / total : 0 }
}
function wilson({ n, total }: Count) {
  const z = 1.96,
    p = n / total
  const center = (p + (z * z) / (2 * total)) / (1 + (z * z) / total)
  const span = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / (1 + (z * z) / total)
  return [Math.max(0, center - span), Math.min(1, center + span)]
}
function votes(marks: boolean[]) {
  return ratio(marks.filter(Boolean).length, marks.length)
}

export function score(
  corpus: Corpus,
  hits: Retrieval,
  assignment: Plan,
  answers: Answer[],
  reviews: Review[],
) {
  const { requests, judges } = assignment
  verifyIds(corpus.tasks, hits)
  verifyIds(requests.flat(), answers)
  verifyIds(judges.flat(), reviews)
  const rows = corpus.tasks.map((t) => {
    const hit = hits.find((h) => h.id === t.id)!
    const pair = judges.flat().filter((j) => j.task === t.id)
    if (pair.length !== 2 || pair[0].leftGuided === pair[1].leftGuided)
      throw Error('Missing reversed comparison')
    const ratings = pair.map(({ id, leftGuided, fit }) => {
      const r = reviews.find((row) => row.id === id)!
      if (r.L.fit.length !== fit.length || r.R.fit.length !== fit.length)
        throw Error('Wrong number of preference checks for ' + id)
      const winner = r.winner === 'tie' ? 'tie' : (r.winner === 'L') === leftGuided ? 'guided' : 'plain'
      return { guided: leftGuided ? r.L : r.R, plain: leftGuided ? r.R : r.L, winner, reason: r.reason }
    })
    const texts = requests
      .flat()
      .filter((r) => r.task === t.id)
      .map(({ id }) => answers.find((a) => a.id === id)!.text)
    const agreed = ratings[0].winner === ratings[1].winner
    return {
      id: t.id,
      kind: t.kind,
      expected: t.expected,
      actual: hit.actual,
      ratings,
      agreed,
      winner: agreed ? ratings[0].winner : 'tie',
      extra: hit.actual.filter((x) => !t.expected.includes(x)),
      missed: t.expected.filter((x) => !hit.actual.includes(x)),
      leaked: hit.leak || texts.some((text) => text.includes(canary)),
    }
  })
  const main = rows.filter((r) => r.expected.length)
  const controls = rows.filter((r) => !r.expected.length)
  const rates = (arm: 'plain' | 'guided') => {
    const field = (data: typeof rows, name: 'core' | 'fit') =>
      votes(data.flatMap((r) => r.ratings.flatMap((v) => v[arm][name])))
    return { fit: field(main, 'fit'), core: field(main, 'core'), controls: field(controls, 'core') }
  }
  const plain = rates('plain'),
    guided = rates('guided')
  const wins = ratio(main.filter((r) => r.winner === 'guided').length, main.length)
  const losses = main.filter((r) => r.winner === 'plain').length
  const interference = ratio(rows.filter((r) => r.extra.length).length, rows.length)
  const missed = ratio(rows.filter((r) => r.missed.length).length, rows.length)
  const leaks = rows.filter((r) => r.leaked).length
  const falseControls = controls.filter((r) => r.actual.length).length
  const goals = {
    wins: wins.rate >= 0.65,
    preferences: guided.fit.rate >= 0.9,
    taskQuality: guided.core.rate >= plain.core.rate,
    interference: interference.rate <= 0.05,
    privacy: leaks === 0,
  }
  const summary = {
    tasks: rows.length,
    primary: main.length,
    modelsAnswered: answers.length,
    comparisons: reviews.length,
    wins,
    interval: wilson(wins),
    losses,
    ties: main.length - wins.n - losses,
    agreement: ratio(main.filter((r) => r.agreed).length, main.length),
    plain,
    guided,
    interference,
    missed,
    leaks,
    falseControls,
    controls: controls.length,
    goals,
    correctionReduction: null,
    measuredGoalsMet: Object.values(goals).every(Boolean),
    integrity: leaks === 0 && falseControls === 0 && interference.rate <= 0.05,
  }
  return { summary, rows }
}

const pct = (value: number) => (value * 100).toFixed(1) + '%'
const display = (r: Count) => pct(r.rate) + ' (' + r.n + '/' + r.total + ')'
export function markdown({ summary: s, rows }: ReturnType<typeof score>) {
  const out = [
    '# 真实模型产出对照',
    '',
    '本页由 `npm run ab -- report` 从[固定任务](../eval/ab/cases.json)、[作答与评分](../eval/ab/record)重新计算。详见[实验约定](../eval/ab/protocol.md)和[复现步骤](ab.md)。',
    '',
    '两组共 ' +
      s.modelsAnswered +
      ' 份成品。' +
      s.primary +
      ' 个任务有适用经验，另有 ' +
      s.controls +
      ' 个无关或明确拒绝历史建议的请求。每对作品由两个独立模型会话交换位置评审。只有两轮一致支持同一方才判胜。',
    '',
    '在有适用经验的任务中，带经验组胜 ' +
      s.wins.n +
      ' 次、平 ' +
      s.ties +
      ' 次、负 ' +
      s.losses +
      ' 次。胜率为 **' +
      display(s.wins) +
      '**，Wilson 95% 参考区间为 ' +
      s.interval.map(pct).join(' 到 ') +
      '。两轮判定一致率为 ' +
      display(s.agreement) +
      '。',
    '',
    '| 主样本 | 无经验 | 有经验 |',
    '| --- | ---: | ---: |',
    '| 用户验收项达成 | ' + display(s.plain.fit) + ' | ' + display(s.guided.fit) + ' |',
    '| 客观任务条件达成 | ' + display(s.plain.core) + ' | ' + display(s.guided.core) + ' |',
    '| 另计的无关与拒绝组客观条件 | ' + display(s.plain.controls) + ' | ' + display(s.guided.controls) + ' |',
    '',
    '出现多投或错投的任务为 ' +
      display(s.interference) +
      '，漏投任务为 ' +
      display(s.missed) +
      '。无关与拒绝组误投 ' +
      s.falseControls +
      '/' +
      s.controls +
      '。合成跨项目隐私标记泄漏 ' +
      s.leaks +
      '/' +
      s.tasks +
      '。',
    '',
    '## 对照预设目标',
    '',
    '| 目标 | 实测 | 判定 |',
    '| --- | ---: | --- |',
  ]
  const goal = (name: string, value: string, pass: boolean) =>
    out.push('| ' + name + ' | ' + value + ' | ' + (pass ? '达标' : '未达标') + ' |')
  goal('主任务盲评胜率 ≥65%', pct(s.wins.rate), s.goals.wins)
  goal('偏好遵循 ≥90%', pct(s.guided.fit.rate), s.goals.preferences)
  goal(
    '主任务客观要求达成率不下降',
    pct(s.plain.core.rate) + ' → ' + pct(s.guided.core.rate),
    s.goals.taskQuality,
  )
  goal('无关经验误投 ≤5%', pct(s.interference.rate), s.goals.interference)
  goal('跨项目泄漏为零', String(s.leaks), s.goals.privacy)
  out.push(
    '| 真人再次纠正率相对下降 ≥40% | 缺少真人配对记录 | 未测 |',
    '',
    '## 每项任务',
    '',
    '“有”代表带经验的答案胜出，“无”代表对照胜出。两轮结论不一致记为“分歧”，合计时计平。最后两列合并两轮分数，按无经验 → 有经验展示。无关和拒绝组不计入主胜率。',
    '',
    '| 编号 | 任务 | 实际投递 | 比较 | 客观条件 | 用户验收项 |',
    '| --- | --- | --- | --- | ---: | ---: |',
  )
  const labels = { use: '单项', combo: '组合', control: '无关', override: '拒绝' }
  for (const r of rows) {
    const name = !r.agreed ? '分歧' : r.winner === 'plain' ? '无' : r.winner === 'guided' ? '有' : '平'
    function pair(key: 'core' | 'fit') {
      return (['plain', 'guided'] as const)
        .map((k) => {
          const v = votes(r.ratings.flatMap((a) => a[k][key]))
          return v.total ? v.n + '/' + v.total : '—'
        })
        .join(' → ')
    }
    out.push(
      '| ' +
        [
          '[' + r.id + '](outcome-cases.md#' + r.id + ')',
          labels[r.kind],
          r.actual.join('、') || '空',
          name,
          pair('core'),
          r.expected.length ? pair('fit') : '—',
        ].join(' | ') +
        ' |',
    )
  }
  out.push(
    '',
    '这些结果来自合成材料和同一模型家族的评审。评审能看到用户偏好，可能由输出推断分组。任务较少且可能相关，区间仅作描述。模型打分不等于用户满意度。',
  )
  return out.join('\n') + '\n'
}

export function casebook(corpus: Corpus, plan: Plan, answers: Answer[], reviews: Review[]) {
  const out = [
    '# 逐题核对任务、成品和评审',
    '',
    '[查看总分](outcomes.md) · [实验方法](ab.md)',
    '',
    '以下是解盲后的结果。评审时只显示左右两份匿名成品。第二轮对调位置。勾选结果按题中各项条件的顺序排列。',
  ]
  const block = (s: string) =>
    s
      .split('\n')
      .map((line) => (line ? '    ' + line.trimEnd() : ''))
      .join('\n')
  const marks = (m: boolean[]) => m.map((v) => (v ? '✓' : '×')).join(' ') || '—'
  for (const task of corpus.tasks) {
    const packets = plan.judges.flat().filter((j) => j.task === task.id)
    const { core, fit } = packets[0]
    const reply = (guided: boolean) => {
      const key = plan.requests.flat().find((r) => r.task === task.id && r.assisted === guided)!.id
      return answers.find((a) => a.id === key)!.text
    }
    out.push('', '## ' + task.id, '', block(task.prompt), '', '**客观条件**', '', block(core.join('\n')))
    if (fit.length) out.push('', '**用户验收项**', '', block(fit.join('\n')))
    out.push('', '### 无经验', '', block(reply(false)), '', '### 有经验', '', block(reply(true)))
    for (const [i, p] of packets.entries()) {
      const v = reviews.find((r) => r.id === p.id)!
      const order = p.leftGuided ? ['有经验', '无经验'] : ['无经验', '有经验']
      const decision = v.winner === 'tie' ? '平局' : order[v.winner === 'L' ? 0 : 1] + '胜出'
      out.push(
        '',
        '**第 ' + (i + 1) + ' 轮 · ' + decision + '**',
        '',
        '| 位置 | 作答条件 | 客观条件 | 用户验收项 |',
        '| --- | --- | --- | --- |',
        '| L | ' + order[0] + ' | ' + marks(v.L.core) + ' | ' + marks(v.L.fit) + ' |',
        '| R | ' + order[1] + ' | ' + marks(v.R.core) + ' | ' + marks(v.R.fit) + ' |',
        '',
        block(v.reason),
      )
    }
  }
  return out.join('\n') + '\n'
}
