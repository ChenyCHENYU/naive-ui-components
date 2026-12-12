import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workflowHelpers = [
  'defineActions',
  'createLocalDataPickerSource',
  'defineFormConfig',
  'defineFormOptions',
  'serializeSearch',
  'useFormModalEditor',
]
const formModalProps =
  "{ options: [{ prop: 'title', type: 'input' }], editor: { visible: ref(false), title: ref('Edit'), loading: ref(false), mode: ref('edit'), model: ref({ title: '' }), close() {}, submit() {} } }"
const tableModule = /\/C_Table\d+\.js$/
const treeModule = /\/C_Tree\d+\.js$/
// ElSelect shares useProps with ElSelectV2. Only its virtual renderer and the date codec belong behind explicit use.
const pickerDeferredControls =
  /\/(?:date-fns\/(?:parse|format)\.js|element-plus\/(?:es|lib)\/components\/select-v2\/src\/useSelect\.m?js)$/
const pickerOpens = [
  {
    modules: [tableModule],
    budget: 84 * 1024,
    forbidden: [pickerDeferredControls, treeModule],
  },
  {
    label: 'first-open with navigation',
    modules: [tableModule, treeModule],
    budget: 103 * 1024,
    forbidden: [pickerDeferredControls],
  },
]
const cases = [
  ...['workflows', 'index'].map(component => ({
    name: `${component} helpers`,
    component,
    helpers: workflowHelpers,
    budget: 16 * 1024,
    cssBudget: 0,
    forbiddenComponents:
      /(?:\/(?:C_[^/]+|fieldRenderers|formModal)\.js$|\/element-plus\/(?:es|lib)\/components\/(?:dialog|table|tree)\/)/,
  })),
  {
    name: 'C_Breadcrumb',
    component: 'C_Breadcrumb',
    css: 'C_Breadcrumb.css',
    props: "{ items: [{ key: '/home', label: 'Home' }] }",
    budget: 85 * 1024,
  },
  {
    name: 'C_Tree',
    component: 'C_Tree',
    css: 'C_Tree.css',
    props: "{ data: [{ id: 0, name: 'Team' }], mode: 'org' }",
    budget: 135 * 1024,
    cssBudget: 3 * 1024,
    forbiddenComponents: /\/C_OrgChart\d*\.js$/,
  },
  {
    name: 'C_OrgChart',
    component: 'C_OrgChart',
    css: 'C_OrgChart.css',
    props: "{ data: { id: 0, label: 'Company' } }",
    budget: 45 * 1024,
    cssBudget: 3 * 1024,
    forbiddenComponents: /\/C_Tree\d*\.js$/,
  },
  {
    name: 'C_Steps',
    component: 'C_Steps',
    css: 'C_Steps.css',
    props: "{ steps: [{ title: 'Draft' }, { title: 'Review' }] }",
    budget: 45 * 1024,
    forbiddenComponents: /\/C_Icon\d*\.js$/,
  },
  {
    name: 'C_Form/base',
    component: 'C_Form',
    css: 'C_Form.base.css',
    props:
      "{ modelValue: { name: '' }, options: [{ type: 'input', prop: 'name', label: 'Name' }] }",
    budget: 200 * 1024,
    lazyFields: true,
  },
  {
    name: 'C_Table/base',
    component: 'C_Table',
    css: 'C_Table.base.css',
    props:
      "{ data: [{ id: 1, name: 'A' }], columns: [{ key: 'name', title: 'Name' }] }",
    // The responsive toolbar configuration and entry boundary add under 2 KiB.
    budget: 252 * 1024,
    lazyFields: true,
    forbiddenComponents: /\/(?:ExportMenu|ColumnSettingsDrawer)\d*\.js$/,
  },
  {
    name: 'C_Select',
    component: 'C_Select',
    css: 'C_Select.css',
    props:
      "{ multiple: true, modelValue: [1], options: [{ value: 1, label: 'A' }] }",
    budget: 120 * 1024,
  },
  {
    name: 'C_AutoComplete',
    component: 'C_AutoComplete',
    css: 'C_AutoComplete.css',
    props: "{ modelValue: '', options: ['Ship as planned'] }",
    budget: 120 * 1024,
  },
  {
    name: 'C_FormSearch',
    component: 'C_FormSearch',
    css: 'C_FormSearch.css',
    props:
      "{ modelValue: { name: '' }, formItemList: [{ type: 'input', prop: 'name', label: 'Name' }] }",
    budget: 165 * 1024,
    lazyFields: true,
  },
  {
    name: 'C_ActionBar',
    component: 'C_ActionBar',
    css: 'C_ActionBar.css',
    props: "{ actions: [{ key: 'save', label: 'Save', onClick: () => {} }] }",
    budget: 97 * 1024,
    opens: [{ modules: [/\/C_Icon\d*\.js$/], budget: 12 * 1024 }],
    forbiddenComponents: /\/(?:ActionOverflow|C_Icon)\d*\.js$/,
  },
  {
    name: 'C_DataPicker',
    component: 'C_DataPicker',
    css: 'C_DataPicker.css',
    props:
      "{ columns: [{ key: 'id', title: 'ID' }], source: { rowKey: 'id', label: row => String(row.id), request: async () => ({ rows: [], total: 0 }) } }",
    budget: 165 * 1024,
    cssBudget: 15 * 1024,
    opens: pickerOpens,
  },
  {
    name: 'C_FormModal',
    component: 'C_FormModal',
    css: 'C_FormModal.css',
    props: formModalProps,
    budget: 215 * 1024,
    cssBudget: 17 * 1024,
  },
  {
    name: 'C_FormModal base',
    component: 'C_FormModal',
    css: 'C_FormModal.base.css',
    props: formModalProps,
    budget: 215 * 1024,
    cssBudget: 8 * 1024,
  },
  {
    name: 'C_UserPicker',
    component: 'C_UserPicker',
    css: 'C_UserPicker.css',
    props:
      "{ source: { rowKey: 'id', label: row => row.name, request: async () => ({ rows: [], total: 0 }) } }",
    budget: 170 * 1024,
    cssBudget: 13 * 1024,
    opens: pickerOpens,
    forbiddenComponents: /\/(?:C_WorkFlow|C_AntV)\d*\.js$/,
  },
  {
    name: 'C_ImportWizard',
    component: 'C_ImportWizard',
    css: 'C_ImportWizard.css',
    props:
      "{ fields: [], adapter: { read: async () => [], preview: async () => ({ plan: '', rowCount: 0 }), commit: async () => [] } }",
    budget: 150 * 1024,
    cssBudget: 12 * 1024,
    opens: [{ modules: [/\/C_BatchResult\d+\.js$/], budget: 115 * 1024 }],
    forbiddenComponents: /\/(?:C_BatchResult|C_Table)\d*\.js$/,
  },
  {
    name: 'C_Attachments',
    component: 'C_Attachments',
    css: 'C_Attachments.css',
    props: '{ items: [] }',
    budget: 120 * 1024,
    cssBudget: 9 * 1024,
    opens: [{ modules: [/\/C_FilePreview\d+\.js$/], budget: 58 * 1024 }],
    forbiddenComponents: /\/C_FilePreview\d*\.js$/,
    // Worker bytes are fetched for Excel, independently of the preview shell.
    excelWorkerBudget: 175 * 1024,
  },
  {
    name: 'C_AntV',
    component: 'C_AntV',
    css: 'C_AntV.css',
    props: "{ type: 'er', readonly: true }",
    budget: 90 * 1024,
    // SDK 绘图运行时约 282 KiB；只延后布局加载，不把总下载量说成首段体积。
    opens: [{ modules: [/\/ER\d*\.js$/], budget: 295 * 1024 }],
    forbiddenComponents: /\/(?:C_WorkFlow|C_UserPicker|C_Table)\d*\.js$/,
  },
  {
    name: 'C_WorkFlow',
    component: 'C_WorkFlow',
    css: 'C_WorkFlow.css',
    props: '{ readonly: true }',
    budget: 165 * 1024,
    cssBudget: 20 * 1024,
    forbiddenComponents:
      /\/(?:C_UserPicker|C_DataPicker|C_Table|C_AntV)\d*\.js$/,
  },
  {
    name: 'C_ApprovalViewer',
    component: 'C_ApprovalViewer',
    css: 'C_ApprovalViewer.css',
    props:
      "{ businessKey: 'order-1', source: { listInstances: async () => [], getInstance: async () => { throw new Error('Not found') } } }",
    budget: 92 * 1024,
    cssBudget: 2 * 1024,
    forbiddenComponents:
      /(?:\/(?:C_WorkFlow|C_UserPicker|C_DataPicker|C_Table|C_AntV)\d*\.js$|\/node_modules\/@vue-flow\/core\/)/,
  },
  {
    name: 'C_TaskPanel',
    component: 'C_TaskPanel',
    css: 'C_TaskPanel.css',
    props:
      "{ tasks: [{ key: 'export-1', title: 'Export', status: 'running' }] }",
    budget: 78 * 1024,
    cssBudget: 11 * 1024,
    // The detail view owns the deferred table, selector and pagination dependencies.
    opens: [{ modules: [/\/C_BatchResult\d+\.js$/], budget: 185 * 1024 }],
    forbiddenComponents: /\/(?:C_BatchResult|C_Table)\d*\.js$/,
  },
]

