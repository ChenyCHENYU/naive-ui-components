/**
 * 构建后校验公共 JS / DTS 入口，防止内部同名入口覆盖 package.json 指向的根声明。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { parse } from 'postcss'
import { createSSRApp, h, inject } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { getRelativeCssAssets, LEAFLET_IMAGE_FILES } from './leaflet-assets.js'
import {
  assertDeclarationBoundary,
  assertPublicDeclarationExports,
} from './build/declaration-boundary.js'
import {
  readPublishedStyle,
  SHARED_TOKENS_FILE,
} from './build/published-style.js'
import { checkSharedStyleConsumer } from './check-shared-styles.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, 'package.json'), 'utf8')
)
const distDir = path.join(root, 'dist')
const componentNames = fs
  .readdirSync(path.join(root, 'src', 'components'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name.startsWith('C_'))
  .map(entry => entry.name)
  .sort()

const requiredRootExports = [
  ...componentNames,
  'CascadeItem',
  'CaptchaVerifier',
  'verifyCaptchaProof',
  'createMenuOptions',
  'FieldPath',
  'TableInstance',
  'useCForm',
  'CronConfig',
  'FormulaEditorConfig',
  'FormulaTemplate',
  'useTableQuery',
  'validateTableRowKeys',
]

const missingEntries = componentNames.flatMap(name =>
  ['js', 'cjs', 'css', 'd.ts', 'd.cts']
    .map(extension => path.join(distDir, `${name}.${extension}`))
    .filter(file => !fs.existsSync(file))
)
for (const asset of [
  SHARED_TOKENS_FILE,
  'C_Form.base.css',
  'C_FormModal.base.css',
  'C_Table.base.css',
  'excel-preview.worker.js',
]) {
  const filename = path.join(distDir, asset)
  if (!fs.existsSync(filename)) missingEntries.push(filename)
}
for (const asset of LEAFLET_IMAGE_FILES.map(filename => `images/${filename}`)) {
  const filename = path.join(distDir, asset)
  if (!fs.existsSync(filename)) missingEntries.push(filename)
}
if (missingEntries.length > 0) {
  console.error(`❌ 组件产物入口缺失:\n${missingEntries.join('\n')}`)
  process.exit(1)
}

const publicEntries = {
  index: requiredRootExports,
  config: ['COMPONENT_FEEDBACK_KEY', 'COMPONENT_LOCALE_KEY'],
  resolver: ['componentNames'],
  data: [
    'createNumberCodec',
    'collectValidationIssues',
    'createBatchPatch',
    'getRetryableKeys',
  ],
  workflows: ['useDataResource', 'useTabbedQuery'],
  ...Object.fromEntries(componentNames.map(name => [name, [name]])),
}
assertPublicDeclarationExports(distDir, publicEntries)
const reachableDeclarations = assertDeclarationBoundary(
  distDir,
  Object.keys(publicEntries)
)

for (const styleEntry of [
  'C_Form.css',
  'C_Table.css',
  'C_FormModal.css',
  'C_DataPicker.css',
  'C_UserPicker.css',
  'C_WorkFlow.css',
  'C_BatchResult.css',
  'style.css',
]) {
  const css = readPublishedStyle(distDir, styleEntry)
  if (css.includes(':deep(')) {
    throw new Error(
      `Published stylesheet ${styleEntry} contains an uncompiled :deep selector`
    )
  }
  // 检查最终选择器，覆盖单独的 SCSS 和 Vue scoped 样式。
  if (styleEntry === 'style.css') {
    parse(css).walkRules(rule => {
      if (
        /\.n-(?:color-picker|pagination|steps|tag)(?:__|--|(?![\w-]))/.test(
          rule.selector
        )
      ) {
        throw new Error(
          `Published stylesheet targets a retired Naive UI control: ${rule.selector}`
        )
      }
    })
  }
}

const componentStyleContracts = {
  'C_Select.css': ['.c-option-status'],
  'C_AutoComplete.css': ['.c-auto-complete', '.c-option-status'],
  'C_FormSearch.css': ['.c-auto-complete', '.c-option-status'],
  'C_Form.base.css': ['.c-auto-complete', '.c-option-status'],
  'C_DataPicker.css': [
    '.c-data-picker[',
    '.c-data-picker__navigation[',
    '.c-tree[',
    '.c-table-wrapper[',
    '.c-form-actions[',
    '.c-icon[',
  ],
  'C_UserPicker.css': [
    '.c-user-picker__selected',
    '.c-data-picker__navigation[',
    '.c-tree[',
    '.c-table-wrapper[',
  ],
  'C_WorkFlow.css': [
    '.approval-workflow-container',
    '.approval-workflow-container .vue-flow__container',
    '.approval-workflow-container .vue-flow__node',
    '.workflow-condition-row[',
    '.c-user-picker__selected',
    '.c-data-picker__navigation[',
    '.c-tree[',
    '.c-table-wrapper[',
  ],
  'C_BatchResult.css': [
    '.c-batch-result[',
    '.c-table-wrapper[',
    '.c-form-actions[',
  ],
  'C_ImportWizard.css': [
    '.c-import-wizard[',
    '.c-batch-result[',
    '.c-table-wrapper[',
  ],
  'C_Attachments.css': ['.c-attachments[', '.c-file-preview-inline['],
  'C_ApprovalViewer.css': ['.c-approval-viewer[', '.c-approval-viewer__meta['],
  'C_NotificationInbox.css': ['.c-notification-inbox[', '.notification-item['],
  'C_TaskBoard.css': ['.c-task-board[', '.c-draggable-list['],
  'C_TaskPanel.css': [
    '.c-task-panel[',
    '.c-batch-result[',
    '.c-table-wrapper[',
  ],
  'C_FormModal.css': [
    // 弹窗壳使用原生 Card 分区样式；仍需完整发布操作栏和表单样式。
    '.c-action-bar[',
    '.c-form-actions[',
    '.w-e-text-container',
  ],
  'C_FormModal.base.css': [
    '.c-action-bar[',
    '.c-form-actions[',
    '.c-option-status',
  ],
  'C_Cron.css': [
    '.c-cron[',
    '.cron-field-editor[',
    '.cron-preview[',
    '.c-loading[',
    '--c-theme-primary:',
  ],
  'C_FormulaEditor.css': [
    '.c-formula[',
    '.formula-input__editor[',
    '.virtual-keyboard__key[',
    '.formula-preview[',
    '.variable-panel[',
    '.c-icon[',
    '--c-theme-primary:',
  ],
  'C_PageLoading.css': [
    '.c-page-loading[',
    '.c-page-loading__card[',
    '.c-page-loading__wave[',
  ],
  'C_Captcha.css': ['.c-icon['],
  'C_Guide.css': ['.c-icon['],
  'C_Login.css': [
    '.c-icon[',
    '.c-captcha-modern[',
    '.c-qrcode[',
    '.vue-puzzle-vcode',
  ],
}
for (const [styleEntry, selectors] of Object.entries(componentStyleContracts)) {
  const css = readPublishedStyle(distDir, styleEntry)
  const missingSelectors = selectors.filter(selector => !css.includes(selector))
  if (missingSelectors.length > 0) {
    console.error(
      `❌ ${styleEntry} 缺少内部组件样式: ${missingSelectors.join(', ')}`
    )
    process.exit(1)
  }
}
if (
  readPublishedStyle(distDir, 'C_FormModal.base.css').includes(
    '.w-e-text-container'
  )
) {
  throw new Error('Form modal base styles must exclude the rich-text editor')
}

const mapCss = fs.readFileSync(path.join(distDir, 'C_Map.css'), 'utf8')
const missingMapAssets = getRelativeCssAssets(mapCss)
  .map(asset => path.resolve(distDir, asset))
  .filter(filename => {
    const relativePath = path.relative(distDir, filename)
    const escapesDist =
      relativePath.startsWith('..') || path.isAbsolute(relativePath)
    return escapesDist || !fs.existsSync(filename)
  })
if (missingMapAssets.length > 0) {
  console.error(
    `❌ C_Map 样式引用了未发布资源:\n${missingMapAssets.join('\n')}`
  )
  process.exit(1)
}

if (Object.keys(packageJson.exports).some(key => key.startsWith('./_'))) {
  console.error('❌ 内部下划线入口不应出现在 package exports 中')
  process.exit(1)
}
if (
  ['js', 'cjs', 'd.ts', 'd.cts'].some(extension =>
    fs.existsSync(path.join(distDir, `_shared.${extension}`))
  )
) {
  console.error(
    '❌ Internal _shared modules must not be emitted as package entries'
  )
  process.exit(1)
}

const require = createRequire(import.meta.url)
// Use leaf components for Node runtime smoke tests. Browser-only editor CSS is
// intentionally validated by the bundler build, not imported by plain Node.
const esmDate = await import(
  pathToFileURL(path.join(distDir, 'C_Date.js')).href
)
const esmForm = await import(
  pathToFileURL(path.join(distDir, 'C_Form.js')).href
)
const esmEditor = await import(
  pathToFileURL(path.join(distDir, 'C_Editor.js')).href
)
const esmCaptcha = await import(
  pathToFileURL(path.join(distDir, 'C_Captcha.js')).href
)
const esmMap = await import(pathToFileURL(path.join(distDir, 'C_Map.js')).href)
const cjsTime = require(path.join(distDir, 'C_Time.cjs'))
const cjsTable = require(path.join(distDir, 'C_Table.cjs'))
const cjsMarkdown = require(path.join(distDir, 'C_Markdown.cjs'))
const esmRoot = await import(pathToFileURL(path.join(distDir, 'index.js')).href)
const cjsRoot = require(path.join(distDir, 'index.cjs'))
const esmConfig = await import(
  pathToFileURL(path.join(distDir, 'config.js')).href
)
const cjsConfig = require(path.join(distDir, 'config.cjs'))
for (const [config, namespace] of [
  [esmConfig, esmRoot],
  [cjsConfig, cjsRoot],
]) {
  assert.equal(config.COMPONENT_LOCALE_KEY, namespace.COMPONENT_LOCALE_KEY)
  assert.equal(config.COMPONENT_FEEDBACK_KEY, namespace.COMPONENT_FEEDBACK_KEY)
}

const checkRootInstallation = (namespace, format) => {
  assert.equal(
    typeof namespace.createHighlight,
    'function',
    `${format} root must export createHighlight`
  )
  const createApp = options => {
    const app = createSSRApp({ render: () => null })
    const hostIndex = { render: () => h('span', 'host-index') }
    const hostComponent = { render: () => h('span', 'host-component') }
    app.component('index', hostIndex)
    app.component('HostOnlyComponent', hostComponent)

    const originalWarn = console.warn
    const duplicateWarnings = []
    // app.component warns outside a component instance, so an app warnHandler
    // cannot observe installation warnings. Forward every warning unchanged.
    console.warn = (...args) => {
      const message = args.map(String).join(' ')
      if (
        /Component ".*" has already been registered in target app|Plugin has already been applied to target app/.test(
          message
        )
      ) {
        duplicateWarnings.push(message)
      }
      Reflect.apply(originalWarn, console, args)
    }
    try {
      app.use(namespace.default, options)
    } finally {
      console.warn = originalWarn
    }
    assert.deepEqual(
      duplicateWarnings,
      [],
      `${format} root must install without duplicate component/plugin registrations`
    )
    for (const name of componentNames) {
      assert.ok(namespace[name], `${format} root must export ${name}`)
      assert.equal(
        app.component(name),
        namespace[name],
        `${format} root must register ${name} under its public component name`
      )
    }
    assert.equal(
      app.component('index'),
      hostIndex,
      `${format} installation must preserve the host's index component`
    )
    assert.equal(
      app.component('HostOnlyComponent'),
      hostComponent,
      `${format} installation must preserve other host components`
    )
    return app
  }
  const getRegistry = app =>
    app.runWithContext(() => inject(namespace.FORM_RENDERER_REGISTRY_KEY))
  const first = getRegistry(createApp())
  const second = getRegistry(createApp())
  assert.ok(first, `${format} root must provide a renderer registry`)
  assert.ok(second, `${format} root must provide a renderer registry`)
  assert.notEqual(first, second, `${format} apps must own separate registries`)
  first.register('input', () => h('span', 'first-app'))
  assert.equal(
    second.get('input'),
    undefined,
    `${format} registration must stay in its owning application`
  )

  const shared = namespace.createFormRendererRegistry()
  const sharedAppA = createApp({ formRenderers: shared })
  const sharedAppB = createApp({ formRenderers: shared })
  assert.equal(getRegistry(sharedAppA), shared)
  assert.equal(getRegistry(sharedAppB), shared)
}

checkRootInstallation(esmRoot, 'ESM')
checkRootInstallation(cjsRoot, 'CJS')

if (
  !esmDate.C_Date ||
  !esmForm.C_Form ||
  !esmEditor.C_Editor ||
  !esmCaptcha.C_Captcha ||
  !esmMap.C_Map ||
  !cjsTime.C_Time ||
  !cjsTable.C_Table ||
  !cjsMarkdown.C_Markdown ||
  !esmRoot.C_Table ||
  !esmRoot.C_Form ||
  !cjsRoot.C_Table ||
  !cjsRoot.C_Form
) {
  console.error('❌ ESM/CJS 消费冒烟测试失败')
  process.exit(1)
}

const captchaHtml = await renderToString(
  createSSRApp({ render: () => h(esmCaptcha.C_Captcha) })
)
if (
  !captchaHtml.includes('<button') ||
  !captchaHtml.includes('aria-label=') ||
  !captchaHtml.includes('<svg') ||
  !captchaHtml.includes('captcha-default') ||
  captchaHtml.includes('🧩') ||
  captchaHtml.includes('vue3-puzzle-vcode')
) {
  console.error('❌ Captcha SSR/accessibility consumer smoke test failed')
  process.exit(1)
}

const mapHtml = await renderToString(
  createSSRApp({ render: () => h(esmMap.C_Map) })
)
if (
  !mapHtml.includes('role="region"') ||
  !mapHtml.includes('aria-label="地图"') ||
  !mapHtml.includes('aria-busy="true"') ||
  !mapHtml.includes('role="status"')
) {
  console.error('❌ Map SSR/accessibility consumer smoke test failed')
  process.exit(1)
}

const styleConsumer = await checkSharedStyleConsumer(root)
console.log(
  `✅ Published CSS dependency consumer: ${styleConsumer.components} entries, ${styleConsumer.relativeAssets} local assets.`
)
console.log(
  `✅ ${componentNames.length} component JS / CJS entries and ${reachableDeclarations} reachable declarations are valid.`
)
