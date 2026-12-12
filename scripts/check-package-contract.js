import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const failures = []

const requireCondition = (condition, message) => {
  if (!condition) failures.push(message)
}

for (const filename of ['README.md', 'README_EN.md']) {
  const readme = fs.readFileSync(path.join(root, filename), 'utf8')
  const version =
    /(?:当前仓库版本|The current repository version is) \*\*([^*]+)\*\*/.exec(
      readme
    )?.[1]
  requireCondition(
    version === pkg.version,
    `${filename} version must match package.json`
  )
}

// Check copyable imports in the current guides. Historical reports and prose can reference either edition.
const guides = fs.readdirSync(path.join(root, 'docs/guides'), {
  recursive: true,
})
const examples = [
  'README.md',
  'README_EN.md',
  ...guides
    .filter(file => file.endsWith('.md'))
    .map(file => path.join('docs/guides', file)),
]
for (const filename of examples) {
  const markdown = fs.readFileSync(path.join(root, filename), 'utf8')
  for (const [, code] of markdown.matchAll(
    /^```(?:vue|ts|tsx|js|jsx|typescript|javascript)\s*\n([\s\S]*?)^```/gm
  )) {
    requireCondition(
      !/\b(?:from\s*|import\s*(?:\(\s*)?)['"]@robot-admin\/naive-ui-components(?:\/|['"])/.test(
        code
      ),
      `${filename} imports the Naive package in an Element Plus usage example`
    )
  }
}

requireCondition(
  pkg.packageManager === 'bun@1.4.2',
  'packageManager must stay pinned'
)
requireCondition(
  pkg.engines?.node === '>=20.19.0',
  'Node engine baseline changed'
)
requireCondition(pkg.engines?.bun === '>=1.3.14', 'Bun engine baseline changed')
requireCondition(
  !pkg.optionalDependencies,
  'Use optional peer dependencies, not hidden installs'
)
requireCondition(
  pkg.scripts?.['check:audit'] ===
    'node scripts/check-dependency-security.js' &&
    pkg.scripts?.['check:audit:raw'] === 'bun audit --json' &&
    pkg.scripts?.prepublishOnly ===
      'bun run check:element-plus && bun run check:audit && bun run verify',
  'Dependency audit gate is missing from release checks'
)
requireCondition(
  pkg.patchedDependencies?.['braces@3.0.3'] === 'patches/braces@3.0.3.patch' &&
    fs.existsSync(path.join(root, 'patches/braces@3.0.3.patch')),
  'Reviewed braces mitigation must remain installed and independently verified'
)
requireCondition(
  pkg.dependencies?.dompurify === '^3.5.1' &&
    pkg.dependencies?.['@wangeditor-next/editor'] === '6.7.2' &&
    pkg.dependencies?.['@wangeditor-next/editor-for-vue'] === '6.7.2' &&
    pkg.overrides?.['markdown-it'] === '14.3.3' &&
    pkg.devDependencies?.vite === '8.2.4' &&
    pkg.devDependencies?.vitest === '4.1.12' &&
    pkg.devDependencies?.['happy-dom'] === '21.0.4' &&
    pkg.overrides?.['fast-uri'] === '3.1.9',
  'Reviewed security dependency baselines changed; re-run security validation'
)
for (const name of ['vtable', 'vtable-editors', 'vtable-gantt']) {
  requireCondition(
    pkg.dependencies?.[`@visactor/${name}`] === '1.26.7',
    'Keep VTable dependencies on the reviewed version until the DOMPurify pin is fixed'
  )
}
requireCondition(pkg.overrides?.tmp === '0.2.7', 'Secure tmp override changed')
requireCondition(
  pkg.overrides?.['cross-spawn@^7'] === '7.1.1' &&
    pkg.overrides?.['glob@^7'] === '14.0.7' &&
    pkg.overrides?.['glob@^13'] === '14.0.7' &&
    pkg.overrides?.['minimatch@^10'] === '11.0.11' &&
    pkg.overrides?.['minimatch@^11'] === '11.0.11' &&
    pkg.overrides?.['ws@^8'] === '8.23.1',
  'Reviewed tooling dependency baselines changed'
)
requireCondition(
  Boolean(pkg.dependencies?.['@types/leaflet']),
  '@types/leaflet must remain a dependency because C_Map publishes Leaflet types'
)
requireCondition(
  fs.readFileSync(path.join(root, '.node-version'), 'utf8').trim() ===
    '20.19.0',
  '.node-version must match the Node engine baseline'
)
const ciWorkflow = fs.readFileSync(
  path.join(root, '.github', 'workflows', 'ci.yml'),
  'utf8'
)
const ciBunVersions = [...ciWorkflow.matchAll(/bun-version:\s*(\S+)/g)].map(
  match => match[1]
)
requireCondition(
  ciWorkflow.includes('node-version-file: .node-version') &&
    ciBunVersions.length > 0 &&
    ciBunVersions.every(version => version === '1.4.2') &&
    ciWorkflow.includes('bun install --frozen-lockfile') &&
    ciWorkflow.includes('bun run check:audit'),
  'CI must use pinned Node/Bun, a frozen lockfile, and dependency auditing'
)

for (const peer of ['sortablejs', 'vue-router']) {
  requireCondition(
    Boolean(pkg.peerDependencies?.[peer]),
    `${peer} must be a peer`
  )
  requireCondition(
    pkg.peerDependenciesMeta?.[peer]?.optional === true,
    `${peer} must remain an optional peer`
  )
  requireCondition(
    Boolean(pkg.devDependencies?.[peer]),
    `${peer} must be installed explicitly for source checks and build tests`
  )
}

for (const staleDependency of ['@tato30/vue-pdf', '@vueuse/core']) {
  requireCondition(
    !pkg.dependencies?.[staleDependency] &&
      !pkg.devDependencies?.[staleDependency],
    `Unused dependency ${staleDependency} was reintroduced`
  )
}

requireCondition(
  pkg.dependencies?.['@robot-admin/form-validate'] === '3.5.0' &&
    fs
      .readFileSync(
        path.join(root, 'src/components/C_Form/utils/formValidation.ts'),
        'utf8'
      )
      .includes("from '@robot-admin/form-validate'"),
  'C_Form must consume the published validation adapter with a pinned dependency'
)

for (const entry of [
  './config',
  './C_Form/base.css',
  './C_Form/full.css',
  './C_FormModal/base.css',
  './C_Table/base.css',
  './C_Table/full.css',
]) {
  requireCondition(Boolean(pkg.exports?.[entry]), `Missing export ${entry}`)
}
requireCondition(
  pkg.exports?.['./C_Form/full.css'] === './dist/C_Form.css' &&
    pkg.exports?.['./C_Table/full.css'] === './dist/C_Table.css',
  'Full style aliases must reuse compatible CSS files instead of duplicating them'
)
requireCondition(
  pkg.files?.includes('SECURITY.md') && pkg.files?.includes('README_EN.md'),
  'SECURITY.md and README_EN.md must be included in the published package'
)

const sourceFiles = []
const collectSourceFiles = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) collectSourceFiles(filename)
    else if (/\.(?:ts|vue)$/.test(entry.name)) sourceFiles.push(filename)
  }
}
collectSourceFiles(path.join(root, 'src'))

