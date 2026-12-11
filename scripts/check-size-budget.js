import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPublishedStyle } from './build/published-style.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(root, 'dist')

const budgets = {
  // 组件自身的 scoped 工具类与图标随包发布，免除宿主生成约束。
  // 0.14 的两个完整编辑工作区增加约 20 KB；预算仍约束全部组件及供应商样式。
  // 0.21.1 恢复先前丢失的 Markdown 六套主题，增加约 55 KiB。
  // 0.32 的独立建议输入和选择面板状态增加少量样式，保留约 5 KiB 余量。
  // 0.36 补齐并隔离流程 SDK 必需的定位样式，增加约 5.3 KiB。
  // 0.37 公共变量优先/私有主题兜底的显式 CSS 增加约 26 KiB。
  // 0.42 的拖拽焦点与读屏样式使全量样式达到 728.3 KiB。
  // 活动行和排班区间状态使全量样式达到 730.3 KiB。
  // 搜索历史焦点、分隔器和排序拖拽提示的全量样式超出旧上限 518 B。
  // Element Plus edition includes the owned table/tree rendering styles. Gzip
  // entry and first-open limits are checked separately against browser bundles.
  'style.css': { min: 430 * 1024, max: 765 * 1024 },
  'C_Form.base.css': { min: 20 * 1024, max: 45 * 1024 },
  'C_Form.css': { min: 80 * 1024, max: 120 * 1024 },
  // 0.40 的 inline 模式字面量产生两条 scoped 工具类，闭包实增 84 B；保留 1 KiB 有界余量。
  // 总数对齐和窄容器折行需要独立作用域的分页样式。
  'C_Table.base.css': { min: 30 * 1024, max: 77 * 1024 },
  'C_Table.css': { min: 90 * 1024, max: 154 * 1024 },
}

const walk = directory =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(filename) : [filename]
  })

const failures = []
for (const [relativePath, { min, max }] of Object.entries(budgets)) {
  const filename = path.join(distDir, relativePath)
  if (!fs.existsSync(filename)) {
    failures.push(`${relativePath}: missing`)
    continue
  }
  // 单组件约束完整可用 CSS 闭包；总包预算下方仍按原口径计入每份物理文件。
  const size = Buffer.byteLength(readPublishedStyle(distDir, relativePath))
  if (size < min || size > max) {
    failures.push(
      `${relativePath}: ${(size / 1024).toFixed(1)} KB outside ${(min / 1024).toFixed(1)}-${(max / 1024).toFixed(1)} KB`
    )
  }
}

