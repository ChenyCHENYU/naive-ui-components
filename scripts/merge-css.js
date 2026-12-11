/**
 * 合并 CSS：将所有 SFC scoped 样式 + 全局 SCSS 编译产物合并为 dist/style.css
 * 同时保留每个组件的独立 CSS 文件（去 hash 重命名），支持按需导入
 *
 * 构建流程：tsdown → sass CLI → merge-css.js
 *
 * 最终产物:
 *   dist/style.css          — 全量样式（一行导入全部）
 *   dist/shared-tokens.css  — 按需样式共用的主题变量
 *   dist/C_Table.css         — 组件独立样式（按需导入）
 *   dist/C_Form.css          — ...
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getRelativeCssAssets, LEAFLET_IMAGE_FILES } from './leaflet-assets.js'
import { assertComponentStyleBoundary } from './build/style-boundary.js'
import { readVendorStyles } from './build/vendor-style-boundary.js'
import {
  createComponentStyleEntry,
  SHARED_TOKENS_FILE,
} from './build/published-style.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const distDir = path.resolve(__dirname, '../dist')
const componentsDir = path.resolve(__dirname, '../src/components')
const componentNames = fs
  .readdirSync(componentsDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name.startsWith('C_'))
  .map(entry => entry.name)
  .sort()
const stableCssEntries = new Set([
  SHARED_TOKENS_FILE,
  ...componentNames.flatMap(componentName => [
    `${componentName}.css`,
    `${componentName}.base.css`,
    `${componentName}.full.css`,
  ]),
])

// 1. 使用构建器记录的源模块归属，chunk 名称变化不会丢失组件样式。
const styleManifestFile = path.join(distDir, 'component-styles.json')
const originalCssFiles = fs
  .readdirSync(distDir)
  .filter(
    filename =>
      filename.endsWith('.css') &&
      filename !== 'global-scss.css' &&
      filename !== 'style.css' &&
      !stableCssEntries.has(filename)
  )
  .sort()
if (originalCssFiles.length === 0) {
  const intermediateGlobalStyle = path.join(distDir, 'global-scss.css')
  if (fs.existsSync(intermediateGlobalStyle)) {
    fs.unlinkSync(intermediateGlobalStyle)
  }
  console.log(
    'No fresh bundled CSS chunks found; kept the finalized dist entries unchanged.'
  )
  process.exit(0)
}
if (!fs.existsSync(styleManifestFile)) {
  throw new Error(
    'Missing compiled component style manifest; rebuild before merging CSS'
  )
}
const componentCssSources = new Map(
  Object.entries(JSON.parse(fs.readFileSync(styleManifestFile, 'utf8')))
)
for (const componentName of componentCssSources.keys()) {
  if (!componentNames.includes(componentName))
    throw new Error(`Unknown component style owner: ${componentName}`)
}
for (const [componentName, css] of componentCssSources) {
  assertComponentStyleBoundary(css, componentName)
}

const vendorStyles = {
  C_Captcha: ['vue3-puzzle-vcode/dist/main.css'],
  C_Code: ['highlight.js/styles/github.css'],
  C_Editor: ['@wangeditor-next/editor/dist/css/style.css'],
  C_Guide: ['driver.js/dist/driver.css'],
  C_ImageCropper: ['vue-cropper/dist/index.css'],
  C_Map: ['leaflet/dist/leaflet.css'],
  C_Markdown: ['md-editor-v3/lib/style.css'],
  C_VideoPlayer: ['xgplayer/dist/index.min.css'],
  C_WorkFlow: ['@vue-flow/core/dist/style.css'],
}
const fullStyleDependencies = {
  C_ActionBar: ['C_Icon'],
  C_AudioPlayer: ['C_Icon'],
  C_Breadcrumb: ['C_Icon'],
  C_Chat: ['C_Icon', 'C_Loading'],
  C_Code: ['C_Icon', 'C_Loading'],
  C_CollapsePanel: ['C_Icon'],
  C_ContextMenu: ['C_Icon'],
  C_Cron: ['C_Icon', 'C_Loading'],
  C_FormulaEditor: ['C_Icon'],
  C_Captcha: ['C_Icon'],
  C_Form: ['C_Editor', 'C_Select', 'C_AutoComplete'],
  C_FormSearch: ['C_Select', 'C_AutoComplete'],
  C_FormModal: ['C_Form', 'C_ActionBar'],
  C_DataPicker: ['C_Table', 'C_Tree'],
  C_UserPicker: ['C_DataPicker'],
  C_Attachments: ['C_Icon', 'C_FilePreview', 'C_Select'],
  C_ImportWizard: ['C_BatchResult', 'C_Select'],
  C_FilterBuilder: ['C_Select'],
  C_BatchResult: ['C_Table', 'C_Select'],
  C_Map: ['C_Loading'],
  C_NotificationCenter: ['C_Loading'],
  C_RelationshipExplorer: ['C_Select'],
  C_VideoPlayer: ['C_Loading'],
  C_Guide: ['C_Icon'],
  C_Language: ['C_Icon'],
  C_Login: ['C_Icon', 'C_Captcha', 'C_QRCode'],
  C_NotificationInbox: ['C_Icon', 'C_NotificationCenter'],
  C_Table: ['C_Icon', 'C_ActionBar', 'C_Form', 'C_Loading'],
  C_TagsView: ['C_Icon'],
  C_TaskBoard: ['C_Draggable'],
  C_TaskPanel: ['C_BatchResult'],
  C_Theme: ['C_Icon'],
  C_Timeline: ['C_Icon'],
  C_Transfer: ['C_Icon'],
  C_WaterFall: ['C_Loading'],
  C_WorkFlow: ['C_Icon', 'C_UserPicker', 'C_Select'],
}
const baseStyleDependencies = {
  ...fullStyleDependencies,
  C_Form: ['C_Select', 'C_AutoComplete'],
  C_Table: ['C_Icon', 'C_ActionBar', 'C_Form', 'C_Loading'],
}
const vendorStyleCache = new Map()
const readVendorStyle = packagePath => {
  if (vendorStyleCache.has(packagePath))
    return vendorStyleCache.get(packagePath)
  const filename = path.resolve(__dirname, '../node_modules', packagePath)
  if (!fs.existsSync(filename)) {
    throw new Error(`Missing vendor style: ${packagePath}`)
  }
  const css = readVendorStyles(filename, packagePath)
  vendorStyleCache.set(packagePath, css)
  return css
}

const leafletImageDir = path.resolve(
  __dirname,
  '../node_modules/leaflet/dist/images'
)
const outputImageDir = path.join(distDir, 'images')
fs.mkdirSync(outputImageDir, { recursive: true })
const leafletCss = readVendorStyle('leaflet/dist/leaflet.css')
const untrackedLeafletAssets = getRelativeCssAssets(leafletCss)
  .filter(asset => asset.startsWith('images/'))
  .map(asset => path.basename(asset))
  .filter(filename => !LEAFLET_IMAGE_FILES.includes(filename))
if (untrackedLeafletAssets.length > 0) {
  throw new Error(
    `Untracked Leaflet assets: ${[...new Set(untrackedLeafletAssets)].join(', ')}`
  )
}
for (const filename of LEAFLET_IMAGE_FILES) {
  fs.copyFileSync(
    path.join(leafletImageDir, filename),
    path.join(outputImageDir, filename)
  )
}
const resolveComponentStyles = (
  componentName,
  dependencies = fullStyleDependencies,
  visited = new Set()
) => {
  if (visited.has(componentName)) return []
  visited.add(componentName)
  const parts = []
  for (const dependency of dependencies[componentName] || []) {
    parts.push(...resolveComponentStyles(dependency, dependencies, visited))
  }
  for (const vendorStyle of vendorStyles[componentName] || []) {
    parts.push(readVendorStyle(vendorStyle))
  }
  const ownStyle = componentCssSources.get(componentName)
  if (ownStyle) parts.push(ownStyle)
  return parts
}

// 2. 独立入口共享 tokens。全量入口仍内联，支持单文件加载。
const globalScssFile = path.join(distDir, 'global-scss.css')
const globalScss = fs.readFileSync(globalScssFile, 'utf-8')
fs.writeFileSync(path.join(distDir, SHARED_TOKENS_FILE), globalScss)

// 3. 所有公共组件均保留稳定 CSS 入口，包括没有专属样式的组件。
for (const componentName of componentNames) {
  const content = createComponentStyleEntry(componentName, visited =>
    resolveComponentStyles(componentName, fullStyleDependencies, visited)
  )
  fs.writeFileSync(path.join(distDir, `${componentName}.css`), content)
}

// Form and Table historically bundle transitive editor styles. Keep that
// compatible entry, while exposing a smaller opt-in entry for consumers that
// render custom fields/editors and already own those styles.
for (const componentName of ['C_Form', 'C_Table']) {
  const baseContent = [
    `@import "./${SHARED_TOKENS_FILE}";`,
    ...resolveComponentStyles(componentName, baseStyleDependencies),
  ]
    .filter(Boolean)
    .join('\n')
  fs.writeFileSync(path.join(distDir, `${componentName}.base.css`), baseContent)
  const staleFullEntry = path.join(distDir, `${componentName}.full.css`)
  if (fs.existsSync(staleFullEntry)) fs.unlinkSync(staleFullEntry)
}
// 弹窗基础入口直接复用表单基础样式，避免再内联一份表单规则。
fs.writeFileSync(
  path.join(distDir, 'C_FormModal.base.css'),
  createComponentStyleEntry(
    'C_FormModal',
    visited =>
      resolveComponentStyles('C_FormModal', fullStyleDependencies, visited),
    {
      imports: ['C_Form.base.css', 'C_ActionBar.css'],
      external: ['C_Form', 'C_ActionBar'],
    }
  )
)

// 4. 合并全量：全局变量/样式在前，SFC scoped 在后
const parts = []
if (globalScss) {
  parts.push(`/* ========== Global SCSS Styles ========== */`)
  parts.push(globalScss)
}
const globalVendorStyles = [...new Set(Object.values(vendorStyles).flat())]
if (globalVendorStyles.length > 0) {
  parts.push(`\n/* ========== Vendor Component Styles ========== */`)
  globalVendorStyles.forEach(vendorStyle => {
    parts.push(readVendorStyle(vendorStyle))
  })
}
if (componentCssSources.size > 0) {
  parts.push(`\n/* ========== SFC Scoped Styles ========== */`)
  for (const [componentName, content] of componentCssSources) {
    parts.push(`\n/* --- ${componentName} --- */`)
    parts.push(content)
  }
}

const merged = parts.join('\n')
const outFile = path.join(distDir, 'style.css')
fs.writeFileSync(outFile, merged)

// 5. 清理中间的 hash 文件（保留无 hash 的独立 CSS 和全量 style.css）
fs.unlinkSync(globalScssFile)
fs.unlinkSync(styleManifestFile)
for (const filename of originalCssFiles) {
  const file = path.join(distDir, filename)
  if (fs.existsSync(file)) fs.unlinkSync(file)
}

const sizeKB = (Buffer.byteLength(merged) / 1024).toFixed(1)
console.log(
  `✅ Merged ${componentCssSources.size} SFC CSS + vendor/global styles → dist/style.css (${sizeKB} KB)`
)
console.log(
  `✅ Generated ${componentNames.length} stable component CSS entries for on-demand import`
)
