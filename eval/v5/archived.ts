import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Engine, Results } from './engine.js'

const revisions = {
  first: '4116d9d7ad7fb9e3f7c5e00390b8e23befcd2ab9',
  fresh: '9085b889f5578b28e5e174be87e1670f42a364b1',
}
// Accept no caller-supplied Git revision or path. Historical dependencies
// run from an isolated directory, never the user's installed library.
export async function archived(stage: keyof typeof revisions, test: (engine: Engine) => Results) {
  const frozen = revisions[stage]
  const tmp = mkdtempSync(join(process.cwd(), '.test-v5-'))
  const created: string[] = []
  try {
    for (const name of ['store', 'rules', 'domains', 'lifecycle', 'discover', 'impact', 'types']) {
      const file = join(tmp, name + '.ts')
      writeFileSync(file, execFileSync('git', ['show', frozen + ':src/' + name + '.ts']), { flag: 'wx' })
      created.push(file)
    }
    const load = (name: string) => import(pathToFileURL(join(tmp, name + '.ts')).href)
    const store = await load('store'),
      edits = await load('discover')
    return test({ Library: store.Library, discover: edits.discover })
  } finally {
    for (const f of created) unlinkSync(f)
    rmdirSync(tmp)
  }
}