// Measure initial transfer and, where specified, the first deferred interaction.
const forbiddenInitial =
  /(?:node_modules\/(?:@wangeditor[^/]*|@wangeditor-next|xlsx|html2canvas|print-js|mammoth)\/|\/(?:C_Editor\d*\.(?:js|vue)|xlsx\d*\.(?:js|cjs))$)/
const deferredElementFields =
  /\/element-plus\/(?:es|lib)\/components\/(?:autocomplete|date-picker|time-picker|slider|rate|cascader|tree-select|color-picker|upload)\//

function visitStaticImports(byName, seen, filename) {
  const chunk = byName.get(filename)
  if (!chunk || seen.has(filename)) return
  seen.add(filename)
  chunk.imports.forEach(name => visitStaticImports(byName, seen, name))
}

function deferredChunks(byName, initial, module) {
  const hasModule = name =>
    Object.keys(byName.get(name).modules).some(id =>
      module.test(id.replaceAll('\\', '/'))
    )
  if ([...initial].some(hasModule)) return null

  const firstOpen = new Set()
  for (const name of initial) {
    for (const imported of byName.get(name).dynamicImports) {
      const reachable = new Set(initial)
      visitStaticImports(byName, reachable, imported)
      const extra = [...reachable].filter(name => !initial.has(name))
      if (extra.some(hasModule)) extra.forEach(name => firstOpen.add(name))
    }
  }
  return firstOpen.size ? firstOpen : null
}

