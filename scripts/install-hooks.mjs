// Runs on `npm install` / `npm ci` (the "prepare" script): points git at the versioned hooks in .githooks/.
// Does nothing outside a git checkout (for example a source tarball), so installs never fail because of it.
import { execFileSync, execSync } from 'node:child_process'

try {
  execSync('git config core.hooksPath .githooks', { stdio: 'ignore' })
  // How git merges two people's updates of graphify-out/graph.json (see the README, Code graph).
  execFileSync('git', [
    'config',
    '--local',
    'merge.graphify.name',
    'graphify graph.json union merge',
  ])
  execFileSync('git', [
    'config',
    '--local',
    'merge.graphify.driver',
    'graphify merge-driver %O %A %B',
  ])
} catch {
  // not a git checkout; nothing to install
}
