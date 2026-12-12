import type { Result } from './run.js'
import { thresholds } from './score.js'

function count(m: { n: number; total: number }) {
  return m.total ? m.n + '/' + m.total : '—'
}
function percent(m: { n: number; total: number; score: number }) {
  return m.total ? (100 * m.score).toFixed(1) + '% (' + count(m) + ')' : '—'
}
function cell(s: string) {
  return s
    .replaceAll('|', '\\|')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\r\n]/g, ' ')
}

export function markdown(
  version: string,
  previous: Result[],
  current: Result[],
  oldGuards: Record<string, boolean>,
  guards: Record<string, boolean>,
  first: Record<string, { ref: string; result: Result }>,
) {
  const out = [
    '# OnceTaught 评测结果',
    '',
    '由 `npm run eval:report` 生成。指标定义、数据划分、首次测试和迭代记录见[评测说明](evaluation.md)。',
    '',
    '三列使用同一批输入和相同的评分程序。首次盲测列回放各批样本解封前的代码。开发集没有盲测列。最后一列分数是修复后在同一批样本上的回归结果。括号内为实际数量。每组数据须独立达到门槛。',
  ]
  for (const [i, r] of current.entries()) {
    const old = previous[i]
    const sealed = first[r.split]
    if (r.split !== old.split || r.sha256 !== old.sha256) throw Error('Corpora differ')
    out.push(
      '',
      '## ' + r.split + ' · 回归' + (r.failed.length ? '未通过' : '通过'),
      '',
      r.resources +
        ' 条资源，' +
        r.queries +
        ' 条检索，' +
        r.lessons +
        ' 条学习。输入 SHA-256 为 `' +
        r.sha256 +
        '`。',
      '',
      ...(sealed
        ? [
            '盲测时的版本为 [' +
              sealed.ref.slice(0, 7) +
              '](https://github.com/wind127/once-taught/commit/' +
              sealed.ref +
              ')。' +
              (sealed.result.failed.length
                ? '未达到门槛的指标有 ' + sealed.result.failed.join('、') + '。'
                : '通过全部指标。'),
            '',
          ]
        : []),
      '| 指标 | v0.2.0 | 首次盲测 | v' + version + ' 回归 | 门槛 |',
      '| --- | ---: | ---: | ---: | ---: |',
    )
    for (const key of Object.keys(thresholds) as (keyof typeof thresholds)[]) {
      out.push(
        '| ' +
          key +
          ' | ' +
          percent(old.metrics[key]) +
          ' | ' +
          (sealed ? percent(sealed.result.metrics[key]) : '—') +
          ' | ' +
          percent(r.metrics[key]) +
          ' | ' +
          Math.round(thresholds[key] * 100) +
          '% |',
      )
    }
    out.push(
      '',
      '### 各领域回归结果',
      '',
      '| 领域 | 首位命中 | 前三召回 | 无关时留空 | 学习分类 | 跨助手投递 |',
      '| --- | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const d of r.domains)
      out.push(
        '| ' +
          [
            d.domain,
            count(d.hit1),
            count(d.recall3),
            count(d.abstain),
            count(d.learn),
            count(d.transfer),
          ].join(' | ') +
          ' |',
      )
    if (r.misses.length) {
      out.push('', '### 尚未通过的样本', '', '| 输入 | 预期 | 实际 |', '| --- | --- | --- |')
      for (const m of r.misses) {
        const show = (x: string | string[]) => (Array.isArray(x) ? x.join(', ') || '未返回' : x)
        const detail = 'transfer' in m && m.transfer === false ? '，后续未投递' : ''
        out.push(
          '| ' + cell(m.q) + ' | ' + cell(show(m.expected)) + ' | ' + cell(show(m.actual) + detail) + ' |',
        )
      }
    }
  }
  out.push('', '## 情景检查', '', '| 检查 | v0.2.0 | v' + version + ' |', '| --- | --- | --- |')
  for (const k of Object.keys(guards))
    out.push(
      '| ' + k + ' | ' + (oldGuards[k] ? '通过' : '未通过') + ' | ' + (guards[k] ? '通过' : '未通过') + ' |',
    )
  return out.join('\n') + '\n'
}
