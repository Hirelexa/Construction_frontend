// Keeps the code graph (graphify-out/graph.json) in step with the code. Built-in Node modules only.
//
//   node scripts/graph-tool.mjs update    commit hook: refresh the graph and add it to the commit
//   node scripts/graph-tool.mjs setup     registers the git merge rule for the graph (npm ci does it too)
//   node scripts/graph-tool.mjs check     CI: is the committed graph what a fresh build gives?
//   node scripts/graph-tool.mjs version   the Graphify version this repo is pinned to
//
// Graphify reads the code on this machine only (no AI model, no network, no API key). The graph is a
// map of files, functions, components and how they use each other, so an assistant can ask "what
// uses this?" instead of searching many files. See the README, section "Code graph".
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

// The one place the version is pinned. The README install line and the CI job read it from here.
export const PINNED_VERSION = '0.9.121'
const GRAPH = 'graphify-out/graph.json'
// Fields that change with the build, not with the code: the cluster labels.
const NODE_NOISE = new Set(['community', 'community_name'])

const env = () => ({
  ...process.env,
  PYTHONHASHSEED: '0', // keeps the clustering stable from one run to the next
  GRAPHIFY_BACKEND: 'none', // code only: no AI model is ever called
  GRAPHIFY_NO_TIPS: '1',
  GRAPHIFY_QUERY_LOG_DISABLE: '1',
})

const git = (args, { allowFailure = false } = {}) => {
  const r = spawnSync('git', args, { maxBuffer: 256 * 1024 * 1024 })
  if (r.status !== 0 && !allowFailure) throw new Error(`git ${args.join(' ')} failed`)
  return r
}

/** The installed Graphify version, or null when it is not installed. */
function installedVersion() {
  const r = spawnSync('graphify', ['--version'], { encoding: 'utf8', timeout: 60_000 })
  if (r.error || r.status !== 0) return null
  return r.stdout.trim().split(/\s+/).pop() ?? null
}

/** JSON with the keys in a fixed order, so two equal objects give the same text. */
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

/** The code's shape: nodes by id and every edge, without the fields that follow the build. */
export function structure(buffer) {
  const data = JSON.parse(buffer.toString('utf8'))
  const nodes = new Map(
    (data.nodes ?? []).map((n) => [
      n.id,
      stable(Object.fromEntries(Object.entries(n).filter(([k]) => !NODE_NOISE.has(k)))),
    ]),
  )
  const edges = (data.links ?? []).map(stable).sort()
  return { nodes, edges }
}

export function sameStructure(a, b) {
  const x = structure(a)
  const y = structure(b)
  if (x.nodes.size !== y.nodes.size || x.edges.length !== y.edges.length) return false
  for (const [id, text] of x.nodes) if (y.nodes.get(id) !== text) return false
  return x.edges.every((e, i) => e === y.edges[i])
}

const installHint = `Install once: uv tool install "graphifyy==${PINNED_VERSION}" (see README, Code graph).`

