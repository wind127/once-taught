import type { results } from './run.js'
import type { count } from './metrics.js'
type Count = ReturnType<typeof count>
const show = (c: Count) =>
  c.rate === null ? '—' : (100 * c.rate).toFixed(1) + '% (' + c.n + '/' + c.total + ')'
export function markdown({ hash, sizes, first: f, result: r, sim, checks }: typeof results) {
  const lines = [
    '# v0.5 改稿与跨任务评测',
    '',
    '本页由 `npm run benchmark -- --report` 生成。[方案](../eval/v5/protocol.md) · [样本设计](../eval/v5/design.md) · [首次预测](../eval/v5/first.json) · [模型成品](study.md)',
    '',
    '独立编写的合成样本包含 ' +
      sizes[0] +
      ' 次检索和 ' +
      sizes[1] +
      ' 对修改，合计 ' +
      (sizes[0] + sizes[1]) +
      ' 条。样本含模板变体，计数体现对这组任务的覆盖程度。每次检索都包括项目私有干扰项。首次列使用[评测前锁定的引擎](https://github.com/wind127/once-taught/commit/4116d9d7ad7fb9e3f7c5e00390b8e23befcd2ab9)，回归列使用现行代码重测相同数据。',
    '',
    '| 指标 | 首次 | 回归 | 目标 | 回归判定 |',
    '| --- | ---: | ---: | ---: | --- |',
  ]
  function row(label: string, a: Count, b: Count, goal = '', ok?: boolean) {
    lines.push(
      '| ' +
        [label, show(a), show(b), goal, ok === undefined ? '' : ok ? '达标' : '未达标'].join(' | ') +
        ' |',
    )
  }
  row('推荐精度', f.retrieval.precision, r.retrieval.precision, '≥95%', checks.precision)
  row('召回', f.retrieval.recall, r.retrieval.recall)
  row('领域集合完全一致', f.retrieval.exact, r.retrieval.exact)
  row('出现多投或错投的请求', f.retrieval.interference, r.retrieval.interference, '≤3%', checks.interference)
  row('单领域', f.groups.single.exact, r.groups.single.exact)
  row('跨素材转换', f.groups.transfer.exact, r.groups.transfer.exact, '≥85%', checks.transfer)
  row('双任务', f.groups.combo.exact, r.groups.combo.exact)
  row('无关请求留空', f.groups.control.exact, r.groups.control.exact)
  row('明确拒绝时留空', f.groups.override.exact, r.groups.override.exact)
  row('改稿偏好集合完全一致', f.edits.exact, r.edits.exact, '≥90%', checks.edits)
  row('有偏好的改稿完全一致', f.edits.positive, r.edits.positive, '≥80%', checks.positive)
  row('普通事实改动未提炼', f.edits.abstain, r.edits.abstain)
  row('候选精度', f.edits.precision, r.edits.precision)
  row('候选召回', f.edits.recall, r.edits.recall)
  lines.push(
    '',
    '项目私有标记泄漏次数首次为 ' +
      f.leaks +
      '，回归为 ' +
      r.leaks +
      '。真实用户纠正率和已知错误复发率未测。',
    '## 哪些编辑最难识别',
    '',
    '| 偏好 | 首次完全一致 | 回归完全一致 |',
    '| --- | ---: | ---: |',
  )
  for (const [c, m] of Object.entries(r.byEdit))
    lines.push('| ' + c + ' | ' + show(f.byEdit[c]) + ' | ' + show(m) + ' |')
  lines.push(
    '',
    '## 各领域召回',
    '',
    '双任务请求中，每个目标领域各计一次，命中其中一个只计入该领域。v0.5.1 修正了旧表将两个领域共同计入每一行的错误。修正后每行分母为 68，合计 1,020。总召回和首次预测不变。',
    '',
    '| 领域 | 首次 | 回归 |',
    '| --- | ---: | ---: |',
  )
  for (const [d, m] of Object.entries(r.byDomain))
    lines.push('| ' + d + ' | ' + show(f.byDomain[d]) + ' | ' + show(m) + ' |')
  lines.push(
    '',
    '## 组合与反馈实验',
    '',
    '在双任务请求中，只提供一个名额时召回为 ' +
      show(r.singleSlot.recall) +
      '，允许最多三条并优先覆盖不同任务时为 ' +
      show(r.groups.combo.recall) +
      '。这项比较也包含了增加名额的影响。',
    '',
    '四个条件分别从空库开始，六类任务各有两条方法。每一天各增加一条无关经验和一条已过期的同类经验。第 91 天模拟用户改写全部方法，同时改变偏好。表中统计各阶段首条推荐符合预设偏好的次数。',
    '',
    '| 反馈条件 | 第 1–30 天 | 第 31–90 天 | 第 91–180 天 | 全程 | 异常投递 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const [key, label] of Object.entries({
    none: '无反馈',
    votes: '只用有效性评价',
    corrections: '只用纠正标记',
    both: '两种均用',
  })) {
    const windows = sim.arms[key]
    const n = windows.reduce((acc, w) => acc + w.first.n, 0)
    lines.push(
      '| ' +
        [
          label,
          ...windows.map((w) => show(w.first)),
          show({ n, total: 180, rate: n / 180 }),
          windows.reduce((sum, w) => sum + w.stale, 0),
        ].join(' | ') +
        ' |',
    )
  }
  const t = sim.transfer
  lines.push(
    '',
    '期末库规模依次为 ' +
      sim.arms.both.map((w) => w.resources).join('、') +
      ' 条。该实验假定每次投递都得到准确反馈。用户明确修订方法时旧票失效，实验没有模拟用户在不修改方法的情况下默默改变喜好。',
    '',
    '## 接入与迁移',
    '',
    'Codex 提交改稿，模拟用户确认后在同项目 Claude 入口取回 ' +
      t.same +
      '/' +
      t.pairs +
      '，其他项目擅自取回 ' +
      t.foreign +
      '/' +
      t.pairs +
      '。显式导出、导入到独立库并确认后取回 ' +
      t.migrated +
      '/' +
      t.pairs +
      '。这是本地 Hook 和工具接口回放，未连接私人助手。',
    '',
    '## 复算',
    '',
    '在源码根目录运行以下命令。首次运行前先执行 npm ci。核验首次引擎需要包含 Git 历史的完整克隆。',
    '',
    '~~~sh',
    'npm run benchmark',
    'npm run benchmark -- --details',
    'npm run benchmark -- --json',
    'npm run benchmark:check',
    'npm run benchmark:verify',
    '~~~',
    '',
    '常规命令检查数据一致性、隔离、过期、迁移、两次接触后排序表现及整题命中数相对首轮无下降。严格模式额外检查上表的可测目标，以及 [v0.5.0 回归下限](../eval/v5/regression.ts)。回归下限仅适用于现行实现，检查各组整题命中数、找回的标签数和额外标签数。',
    '',
    '解析后的语料 SHA-256 为 ' + hash + '。',
  )
  return lines.join('\n') + '\n'
}
