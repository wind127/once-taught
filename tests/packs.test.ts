import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { pack, markdown, unpack } from '../src/packs.js'
import { Library } from '../src/store.js'

const sample = readFileSync(new URL('../examples/writing.json', import.meta.url), 'utf8')
const project = '目标工作区'
function memory(t: TestContext) {
  const lib = new Library('', true)
  t.after(() => lib.close())
  return lib
}

test('exports include only portable methods, with explicit opt-in for text excerpts', (t) => {
  const lib = memory(t)
  const resource = lib.save(
    {
      title: '标题',
      kind: 'taste',
      tags: ['插画'],
      rule: '保留纸张纹理。',
      avoid: '过度锐化。',
      before: '原图说明',
      after: '改图说明',
      evidence: '私人依据',
    },
    '私人项目',
  )
  const source = { ...resource, asset: 'private.png', assetBefore: 'private.jpg' }
  for (const encode of [pack, markdown]) {
    const normal = encode([source])
    const expanded = encode([source], true)
    for (const text of [normal, expanded]) {
      assert.doesNotMatch(text, /私人项目|私人依据|private\.|manual|confirmations/)
      assert.ok(!text.includes(source.id))
      assert.match(text, /保留纸张纹理/)
    }
    assert.doesNotMatch(normal, /原图说明|改图说明/)
    assert.match(expanded, /原图说明/)
    assert.match(expanded, /改图说明/)
  }
  const item = JSON.parse(pack([source])).resources[0]
  assert.deepEqual(Object.keys(item).sort(), ['avoid', 'kind', 'rule', 'tags', 'title'])
})

test('example pack round-trips through Markdown and JSON without activating imported rules', (t) => {
  const originals = unpack(memory(t), sample, 'source')
  assert.equal(originals.length, 3)
  for (const encode of [pack, markdown]) {
    const lib = memory(t)
    const text = '\ufeff' + encode(originals, true).replaceAll('\n', '\r\n')
    const resources = unpack(lib, text, project)
    assert.equal(resources.length, 3)
    assert.equal(resources[1].after, originals[1].after)
    assert.ok(
      resources.every(
        (r) =>
          r.status === 'candidate' &&
          r.scope === 'project' &&
          r.project === project &&
          r.source === 'import' &&
          r.confirmations === 0,
      ),
    )
    assert.equal(lib.search(project, '写一段产品介绍').length, 0)
    assert.equal(pack(resources, true), pack(originals, true))
    const history = lib.activity()
    assert.deepEqual(unpack(lib, text, project), [])
    assert.deepEqual(lib.activity(), history)
    assert.equal(unpack(lib, text, 'another-project').length, 3)
  }
})

test('duplicate methods preserve disabled decisions, active rules and their existing examples', (t) => {
  const lib = memory(t)
  const [first, second, third] = JSON.parse(sample).resources
  const disabled = lib.save(
    { ...first, title: '保留停用', rule: first.rule + ' !' },
    project,
    undefined,
    'disabled',
  )
  const active = lib.save({ ...second, before: '自己原本的例子', scope: 'global' }, 'another-project')
  const duplicated = { ...third, title: '重复标题', rule: third.rule + '？' }
  const payload = JSON.stringify({ ...JSON.parse(sample), resources: [first, second, third, duplicated] })
  const added = unpack(lib, payload, project)
  assert.equal(added.length, 1)
  assert.equal(added[0].title, third.title)
  assert.deepEqual(lib.get(disabled.id), disabled)
  assert.deepEqual(lib.get(active.id), active)
})

test('validation checks all rows and rejects private fields, activation, unsupported versions and incomplete Markdown', (t) => {
  const lib = memory(t)
  for (const invalid of [
    { status: 'active' },
    { scope: 'global' },
    { asset: 'a.png' },
    { title: ' ' },
    { rule: '\u0000' },
  ]) {
    const batch = JSON.parse(sample)
    Object.assign(batch.resources[2], invalid)
    assert.throws(() => unpack(lib, JSON.stringify(batch), project))
  }
  assert.throws(() => unpack(lib, sample, ''))
  assert.throws(() => unpack(lib, JSON.stringify({ ...JSON.parse(sample), version: 3 }), project))
  assert.throws(() => unpack(lib, markdown([]).slice(0, -12), project))
  assert.deepEqual(lib.list(), [])
  assert.deepEqual(lib.activity(), [])
})

test('a storage failure halfway through import rolls back resources and activity', (t) => {
  const lib = memory(t)
  lib.db.exec(
    "CREATE TRIGGER fail_second BEFORE INSERT ON resources WHEN (SELECT count(*) FROM resources)=1 BEGIN SELECT raise(ABORT, 'simulated full disk'); END",
  )
  assert.throws(() => unpack(lib, sample, project), /simulated full disk/)
  assert.deepEqual(lib.list(), [])
  assert.deepEqual(lib.activity(), [])
})