const internalNaiveImports = sourceFiles.filter(filename =>
  fs.readFileSync(filename, 'utf8').includes('naive-ui/es')
)
requireCondition(
  internalNaiveImports.length === 0,
  `Naive UI internal imports are forbidden:\n${internalNaiveImports.join('\n')}`
)

const pluginConsoleCalls = fs
  .readdirSync(path.join(root, 'src', 'plugins'))
  .filter(filename => filename.endsWith('.ts'))
  .filter(filename =>
    /console\.(?:log|warn|error|debug)\s*\(/.test(
      fs.readFileSync(path.join(root, 'src', 'plugins', filename), 'utf8')
    )
  )
requireCondition(
  pluginConsoleCalls.length === 0,
  `Plugins must use opt-in loggers: ${pluginConsoleCalls.join(', ')}`
)

const lockfile = fs.readFileSync(path.join(root, 'bun.lock'), 'utf8')
requireCondition(
  /"lockfileVersion":\s*3\s*,/.test(lockfile),
  'Lockfile format changed; verify frozen installation with the pinned CI Bun'
)
requireCondition(
  lockfile.includes(`"name": "${pkg.name}"`),
  'Lockfile workspace name must match package.json'
)
for (const vulnerableResolution of [
  'brace-expansion@1.1.12',
  'picomatch@2.3.1',
  'picomatch@4.0.3',
  'js-yaml@3.14.2',
  'js-yaml@4.1.1',
  'tmp@0.0.33',
]) {
  requireCondition(
    !lockfile.includes(vulnerableResolution),
    `Vulnerable lockfile resolution was reintroduced: ${vulnerableResolution}`
  )
}

if (failures.length > 0) {
  console.error(`Package contract check failed:\n${failures.join('\n')}`)
  process.exit(1)
}

console.log(
  'Package metadata, dependency boundaries, and source contracts are valid.'
)
