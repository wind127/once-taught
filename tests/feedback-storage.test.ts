import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { Library } from '../src/store.js'

const project = 'meeting-demo'
const method = {
  title: '决议在前',
  rule: '先列出已确定的决议',
  kind: 'workflow' as const,
  domains: ['会议'],
  scope: 'project' as const,
}
function library(t: TestContext) {
  const lib = new Library('', true)
  t.after(() => lib.close())
  return lib
}

test('votes and corrections preserve library order, revision history and search rows', (t) => {
  const lib = library(t)
  const first = lib.save(method, project)
  const current = lib.save({ ...first, rule: '逐项列出会议决议' }, project, first.id, 'active', first.version)
  const next = lib.save({ ...method, title: '分工', rule: '为每个行动项标注负责人' }, project)
  const index = () => lib.db.prepare('SELECT rowid, id, words FROM terms ORDER BY rowid').all()
  const initial = index()
  const event = lib.log('reuse', current, 'manual', '会议', project, '会议')
  lib.evaluateDelivery(event, true)
  lib.correction(event, true)
  assert.deepEqual(
    lib.list().map((r) => r.id),
    [next.id, first.id],
  )
  assert.deepEqual(index(), initial)
  const resource = lib.get(first.id)
  assert.equal(resource.helpful, 1)
  assert.deepEqual(resource.domainCorrections?.会议, { corrected: 1, unchanged: 0 })
  assert.deepEqual(lib.versions(first.id), [resource, first])
  lib.evaluateDelivery(event, false)
  lib.correction(event, null)
  assert.equal(lib.get(first.id).helpful, 0)
  assert.equal(lib.get(first.id).unhelpful, 1)
  assert.equal(lib.get(first.id).domainCorrections, undefined)
  assert.deepEqual(lib.versions(first.id), [lib.get(first.id), first])
  assert.deepEqual(index(), initial)
})

test('new records and status changes do not delete existing search rows', (t) => {
  const lib = library(t)
  const queries = t.mock.method(lib.db, 'prepare')
  const original = lib.save(method, project)
  lib.save({ ...method, title: '校对', rule: '只修订有误的术语', domains: ['翻译'] }, project)
  const disabled = lib.save(original, project, original.id, 'disabled', original.version)
  assert.deepEqual(lib.search(project, '整理会议纪要'), [])
  const active = lib.save(disabled, project, disabled.id, 'active', disabled.version)
  assert.equal(lib.search(project, '整理会议纪要')[0]?.resource.id, original.id)
  assert.deepEqual(lib.versions(original.id), [active, disabled, original])
  const deletes = () =>
    queries.mock.calls.filter(({ arguments: [sql] }) => /DELETE FROM (terms|resource_domains)/i.test(sql))
  assert.equal(deletes().length, 0)
  lib.save({ ...active, tags: ['priority'] }, project, active.id, 'active', active.version)
  assert.ok(deletes().length > 0)
  assert.match(String(lib.db.prepare('SELECT words FROM terms WHERE id=?').get(active.id)?.words), /priority/)
})

test('text and domain edits still replace old search terms and domain labels', (t) => {
  const lib = library(t)
  const original = lib.save({ ...method, tags: ['oldlabel'] }, project)
  const edited = lib.save(
    { ...original, title: '审校译文', rule: '检查译文的术语', tags: ['newlabel'], domains: ['翻译'] },
    project,
    original.id,
    'active',
    original.version,
  )
  const words = lib.db.prepare('SELECT words FROM terms WHERE id=?').all(edited.id)
  assert.equal(words.length, 1)
  assert.match(String(words[0].words), /newlabel/)
  assert.doesNotMatch(String(words[0].words), /oldlabel/)
  assert.deepEqual(lib.search(project, '整理会议纪要'), [])
  assert.equal(lib.search(project, '请帮我翻译这篇短文')[0]?.resource.id, edited.id)
  assert.deepEqual(lib.versions(edited.id), [edited, original])
})

test('a request to skip history does not query the library', (t) => {
  const lib = library(t)
  lib.save(method, project)
  const queries = t.mock.method(lib.db, 'prepare')
  assert.deepEqual(lib.search(project, '不使用历史偏好，整理会议纪要'), [])
  assert.deepEqual(lib.search(project, '资料'.repeat(9000)), [])
  assert.deepEqual(lib.search(project, '整理会议纪要', 0), [])
  assert.deepEqual(lib.search(project, '   '), [])
  assert.equal(queries.mock.callCount(), 0)
  assert.equal(lib.search(project, '整理会议纪要').length, 1)
  assert.ok(queries.mock.callCount() > 0)
})