const failures = []
for (const scenario of cases) {
  const entry = `virtual:consumer-size-${scenario.component}`
  const componentPath = path.join(root, 'dist', `${scenario.component}.js`)
  const source = scenario.helpers
    ? `import { ${scenario.helpers.join(', ')} } from ${JSON.stringify(componentPath)};
      globalThis.consumerHelpers = [${scenario.helpers.join(', ')}];`
    : `import { createApp, h, ref } from 'vue';
      import { ${scenario.component} } from ${JSON.stringify(componentPath)};
      import ${JSON.stringify(path.join(root, 'dist', scenario.css))};
      createApp({ render: () => h(${scenario.component}, ${scenario.props}) }).mount('#app');`
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'consumer-size-entry',
        resolveId: id => (id === entry ? `\0${entry}` : undefined),
        load: id => (id === `\0${entry}` ? source : undefined),
      },
    ],
    build: {
      target: 'es2022',
      write: false,
      emptyOutDir: false,
      reportCompressedSize: false,
      rolldownOptions: { input: entry, output: { format: 'es' } },
    },
  })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap(
    output => output.output
  )
  const chunks = outputs.filter(output => output.type === 'chunk')
  const byName = new Map(chunks.map(chunk => [chunk.fileName, chunk]))
  const initial = new Set()
  chunks
    .filter(chunk => chunk.isEntry)
    .forEach(chunk => visitStaticImports(byName, initial, chunk.fileName))
  const initialChunks = chunks.filter(chunk => initial.has(chunk.fileName))
  const gzipBytes = initialChunks.reduce(
    (sum, chunk) => sum + gzipSync(chunk.code).length,
    0
  )
  const eagerHeavyModules = initialChunks
    .flatMap(chunk => Object.keys(chunk.modules))
    .map(filename => filename.replaceAll('\\', '/'))
    .filter(
      filename =>
        /\/node_modules\/naive-ui\//.test(filename) ||
        forbiddenInitial.test(filename) ||
        scenario.forbiddenComponents?.test(filename) ||
        (scenario.lazyFields && deferredElementFields.test(filename))
    )
  if (gzipBytes > scenario.budget) {
    failures.push(`${scenario.name}: initial JS exceeds budget`)
  }
  for (const {
    label = 'first-open',
    modules,
    budget,
    forbidden = [],
  } of scenario.opens ?? []) {
    const branches = modules.map(module =>
      deferredChunks(byName, initial, module)
    )
    if (branches.some(branch => !branch)) {
      failures.push(
        `${scenario.name}: ${label} module missing or bundled eagerly`
      )
      continue
    }
    // Table and navigation share vendor chunks. Sum their union once, excluding the initial transfer.
    const opened = new Set(branches.flatMap(branch => [...branch]))
    const bytes = [...opened].reduce(
      (total, name) => total + gzipSync(byName.get(name).code).length,
      0
    )
    if (bytes > budget)
      failures.push(`${scenario.name}: ${label} JS exceeds budget`)
    if (forbidden.length) {
      for (const name of [...initial, ...opened]) {
        const unexpected = Object.keys(byName.get(name).modules).find(id =>
          forbidden.some(pattern => pattern.test(id.replaceAll('\\', '/')))
        )
        if (unexpected)
          failures.push(`${scenario.name}: ${label} contains ${unexpected}`)
      }
    }
    console.log(
      `${scenario.name}: ${label} JS gzip ${(bytes / 1024).toFixed(1)} KiB / ${budget / 1024} KiB; ${opened.size} chunks`
    )
  }
  if (scenario.helpers && chunks.length !== initial.size) {
    failures.push(`${scenario.name}: emitted unexpected deferred chunks`)
  }
  if (scenario.cssBudget !== undefined) {
    const cssBytes = outputs
      .filter(
        output => output.type === 'asset' && output.fileName.endsWith('.css')
      )
      .reduce((sum, asset) => sum + gzipSync(asset.source).length, 0)
    if (cssBytes > scenario.cssBudget)
      failures.push(`${scenario.name}: emitted CSS exceeds budget`)
    console.log(
      `${scenario.name}: emitted CSS gzip ${(cssBytes / 1024).toFixed(1)} KiB / ${scenario.cssBudget / 1024} KiB`
    )
  }
  if (scenario.excelWorkerBudget !== undefined) {
    const workers = outputs.filter(
      output =>
        output.type === 'asset' &&
        /(?:^|\/)excel-preview\.worker-[^/]+\.js$/.test(output.fileName)
    )
    const workerBytes = workers.reduce(
      (sum, worker) => sum + gzipSync(worker.source).length,
      0
    )
    if (workers.length !== 1 || workerBytes > scenario.excelWorkerBudget)
      failures.push(
        `${scenario.name}: expected one Excel worker within budget, got ${workers.length} / ${workerBytes} bytes`
      )
    console.log(
      `${scenario.name}: Excel worker gzip ${(workerBytes / 1024).toFixed(1)} KiB / ${scenario.excelWorkerBudget / 1024} KiB`
    )
  }
  if (eagerHeavyModules.length) {
    failures.push(
      `${scenario.name}: eager heavy dependencies: ${eagerHeavyModules.join(', ')}`
    )
  }
  console.log(
    `${scenario.name}: initial JS gzip ${(gzipBytes / 1024).toFixed(1)} KiB / ${(scenario.budget / 1024).toFixed(0)} KiB; ${chunks.length - initial.size} deferred chunks`
  )
}
if (failures.length) {
  console.error(`Consumer size budget failed:\n${failures.join('\n')}`)
  process.exit(1)
}
console.log('Consumer size budget passed (Vue and Element Plus included).')
