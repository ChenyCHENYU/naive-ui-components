/**
 * 构建后自动更新 package.json 的 exports 映射
 * 使用 Node.js subpath patterns（通配符 *）统一匹配所有 C_ 组件
 * 无需逐个枚举 — 新增组件自动被覆盖
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { SHARED_TOKENS_FILE } from './build/published-style.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const distDir = path.resolve(__dirname, '../dist')
const pkgPath = path.resolve(__dirname, '../package.json')

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))

// 统计组件数量（仅用于日志）
const componentNames = fs
  .readdirSync(distDir)
  .filter(f => /^C_[A-Za-z]+\.js$/.test(f))
  .map(f => f.replace('.js', ''))
  .sort()

const scriptEntry = name => ({
  import: {
    types: `./dist/${name}.d.ts`,
    default: `./dist/${name}.js`,
  },
  require: {
    types: `./dist/${name}.d.cts`,
    default: `./dist/${name}.cjs`,
  },
})

// 使用 subpath patterns —— 一条通配规则覆盖所有 C_* 组件
pkg.exports = {
  '.': scriptEntry('index'),
  './config': scriptEntry('config'),
  './data': scriptEntry('data'),
  './workflows': scriptEntry('workflows'),
  './style.css': './dist/style.css',
  './resolver': scriptEntry('resolver'),
  './C_*': scriptEntry('C_*'),
  './C_*/style.css': './dist/C_*.css',
  './C_Form/base.css': './dist/C_Form.base.css',
  './C_Form/full.css': './dist/C_Form.css',
  './C_FormModal/base.css': './dist/C_FormModal.base.css',
  './C_Table/base.css': './dist/C_Table.base.css',
  './C_Table/full.css': './dist/C_Table.css',
}

pkg.sideEffects = [
  'dist/style.css',
  `dist/${SHARED_TOKENS_FILE}`,
  'dist/C_*.css',
  'dist/C_*.base.css',
]

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
console.log(
  `✅ Updated package.json exports: ${componentNames.length} components (wildcard pattern) + main entry + style.css`
)
