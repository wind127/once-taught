import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Library, canonical } from '../src/store.js'
import { DatabaseSync } from 'node:sqlite'

test('v1 upgrade rebuilds search, preserves revisions, and rejects unsupported future files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ot-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const project = canonical(dir)
  const v1 = new Library(dir)
  v1.register(project, 'codex')
  const item = v1.save({ kind: 'experience', title: '海报', rule: '产品海报尽量用自然光。' }, project)
  v1.save({ ...item, title: '产品摄影的光线' }, project, item.id, 'active', item.version)
  const before = v1.versions(item.id)
  v1.db.exec('DELETE FROM terms; PRAGMA user_version=1')
  v1.close()
  const current = new Library(dir)
  try {
    assert.equal(current.search(project, '给我画一张产品海报')[0].resource.id, item.id)
    assert.deepEqual(current.versions(item.id), before)
    assert.deepEqual(
      current.workspaces().map((w) => w.project),
      [project],
    )
    current.db.exec('PRAGMA user_version=99')
  } finally {
    current.close()
  }
  assert.throws(() => new Library(dir), /更高版本/)
  const db = new DatabaseSync(join(dir, 'once.sqlite'))
  try {
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 99)
  } finally {
    db.close()
  }
})

test('duplicate hook delivery within one Codex turn does not count twice and only the last ticket works', (t) => {
  const lib = new Library('', true)
  t.after(() => lib.close())
  const project = canonical('.')
  lib.register(project, 'codex')
  lib.save({ kind: 'lesson', title: '写作', rule: '写作避免空泛开场。' }, project)
  const emit = (turn_id: string) =>
    lib
      .hook('codex', {
        cwd: project,
        session_id: 'demo',
        hook_event_name: 'UserPromptSubmit',
        turn_id,
        prompt: '写一篇文章',
      })
      .hookSpecificOutput!.additionalContext.match(/ticket=(\w+)/)![1]
  const stale = emit('a'),
    active = emit('a')
  assert.throws(() => lib.backend('codex').search(stale, '写一篇文章'))
  assert.equal(lib.backend('codex').search(active, '写一篇文章').length, 1)
  assert.equal(lib.activity().filter((e) => e.type === 'reuse').length, 1)
  emit('b')
  assert.equal(lib.activity().filter((e) => e.type === 'reuse').length, 2)
})