const files = walk(distDir)
// SheetJS 从外部 CDN 依赖改为随包分发；单列原版运行时，主库预算保持不变。
const sheetJsFiles = files.filter(filename =>
  /^xlsx\d*\.(?:js|cjs)$/.test(path.basename(filename))
)
const sheetJsSize = sheetJsFiles.reduce(
  (sum, filename) => sum + fs.statSync(filename).size,
  0
)
if (sheetJsFiles.length !== 2 || sheetJsSize > 1024 * 1024) {
  failures.push(
    `SheetJS chunks: expected ESM/CJS within 1 MiB, found ${sheetJsFiles.length} files / ${sheetJsSize} bytes`
  )
}
const totalSize = files.reduce(
  (sum, filename) => sum + fs.statSync(filename).size,
  0
)
// 0.20 目录面包屑与 0.21 双格式状态保护/文案/配置入口各保留 48 KiB；
// 独立入口仍受单独的首屏 gzip 预算约束，不能用总预算掩盖懒加载回退。
// 两个发布 CSS 入口恢复约 109 KiB 主题样式，另留序列化保护代码的有限空间。
// 0.31.4 的交互修复与 Node 20 入口兼容使双格式产物增加约 3 KiB。
// 0.32 新增远程候选、建议输入与实体选择工作流及声明约 91 KiB，新增限额 100 KiB。
// 0.33 的树路径/字段设置/分组编辑增加约 75 KiB 双格式运行时与声明；只调整物理产物总量。
// 0.34 的节点状态和组织图增加约 22 KiB 双格式产物；消耗既有余量后追加 16 KiB。
// 0.36 人员选择、端口/分支校验、声明和流程基础 CSS 共约 96.1 KiB，追加 100 KiB。
// 每个公开入口的首屏/按需加载预算保持不变，由 check:consumer-size 独立约束。
// 0.37 相对官方 0.36.0 增加约 118.7 KiB（CSS 约 69.2 KiB）；消耗既有余量并追加 116 KiB。
// 0.37.2 缩列展示、右区投影和偏好范围隔离相对官方 0.37.1 净增 8416 B；
// 消耗原余量 554 B 后追加 8 KiB。表格基础样式闭包仅增加 424 B，限额追加 1 KiB；
// 首屏/按需 gzip、懒加载和性能限额保持不变。
// 0.38 扁平色板配置、原生映射与遗漏区域的语义样式相对官方 0.37.2 增加约 11.8 KiB；
// 仅为双格式物理产物追加 16 KiB，原有 CSS 闭包及首屏/按需加载限额保持不变。
// 0.40 常显录入、会话保护、按需候选渲染和菜单边界相对官方 0.39.0 增加 8625 B；
// 消耗既有余量后，为 ESM/CJS、声明与物理 CSS 追加 8 KiB。首屏/首开预算保持不变。
// 0.40.2 为异步选项所有权修复与默认文案国际化追加 3 KiB 物理产物空间；
// 最终测量超出旧总量 2064 B，组件首屏/首开及 CSS 限额均保持原值。
// 0.40.3 的请求/日历会话保护、键盘边界和上传局部文案追加 6 KiB 双格式空间；
// 组件首屏/首开与 CSS 限额保持不变，上传文案不进入无关入口。
// 0.40.4 的逐组件边界修复、组件私有语言词表及公开类型较 0.40.3 增加 32,226 B；
// 总物理产物按实测追加 32 KiB，组件首屏/首开和全部 CSS 闭包限额保持原值。
// 下拉表格的键盘选择、本地来源、搜索适配和树选项声明相对 0.40.5 增加约 18.4 KiB。
// 按超出旧总量的实测值补 18 KiB 物理产物预算，首屏、首开和 CSS 限额维持原值。
// 新增 13 个按需入口及双格式声明。共用的表格、预览、消息和拖拽样式通过相对引入复用。
// 审批查看器新增双格式入口、类型及独立样式，实测总包超出旧上限 21,079 B。
// 为物理产物留 22 KiB，审批入口单独约束首屏 JS 和 CSS，其他入口预算不变。
// 后台任务面板、主题桥接和编辑会话保护的双格式产物实测超出旧上限 31,244 B，补 32 KiB。
// 导出范围、页签查询和关联回填的双格式产物实测超出旧上限 17,116 B，补 18 KiB。
// 状态边界修复、类型声明和列设置懒加载使双格式产物超出旧上限约 7 KiB，留 8 KiB。
// 操作防连点及双格式声明实测超出原总量约 1 KiB，补 2 KiB。
// 上传、选项索引及任务生命周期修复的双格式产物超出上限 4,973 B，补 5 KiB。
// 0.42 的键盘调序与排班索引超出上一预算 5,216 B，补 6 KiB。
// 分栏手柄的滚动与过渡修复为双格式物理产物补 3 KiB。
// 活动行、键盘页签、候选筛选和区间排班增加约 14.7 KiB，补 15 KiB。
// 各组件的 CSS 闭包和 gzip 入口继续使用独立限额。
// 0.43.1 的编辑器和操作配色增加约 6.1 KiB 双格式产物，追加 7 KiB。
// 小号操作栏的局部主题使物理产物超出原上限 576 B，追加 1 KiB。
// 每个入口的 gzip、懒加载和 CSS 限额维持原值。
// 0.43.3 分离原生按钮和业务按钮主题，补充 1 KiB 双格式产物余量。
// 数字分页与其声明、折行样式合计超出物理产物上限 969 B，追加 1 KiB。
// 无界面工作流拆分后的 ESM、CJS 与类型声明物理产物合计净增 6,523 B，使用既有余量并追加 6 KiB。
// 单元格编辑列宽与搜索静态面板的双格式产物相对 0.43.6 净增 1,707 B，追加 2 KiB。
// 紧凑搜索的间距与字号净增 1,319 B，使用既有余量并补 1 KiB 物理产物空间。
// 折叠控件与 Excel Worker 的双格式产物实测超出原上限 7,736 B，补 8 KiB。
// Worker 复用 SheetJS，另受消费构建的独立下载体积上限约束。
// Excel 行列分页及异步操作保护实测超出物理总量上限 6,486 B，补 7 KiB。
// 各公开入口的首屏、首开及 CSS 闭包预算仍分别校验。
// The separate Element Plus package includes both formats and first-party
// renderer code. Initial transfer is governed by check-consumer-size.
const totalLimit = 5 * 1024 * 1024 + 610 * 1024
if (totalSize - sheetJsSize > totalLimit) {
  failures.push(
    `dist excluding reviewed SheetJS: ${totalSize - sheetJsSize} bytes > ${totalLimit} bytes`
  )
}

const sourceMaps = files.filter(filename => filename.endsWith('.map'))
if (sourceMaps.length > 0) {
  failures.push(`source maps must not be published: ${sourceMaps.length} found`)
}

if (failures.length > 0) {
  console.error(`Package size budget failed:\n${failures.join('\n')}`)
  process.exit(1)
}

console.log(
  `Package size budget passed: ${files.length} files, ${(totalSize / 1024 / 1024).toFixed(2)} MB.`
)
