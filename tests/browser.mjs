import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { Library } from '../dist/store.js'
import { server } from '../dist/http.js'
import { seed } from '../dist/demo.js'

// No assistant credentials, persistent personal database, or external requests.
const lib = new Library('', true)
seed(lib)
const app = server(lib).listen(0, '127.0.0.1')
await once(app, 'listening')
const blank = new Library('', true)
const fresh = server(blank).listen(0, '127.0.0.1')
await once(fresh, 'listening')
let browser
try {
  browser = await chromium.launch({
    headless: true,
    channel: process.env.OT_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chrome'),
  })
  const p = await browser.newPage({ viewport: { width: 1400, height: 920 } })
  // This checks interaction correctness, including on busy CI runners.
  p.setDefaultTimeout(20000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:') && !req.url().startsWith('blob:')) errors.push(req.url())
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).first().click()
  const see = async (text) => p.getByText(text, { exact: true }).first().waitFor()
  const url = 'http://127.0.0.1:' + app.address().port
  await p.goto(url)
  await p.waitForLoadState('networkidle')
  await see('采用版本')
  assert.equal(await p.locator('figure img').count(), 2)
  assert.equal(
    await p
      .locator('figure img')
      .first()
      .evaluate((el) => el.naturalWidth > 0),
    true,
  )
  if (process.env.OT_SCREENSHOT) await p.screenshot({ path: 'docs/preview.png' })
  await click('使用效果')
  const demo = lib.impact().fortnight
  assert.ok(demo.review.length >= 3)
  const impact = p.locator('.impact')
  const review = p.locator('.review-item')
  await impact.getByText('演示数据').waitFor()
  assert.equal(await review.count(), demo.review.length)
  assert.equal(await p.locator('.domain-stats tbody tr').count(), demo.domains.length)
  const segment = p.getByRole('group', { name: '统计时段' })
  const range = async (label) => {
    const choice = segment.getByRole('button', { name: label })
    await choice.click()
    assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  }
  assert.equal(await btn('近 14 天').getAttribute('aria-pressed'), 'true')
  const chart = p.locator('.stat strong')
  assert.equal(
    await chart.first().innerText(),
    new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 }).format(
      (demo.helpful + demo.unhelpful) / demo.delivered,
    ),
  )
  assert.equal(await chart.last().textContent(), demo.corrected + '次')
  if (process.env.OT_SCREENSHOT || process.env.OT_IMPACT_SCREENSHOT) {
    await p.mouse.move(0, 0)
    await p.screenshot({ path: 'docs/impact.png', animations: 'disabled' })
  }
  await range('近 7 天')
  await range('全部时间')
  await click('试用说明')
  await p
    .getByRole('dialog')
    .getByText(/不采集对话原文/)
    .waitFor()
  await click('前往复用记录')
  await click('未评价')
  assert.equal(await p.locator('.log').count(), demo.delivered - demo.helpful - demo.unhelpful)
  await click('资源库')
  await click('放大采用图')
  await see('作品预览')
  const zoom = p.locator('dialog')
  await zoom.getByRole('button', { name: '初始版本' }).click()
  await zoom.getByAltText('原作品').waitFor()
  await zoom.getByRole('button', { name: '采用版本' }).click()
  await zoom.getByAltText('采用的作品').waitFor()
  await click('关闭')
  const domains = p.getByLabel('按任务领域筛选')
  await domains.selectOption('编程')
  await p.locator('.inspector h2').filter({ hasText: '修复缺陷前先写回归测试' }).waitFor()
  assert.match(await p.locator('.inspector .criteria').innerText(), /修复前失败、修复后通过/)
  assert.equal(await p.locator('.row').count(), 1)
  await domains.selectOption('展厅导览')
  await see('每站都能在平面图上定位。')
  await domains.selectOption('')
  await click('体验任务')
  await p.route(
    '**/api/preview',
    (route) => route.fulfill({ status: 400, json: { error: '暂时无法预览' } }),
    { times: 1 },
  )
  await click('查看结果')
  await p.locator('dialog').getByRole('alert').waitFor()
  assert.equal(await p.locator('dialog').getByRole('alert').innerText(), '暂时无法预览')
  await click('查看结果')
  await p.locator('.match').filter({ hasText: '产品摄影的光线与留白' }).waitFor()
  await p.locator('dialog textarea').fill('这次茶具海报要满版构图')
  const preview = p.waitForResponse((r) => r.url() === url + '/api/preview' && r.ok())
  await click('查看结果')
  await preview
  await p.locator('.match').filter({ hasText: '产品摄影的光线与留白' }).waitFor({ state: 'hidden' })
  await p.locator('.match').or(p.getByText('没有匹配到已生效的资源。')).first().waitFor()
  assert.equal(await p.locator('.match').filter({ hasText: '产品摄影的光线与留白' }).count(), 0)
  const samples = p.getByRole('group', { name: '任务示例' })
  for (const [name, expected] of [
    ['编程', '修复前失败、修复后通过'],
    ['数据分析', '分子和分母复算'],
    ['会议', '负责人、日期和交付物'],
    ['音频', '时间码或转写段落编号'],
    ['视频', '删减前后的语义保持完整'],
    ['演示文稿', '可追溯的依据'],
    ['教学', '教师可核对的答案'],
    ['展览策划', '每站都能在平面图上定位'],
  ]) {
    await samples.getByRole('button', { name, exact: true }).click()
    await p.locator('.match .criteria').filter({ hasText: expected }).waitFor()
  }
  await click('双助手演示')
  await click('运行演示')
  await p.locator('.match').filter({ hasText: '预留步行时间' }).waitFor()
  await samples.getByRole('button', { name: '写作', exact: true }).click()
  await click('运行演示')
  await see('提供给 Claude Code 的经验')
  await p.locator('.match').filter({ hasText: '第一段只写一个使用场景' }).waitFor()
  await click('关闭')
  await domains.selectOption('演示文稿')
  await click('复制')
  await p.getByLabel('听众').fill('产品团队')
  await p.getByLabel('主题').fill('排期')
  assert.match(await p.locator('dialog p').innerText(), /产品团队.*排期[\s\S]+验收标准[\s\S]+可追溯的依据/)
  await click('关闭')
  await domains.selectOption('')
  await p.locator('#search').fill('静物摄影')
  await click('复制')
  await see('填入模板参数')
  await p.getByLabel('主体').fill('青瓷茶壶')
  await p.getByLabel('背景').fill('木纹桌面')
  assert.match(await p.locator('dialog p').innerText(), /青瓷茶壶，木纹桌面/)
  await click('关闭')
  await click('清空搜索')
  await click('添加资源')
  await p.getByLabel('标题', { exact: true }).fill('访谈开头')
  await p.getByLabel('复用方法').fill('写作时先交代问题出现的地点')
  await click('保存资源')
  await see('访谈开头')
  await click('编辑')
  await p.getByLabel('复用方法').fill('写作先交代时间和地点')
  await click('保存资源')
  await p.locator('.inspector').getByText('写作先交代时间和地点').waitFor()
  await click('更多操作')
  await click('版本记录')
  await see('以此版为基础编辑')
  await click('关闭')
  await click('更多操作')
  await click('停用资源')
  await see('启用')
  await click('启用')
  await see('已生效')
  await click('导入')
  await p.locator('dialog textarea').fill('以后写作使用短句。')
  await click('提炼选段')
  await click('导入待确认')
  await see('确认后，助手才能复用这条经验。')
  await click('启用')
  await see('已生效')
  await click('复用记录')
  const first = p.locator('.log').first()
  const control = (name) => first.getByRole('button', { name, exact: true })
  const submit = async (name) => {
    const state = p.waitForResponse((r) => r.url() === url + '/api/state' && r.ok())
    await control(name).click()
    await state
    await first.locator('.rate[aria-busy="false"]').waitFor()
    if (name === '清除纠正标记') await control(name).waitFor({ state: 'hidden' })
    else assert.equal(await control(name).getAttribute('aria-pressed'), 'true')
  }
  if (await control('清除纠正标记').count()) await submit('清除纠正标记')
  const before = lib.impact().all
  await submit('需要再次纠正')
  assert.equal(lib.impact().all.corrected, before.corrected + 1)
  assert.equal(lib.impact().all.helpful, before.helpful)
  await submit('无需纠正')
  assert.equal(lib.impact().all.corrected, before.corrected)
  assert.equal(lib.impact().all.unchanged, before.unchanged + 1)
  await submit('不适用')
  assert.equal(await control('无需纠正').getAttribute('aria-pressed'), 'true')
  await submit('有效')
  await click('查看效果')
  await click('查看记录')
  assert.equal(await control('有效').getAttribute('aria-pressed'), 'true')
  assert.equal(await control('无需纠正').getAttribute('aria-pressed'), 'true')
  await submit('清除纠正标记')
  assert.equal(lib.impact().all.unchanged, before.unchanged)
  assert.equal(lib.impact().all.delivered, before.delivered)
  await click('评价动态')
  await see('反馈有效')
  await click('资源包')
  await p.getByLabel('选择当前列表').check()
  const downloaded = p.waitForEvent('download')
  await click('导出 JSON')
  const file = await downloaded
  const pack = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'))
  assert.equal(pack.version, 2)
  assert.equal(pack.resources.length, lib.list().length)
  assert.ok(pack.resources.some((r) => r.domains?.includes('会议') && r.checks?.length === 2))
  assert.ok(pack.resources.every((r) => !('asset' in r) && !('evidence' in r)))

  // Review only current active versions. An edit retains the historical feedback.
  await click('使用效果')
  const snap = lib.impact().fortnight
  const mixed = snap.review.find((r) => r.reason === 'mixed')
  assert.ok(mixed)
  const scoped = lib.get(mixed.resourceId)
  assert.ok(scoped.domains.includes(mixed.domain))
  const item = review.filter({ hasText: scoped.title }).first()
  await item.getByRole('button', { name: '编辑', exact: true }).click()
  assert.equal(await p.getByLabel('标题', { exact: true }).inputValue(), scoped.title)
  await click('关闭')
  await item.getByRole('button', { name: '限定领域' }).click()
  await p.locator('.domain-picker :focus').waitFor()
  await p.getByRole('dialog').getByRole('button', { name: mixed.domain, exact: true }).click()
  await click('保存资源')
  await item.waitFor({ state: 'hidden' })
  assert.ok(!lib.get(scoped.id).domains.includes(mixed.domain))
  assert.equal(lib.impact().fortnight.unhelpful, snap.unhelpful)
  await click('查看记录')
  await p.locator('#search').fill(scoped.title)
  await p.locator('.rate.past').first().waitFor()
  assert.equal(await btn('不适用').count(), 0)
  assert.equal(await btn('需要再次纠正').count(), 0)
  await click('查看效果')
  const flagged = snap.review.find((r) => r.reason === 'negative')
  assert.ok(flagged)
  const pause = review.filter({ hasText: lib.get(flagged.resourceId).title })
  await pause.getByRole('button', { name: '停用' }).click()
  await pause.waitFor({ state: 'hidden' })
  assert.equal(lib.get(flagged.resourceId).status, 'disabled')
  assert.equal(lib.impact().fortnight.delivered, snap.delivered)
  await p.setViewportSize({ width: 390, height: 844 })
  const fits = async (el) => assert.ok(await el.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await fits(impact)
  await fits(p.locator('.top'))
  await p.locator('.jump-review').click()
  await p.locator('#review-title:focus').waitFor()
  await click('查看记录')
  await fits(p.locator('.page'))
  await control('需要再次纠正').waitFor()
  await click('导航')
  await click('作品对照')
  await domains.selectOption('电子表格')
  await p.locator('.row').filter({ hasText: '先核对分母' }).click()
  await p.locator('.inspector .criteria').filter({ hasText: '零分母' }).waitFor()
  await click('返回列表')
  await domains.selectOption('')
  await p.locator('.row').filter({ hasText: '光线与留白' }).click()
  await see('采用版本')
  assert.equal(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('.inspector').scrollWidth <= innerWidth,
    ),
    true,
  )
  await click('返回列表')
  await p.locator('.row').first().waitFor()

  // The last matching resource can disappear while its mobile detail is open.
  await click('导航')
  await click('资源库')
  await p.locator('#search').fill('绘图')
  await click('筛选')
  await p.getByLabel('状态').selectOption('candidate')
  await click('完成')
  await p.locator('.row').first().click()
  await see('返回列表')
  const current = lib.list().find((r) => r.status === 'candidate' && r.tags.includes('绘图'))
  assert.ok(current)
  lib.save(current, current.project, current.id, 'active', current.version)
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await see('没有匹配的资源')
  await click('重置筛选')
  assert.equal(await p.locator('#search').inputValue(), '绘图')
  await p.locator('.row').first().waitFor()

  // Start a separate, empty memory library at a narrow phone width.
  await p.setViewportSize({ width: 360, height: 650 })
  await p.goto('http://127.0.0.1:' + fresh.address().port)
  await see('还没有资源')
  await click('导航')
  await click('使用效果')
  await see('还没有复用记录')
  assert.equal(await chart.count(), 0)
  await fits(impact)
  await click('了解如何试用')
  await click('前往复用记录')
  await see('暂无记录')
  await click('导航')
  await click('资源库')
  await click('添加资源')
  await p.getByLabel('标题', { exact: true }).fill('新海报的做法')
  await p.getByLabel('复用方法').fill('海报使用柔和的自然光。')
  const editor = p.getByRole('dialog')
  await editor.getByRole('button', { name: '绘图', exact: true }).click()
  await editor.getByRole('button', { name: '视频', exact: true }).click()
  await p.getByLabel('自定义场景或别名').fill('植物拓印，叶脉拓印')
  const criteria = editor.getByRole('textbox', { name: '验收标准' })
  await criteria.fill(Array.from({ length: 9 }, (_, i) => '验收条件' + i).join('\n'))
  await click('保存资源')
  await p.getByRole('alert').filter({ hasText: '验收标准最多 8 条' }).waitFor()
  await criteria.fill('保留叶片纹理。\n边缘没有过曝。')
  await p.locator('dialog summary').click()
  await p.getByLabel('采用图路径').fill('does-not-exist.png')
  await p.locator('dialog').evaluate((el) => el.scrollTo(0, 0))
  await click('保存资源')
  const alert = p.getByRole('alert')
  await alert.waitFor()
  assert.ok(
    await alert.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= innerHeight
    }),
    'Errors must be visible without scrolling on mobile',
  )
  assert.equal(await p.getByLabel('标题', { exact: true }).inputValue(), '新海报的做法')
  await click('移除采用图')
  const singlePixel = {
    name: 'example.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  }
  await p.getByLabel('收藏采用图副本').setInputFiles(singlePixel)
  await p.route('**/media?**', (r) => r.fulfill({ status: 404 }), { times: 1 })
  await click('保存资源')
  await see('原图不可用，点击重试')
  await click('编辑')
  assert.equal(
    await editor.getByRole('button', { name: '绘图', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
  assert.equal(await criteria.inputValue(), '保留叶片纹理。\n边缘没有过曝。')
  assert.equal(await p.getByLabel('自定义场景或别名').inputValue(), '植物拓印，叶脉拓印')
  await editor.getByRole('button', { name: '视频', exact: true }).click()
  await criteria.fill('保留清晰的叶片纹理。')
  await p.getByLabel('收藏采用图副本').setInputFiles(singlePixel)
  await click('保存资源')
  await p.getByAltText('采用的作品').waitFor()
  await p.waitForFunction(() => document.querySelector('figure img')?.naturalWidth === 1)
  await see('保留清晰的叶片纹理。')
  assert.deepEqual(blank.list()[0].domains, ['绘图', '植物拓印', '叶脉拓印'])
  await click('返回列表')
  await p.locator('#search').fill('无此关键词')
  await see('没有匹配的资源')
  await click('查看全部')
  await see('新海报的做法')

  await click('导入')
  const input = p.locator('dialog textarea')
  const draft = '以后【博物馆参观】时，先按场馆预约时间安排路线。'
  await input.fill(draft)
  await click('对话选段')
  assert.equal(await input.inputValue(), draft)
  await click('提炼选段')
  await see('导入待确认')
  await click('资源包')
  await input.fill('invalid pack')
  await click('导入待确认')
  await alert.waitFor()
  await click('对话选段')
  assert.equal(await input.inputValue(), draft)
  await click('导入待确认')
  await see('确认后，助手才能复用这条经验。')
  assert.equal(blank.list().length, 2)
  assert.equal(blank.list().filter((r) => r.status === 'candidate').length, 1)
  assert.deepEqual(blank.list().find((r) => r.status === 'candidate').domains, ['博物馆参观'])

  // No mark is an unknown outcome. A user-confirmed zero is a separate state.
  const poster = blank.list().find((r) => r.status === 'active')
  blank.log('reuse', poster, 'codex', '匹配场景', poster.project, '绘图')
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await click('导航')
  await click('使用效果')
  await see('暂无复核建议')
  assert.equal(await chart.first().textContent(), '0%')
  assert.equal(await chart.last().textContent(), '—')
  await click('查看记录')
  await click('无需纠正')
  await control('清除纠正标记').waitFor()
  await click('查看效果')
  assert.equal(await chart.first().textContent(), '0%')
  assert.equal(await chart.last().textContent(), '0次')
  assert.deepEqual(errors, [])
  console.log(
    'Browser passed: impact, review, independent feedback, cross-domain retrieval, custom aliases, acceptance criteria, image recovery, templates, create/edit, history, activation, import/export, mobile filters, empty library and dialog recovery.',
  )
} finally {
  await browser?.close()
  app.close()
  fresh.close()
  lib.close()
  blank.close()
}
