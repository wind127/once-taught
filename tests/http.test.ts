import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { seed, studio } from '../src/demo.js'
import { server } from '../src/http.js'
import { Library, canonical } from '../src/store.js'
import type { Activity, Impact, Match, Resource } from '../src/types.js'

const project = canonical(fileURLToPath(new URL('../docs', import.meta.url)))
const resource = {
  kind: 'experience',
  title: '开头的写法',
  rule: '写文章时以具体事件开头。',
  tags: ['写作', '文章'],
  before: '开篇原句',
  after: '改后短例',
  evidence: '私人反馈',
}
const save = { project, resource, status: 'active' }
type State = { demo: boolean; resources: Resource[]; activity: Activity[]; workspaces: { project: string }[] }

async function fixture(t: TestContext, withDemo = false) {
  const lib = new Library('', true)
  if (withDemo) seed(lib)
  else lib.register(project, 'codex')
  const app = server(lib)
  t.after(async () => {
    const closed = once(app, 'close')
    app.close()
    app.closeAllConnections()
    await closed
    lib.close()
  })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  const address = app.address()
  assert.ok(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port
  const home = await fetch(base)
  assert.equal(home.status, 200, 'Build the UI with npm run build before running HTTP tests directly')
  assert.equal(home.headers.get('cache-control'), 'no-store')
  const key = /name="ot-key"\s+content="([a-f0-9]+)"/.exec(await home.text())?.[1]
  assert.ok(key)
  const headers = { origin: base, 'x-once-taught': key }
  async function post<T = unknown>(route: string, body: unknown = {}, status = 200): Promise<T> {
    const res = await fetch(base + '/api/' + route, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    assert.equal(res.status, status, route + ' returned ' + text.slice(0, 160))
    return JSON.parse(text)
  }
  return { lib, base, headers, key, post }
}

test('HTTP rejects a foreign origin, missing token and credentials issued by a different instance', async (t) => {
  const { base, key, post } = await fixture(t)
  const another = await fixture(t)
  for (const headers of [
    new Headers({ origin: 'https://example.invalid', 'x-once-taught': key }),
    new Headers({ origin: base }),
    new Headers({ origin: base, 'x-once-taught': another.key }),
  ]) {
    const r = await fetch(base + '/api/save', { method: 'POST', headers, body: JSON.stringify(save) })
    assert.equal(r.status, 403)
    assert.equal(r.headers.get('access-control-allow-origin'), null)
  }
  const state = await post<State>('state')
  assert.deepEqual(state.resources, [])
  assert.deepEqual(state.activity, [])
  assert.equal((await fetch(base, { headers: { origin: 'https://example.invalid' } })).status, 403)
})

test('HTTP validates status and project, refuses stale edits, and retains revision history', async (t) => {
  const { post } = await fixture(t)
  await post('save', { ...save, status: 'approved' }, 400)
  await post('save', { ...save, project: 'unknown-project' }, 400)
  await post('preview', { project: 'unknown-project', prompt: '写文章' }, 400)
  assert.deepEqual((await post<State>('state')).resources, [])
  const first = await post<Resource>('save', save)
  const change = {
    ...save,
    id: first.id,
    version: first.version,
    resource: { ...resource, title: '用现场开头' },
  }
  const second = await post<Resource>('save', change)
  assert.equal(second.version, first.version + 1)
  assert.equal(second.title, change.resource.title)
  await post('save', change, 400)
  assert.deepEqual(await post('history', { id: first.id }), [second, first])
})

test('correction labels are independent of votes, reversible and bound to a valid delivery', async (t) => {
  const { post, lib } = await fixture(t)
  const item = await post<Resource>('save', save)
  lib.deliver(project, '写一篇文章', 'codex')
  const events = lib.activity()
  const id = events.find((e) => e.type === 'reuse')!.id
  const stats = async () => (await post<{ impact: Impact }>('state')).impact.all
  await post('correction', { event: id, corrected: 'false' }, 400)
  await post('correction', { event: events.find((e) => e.type === 'edit')!.id, corrected: false }, 400)
  await post('correction', { event: id, corrected: true })
  assert.equal((await stats()).corrected, 1)
  assert.equal((await stats()).unhelpful, 0)
  await post('vote', { event: id, helpful: true })
  await post('correction', { event: id, corrected: false })
  assert.equal((await stats()).unchanged, 1)
  await post('correction', { event: id, corrected: null })
  const state = await stats()
  assert.deepEqual([state.delivered, state.unchanged, state.corrected, state.helpful], [1, 0, 0, 1])
  lib.save({ ...item, rule: '新的写作方法' }, project, item.id, 'active', item.version)
  await post('correction', { event: id, corrected: true }, 400)
  const stale = (await post<State>('state')).activity.find((e) => e.id === id)
  assert.ok(stale?.outdated)
})

test('preview returns actual matches without logging delivery, votes require a reuse event', async (t) => {
  const { lib, post } = await fixture(t)
  const item = await post<Resource>('save', save)
  const original = await post<State>('state')
  const prompt = '给新产品写一篇文章。'
  const matches = await post<Match[]>('preview', { project, prompt })
  assert.deepEqual(
    matches.map((m) => m.resource.id),
    [item.id],
  )
  assert.ok(matches[0].reason)
  assert.deepEqual((await post<State>('state')).activity, original.activity)
  await post('vote', { event: original.activity[0].id, helpful: true }, 400)
  lib.deliver(project, prompt, 'codex')
  const event = (await post<State>('state')).activity.find((e) => e.type === 'reuse')!
  assert.equal(event.resourceId, item.id)
  await post('vote', { event: event.id, helpful: 'false' }, 400)
  const yes = await post<Resource>('vote', { event: event.id, helpful: true })
  assert.equal(yes.helpful, 1)
  const no = await post<Resource>('vote', { event: event.id, helpful: false })
  assert.deepEqual([no.helpful, no.unhelpful], [0, 1])
  await post('save', {
    ...save,
    id: item.id,
    version: item.version,
    resource: { ...resource, rule: '先写对话，再补充背景' },
  })
  await post('vote', { event: event.id, helpful: true }, 400)
})

test('HTTP shares methods without private examples by default and stages imports in the destination library', async (t) => {
  const source = await fixture(t)
  const destination = await fixture(t)
  const item = await source.post<Resource>('save', save)
  const args = { ids: [item.id], format: 'json' }
  const { text } = await source.post<{ text: string }>('export', args)
  assert.doesNotMatch(text, /私人反馈|开篇原句|改后短例/)
  const [copy] = await destination.post<Resource[]>('import', { project, text })
  assert.equal(copy.rule, resource.rule)
  assert.equal(copy.status, 'candidate')
  assert.notEqual(copy.id, item.id)
  assert.deepEqual(await destination.post('import', { project, text }), [])
  assert.deepEqual(await destination.post('preview', { project, prompt: '写一篇文章' }), [])
  const md = await source.post<{ text: string }>('export', { ...args, format: 'md', includeExamples: true })
  assert.match(md.text, /改后短例/)
  assert.doesNotMatch(md.text, /私人反馈/)
  const [restored] = await destination.post<Resource[]>('import', { project: '@local', text: md.text })
  assert.equal(restored.before, resource.before)
  assert.equal(restored.project, '@local')
})

test('including examples in a pack requires one consistent source project', async (t) => {
  const { post, lib } = await fixture(t)
  const first = lib.save(resource, project)
  const second = lib.save({ ...resource, scope: 'global', rule: '共享标题', after: '私有短例' }, '@local')
  const ids = [first.id, second.id]
  const without = await post<{ text: string }>('export', { ids })
  assert.equal(JSON.parse(without.text).resources.length, 2)
  assert.doesNotMatch(without.text, /改后短例|私有短例/)
  for (const format of ['md', 'json']) {
    const args = { format, includeExamples: true, project }
    await post('export', { ...args, ids }, 400)
    await post('export', { ...args, ids: [second.id] }, 400)
    await post('export', { ids, format, includeExamples: true }, 400)
    const own = await post<{ text: string }>('export', { ...args, ids: [first.id] })
    assert.match(own.text, /改后短例/)
  }
})

test('media uses explicit image copies, restricts references to the project and checks the instance key', async (t) => {
  const { base, key, headers, post } = await fixture(t)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const upload = (body: Uint8Array<ArrayBuffer>) =>
    fetch(base + '/api/copy', { method: 'POST', headers, body })
  assert.equal((await upload(new TextEncoder().encode('text, not an image'))).status, 400)
  const res = await upload(Uint8Array.from(png))
  assert.equal(res.status, 200)
  const { asset } = (await res.json()) as { asset: string }
  assert.equal(asset, 'copy:' + createHash('sha256').update(png).digest('hex') + '.png')
  await post('save', { ...save, resource: { ...resource, asset: '../ui/coffee-after.png' } }, 400)
  const r = await post<Resource>('save', { ...save, resource: { ...resource, asset } })
  const url = base + '/media?id=' + r.id
  assert.ok([403, 404].includes((await fetch(url)).status))
  const media = await fetch(url + '&key=' + key, { headers })
  assert.equal(media.status, 200)
  assert.equal(media.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), png)
})

test('demo mode marks its isolated library and serves distinct before and after images', async (t) => {
  const { base, key, post } = await fixture(t, true)
  const state = await post<State>('state')
  assert.equal(state.demo, true)
  assert.ok(state.workspaces.some((w) => w.project === studio))
  const pair = state.resources.find((r) => r.assetBefore && r.asset)!
  assert.ok(pair)
  const url = base + '/media?key=' + key + '&id=' + pair.id
  const before = await fetch(url + '&side=before')
  const after = await fetch(url + '&side=after')
  assert.equal(before.headers.get('content-type'), 'image/png')
  assert.equal(after.headers.get('content-type'), 'image/png')
  assert.ok(!Buffer.from(await before.arrayBuffer()).equals(Buffer.from(await after.arrayBuffer())))
})
