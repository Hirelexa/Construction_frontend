// Runs on `npm install` / `npm ci` (the "prepare" script): points git at the versioned hooks in .githooks/.
// Does nothing outside a git checkout (for example a source tarball), so installs never fail because of it.
import { execSync } from 'node:child_process'

try {
  execSync('git config core.hooksPath .githooks', { stdio: 'ignore' })
} catch {
  // not a git checkout; nothing to install
}