/** Commit hook. Never blocks a commit: if anything is missing it says so and lets it through. */
function update() {
  if (process.env.GRAPHIFY_SKIP_HOOK === '1') return 0
  if (!existsSync(GRAPH)) return 0 // this clone has no graph yet
  const staged = git(['diff', '--cached', '--name-only'])
    .stdout.toString()
    .split(/\r?\n/)
    .filter(Boolean)
  if (!staged.some((p) => !p.startsWith('graphify-out/'))) return 0 // only the graph is staged
  const version = installedVersion()
  if (version === null) {
    console.log(
      `graphify: not installed, so the code graph was NOT updated for this commit.\n  ${installHint}`,
    )
    return 0
  }
  if (version !== PINNED_VERSION) {
    console.log(
      `graphify: you have ${version}, this repo uses ${PINNED_VERSION}. Graph left as it was.`,
    )
    console.log(`  Fix: uv tool install --reinstall "graphifyy==${PINNED_VERSION}"`)
    return 0
  }
  const committed = git(['show', `HEAD:${GRAPH}`], { allowFailure: true })
  console.log('graphify: updating the code graph ...')
  const run = spawnSync('graphify', ['update', '.'], { env: env(), encoding: 'utf8' })
  if (run.status !== 0) {
    const last = `${run.stdout}${run.stderr}`.trim().split('\n').pop() ?? ''
    console.log(
      `graphify: the update failed, so the graph was NOT updated for this commit:\n  ${last.slice(0, 200)}`,
    )
    return 0
  }
  if (committed.status === 0 && sameStructure(committed.stdout, readFileSync(GRAPH))) {
    // The code's shape did not change (a comment, a style, a test body): keep the committed file as it
    // is, so history does not grow and nobody gets a pointless merge.
    writeFileSync(GRAPH, committed.stdout)
    console.log('graphify: the graph is unchanged by this commit.')
    return 0
  }
  git(['add', '-f', GRAPH])
  console.log('graphify: graph updated and added to this commit.')
  return 0
}

/** Tell git how to merge two people's updates of the graph. Safe to run again. */
export function setup() {
  const config = [
    ['merge.graphify.name', 'graphify graph.json union merge'],
    ['merge.graphify.driver', 'graphify merge-driver %O %A %B'],
  ]
  for (const [key, value] of config) execFileSync('git', ['config', '--local', key, value])
  console.log('merge rule for graphify-out/graph.json: registered in this clone.')
  const version = installedVersion()
  if (version === null) {
    console.log(`graphify is not installed. ${installHint}`)
    console.log('Then open a new terminal (or run: uv tool update-shell).')
    return 1
  }
  console.log(`graphify ${version} found.`)
  if (version !== PINNED_VERSION) {
    console.log(
      `this repo uses ${PINNED_VERSION}: uv tool install --reinstall "graphifyy==${PINNED_VERSION}"`,
    )
    return 1
  }
  return 0
}

/** CI: build the graph from scratch and compare its shape with the committed one. */
function check() {
  if (installedVersion() === null || !existsSync(GRAPH)) {
    console.log('graphify or the committed graph is missing.')
    return 1
  }
  const committed = readFileSync(GRAPH)
  const run = spawnSync('graphify', ['extract', '.', '--code-only'], {
    env: env(),
    encoding: 'utf8',
  })
  if (run.status !== 0) {
    console.log(`${run.stdout}${run.stderr}`.slice(-1600))
    return 1
  }
  const fresh = readFileSync(GRAPH)
  writeFileSync(GRAPH, committed) // leave the working tree as it was
  const before = structure(committed)
  const after = structure(fresh)
  if (sameStructure(committed, fresh)) {
    console.log(
      `The committed graph is current (${after.nodes.size} nodes, ${after.edges.length} edges).`,
    )
    return 0
  }
  const added = [...after.nodes.keys()].filter((id) => !before.nodes.has(id)).sort()
  const removed = [...before.nodes.keys()].filter((id) => !after.nodes.has(id)).sort()
  const message =
    `graphify-out/graph.json is behind the code: ${added.length} nodes would be added, ` +
    `${removed.length} removed, ${Math.abs(after.edges.length - before.edges.length)} edges differ. ` +
    'Fix: install the hook (README, Code graph) or run `graphify update .` and commit the file.'
  console.log(message)
  console.log('  e.g. added:', added.slice(0, 3), 'removed:', removed.slice(0, 3))
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Code graph is behind::${message}`)
  return 1
}

const commands = { update, setup, check }
const [, entry, command] = process.argv
if (entry && entry.endsWith('graph-tool.mjs')) {
  if (command === 'version') console.log(PINNED_VERSION)
  else if (command in commands) process.exitCode = commands[command]()
  else {
    console.log('usage: node scripts/graph-tool.mjs update | setup | check | version')
    process.exitCode = 2
  }
}
