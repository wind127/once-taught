import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Exercise the actual distribution outside the checkout. Node cannot fall back
// to the development dependencies or read the source checkout's web assets.
const npm = process.env.npm_execpath
assert.ok(npm, 'Use npm run test:package')
const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const filename = 'once-taught-' + manifest.version + '.tgz'
const root = mkdtempSync(join(tmpdir(), 'once-taught package-'))
const run = (cwd, ...args) =>
  execFileSync(process.execPath, [npm, ...args], {
    cwd,
    windowsHide: true,
    encoding: 'utf8',
    timeout: 180000,
    env: { ...process.env, ONCE_TAUGHT_HOME: join(root, 'isolated library') },
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
try {
  const tarball = join(root, filename)
  run(process.cwd(), 'pack', '--silent', '--pack-destination', root)
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      private: true,
      scripts: { check: 'once-taught' },
    }),
  )
  run(
    root,
    'install',
    '--prefix',
    '.',
    '--no-fund',
    '--no-audit',
    '--ignore-scripts',
    '--omit=dev',
    '--prefer-offline',
    './' + filename,
  )
  const cli = (...args) => run(root, 'run', '--silent', 'check', '--', ...args)
  assert.equal(cli('--version'), manifest.version)
  const base = join(root, 'node_modules', 'once-taught')
  const example = 'node_modules/once-taught/examples/edit.json'
  assert.ok(JSON.parse(cli('discover', example)).some((s) => s.code === 'owner'))
  assert.ok(!existsSync(join(root, 'isolated library')))
  assert.equal(JSON.parse(cli('init')).ready, true)
  assert.equal(JSON.parse(cli('import', 'node_modules/once-taught/examples/writing.json')).imported, 3)
  assert.equal(JSON.parse(cli('import', 'node_modules/once-taught/examples/writing.json')).imported, 0)

  const load = (module) => import(pathToFileURL(join(base, 'dist', module + '.js')).href)
  const { Library } = await load('store')
  const { server } = await load('http')
  const { seed } = await load('demo')
  const lib = new Library('', true)
  const app = server(lib)
  try {
    seed(lib)
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    const origin = 'http://127.0.0.1:' + app.address().port
    const page = await fetch(origin)
    assert.ok(page.ok)
    const html = await page.text()
    assert.match(html, /name="ot-key"\s+content="[a-f0-9]+"/)
    const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((m) => m[1])
    assert.ok(assets.some((s) => s.endsWith('.js')) && assets.some((s) => s.endsWith('.css')))
    for (const file of [...assets, '/coffee-before.png', '/coffee-after.png']) {
      const res = await fetch(origin + file)
      assert.ok(res.ok && (await res.arrayBuffer()).byteLength > 0, file)
    }
  } finally {
    app.close()
    lib.close()
  }
  const hash = createHash('sha256').update(readFileSync(tarball)).digest('hex')
  console.log('Installed and verified', filename, hash)
  if (process.argv.includes('--stage')) {
    // Only the tested tarball and its checksum leave this isolated directory.
    const out = 'release-artifacts'
    mkdirSync(out)
    copyFileSync(tarball, join(out, filename), constants.COPYFILE_EXCL)
    writeFileSync(join(out, 'SHA256SUMS'), hash + '  ' + filename + '\n', { flag: 'wx' })
  }
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
