import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Publishes the already-built dist/ folder to the orphan gh-pages branch that
// GitHub Pages serves. Run through `npm run deploy:pages`.
const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {
  cwd: root,
  encoding: 'utf8',
}).trim()
const workDir = mkdtempSync(join(tmpdir(), 'anto-run-pages-'))

try {
  execFileSync('git', ['init', '-b', 'gh-pages', '--quiet'], { cwd: workDir })
  cpSync(dist, workDir, { recursive: true })
  writeFileSync(join(workDir, '.nojekyll'), '')
  execFileSync('git', ['add', '-A'], { cwd: workDir })
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Anto Run',
      '-c',
      'user.email=dev.ccazares@gmail.com',
      'commit',
      '--quiet',
      '-m',
      'deploy: GitHub Pages build',
    ],
    { cwd: workDir },
  )
  execFileSync('git', ['push', '--force', remote, 'gh-pages:gh-pages'], {
    cwd: workDir,
    stdio: 'inherit',
  })
  console.log('Published dist/ to the gh-pages branch.')
} finally {
  rmSync(workDir, { recursive: true, force: true })
}