[← 项目首页](../../README.md) · [English](./usage.en.md)

# 使用指南

按需导入、组件配置与业务场景的详细接入示例。

[组件目录](../components.md)按职责列出所有入口。[业务场景](./scene-components.md)串联导入、审批、后台任务和待办的接入方式。表单、查询和表格共用状态时，参见[数据工作流](./data-workflows.md)。

## 本页导航

- [导入方式](#导入方式)
- [Cron 与公式工作区](#cron-与公式工作区)
- [C_Guide 配置引导](#c_guide-配置引导)
- [C_Form / C_Table 推荐用法](#c_form--c_table-推荐用法)
- [常用组件约定](#常用组件约定)
- [C_Map 推荐用法](#c_map-推荐用法)
- [C_Captcha 服务端校验](#c_captcha-服务端校验)
- [表格加载态](#表格加载态)
- [C_Login 扩展表单](#c_login-扩展表单)
- [页面切换加载](#页面切换加载)
- [应用级扩展与迁移](#应用级扩展与迁移)

## 导入方式

### 全局注册

```typescript
import { createApp } from 'vue'
import App from './App.vue'
import RobotElementPlusComponents from '@robot-admin/element-plus-components'
import 'element-plus/dist/index.css'
import '@robot-admin/element-plus-components/style.css'

const app = createApp(App)
app.use(RobotElementPlusComponents)
app.mount('#app')
```

根入口聚合全部组件，运行时需要 `vue-router`；无需导航能力时请选择组件子路径。

### 按需导入（主入口 Tree-Shaking）

```vue
<script setup lang="ts">
  import { C_Icon, C_Table, C_Form } from '@robot-admin/element-plus-components'
  import '@robot-admin/element-plus-components/style.css'
</script>
```

### 子路径独立导入（推荐，最小打包体积）

每个组件都提供独立的子路径入口，仅加载目标组件的代码和类型：

```vue
<script setup lang="ts">
  import { C_Form } from '@robot-admin/element-plus-components/C_Form'
  import { C_Table } from '@robot-admin/element-plus-components/C_Table'
  import { C_Icon } from '@robot-admin/element-plus-components/C_Icon'
  import { createMenuOptions } from '@robot-admin/element-plus-components/C_Menu'
  import '@robot-admin/element-plus-components/C_Form/base.css'
  import '@robot-admin/element-plus-components/C_Table/base.css'
  import '@robot-admin/element-plus-components/C_Icon/style.css'
</script>
```

> 子路径导入提供完整的 TypeScript 类型支持（`.d.ts`），IDE 可自动补全 props / emits / slots。组件相关工具函数（如 `createMenuOptions`）也从对应组件子路径导出，避免为了单个工具加载组件库根入口。

### 按需配置语言与反馈

独立 `/config` 入口提供共享注入键、协议类型、色板、主题工厂及 `useComponentFeedback()`。主题通过工作区的 Element Plus CSS 变量继承。需要默认反馈时按需加载 Element Plus 的弹窗和消息控件。按需使用的组件和根入口使用相同的注入键。

```ts
import {
  COMPONENT_LOCALE_KEY,
  COMPONENT_FEEDBACK_KEY,
} from '@robot-admin/element-plus-components/config'

app.provide(COMPONENT_LOCALE_KEY, { locale: 'en-US' })
app.provide(COMPONENT_FEEDBACK_KEY, {
  success: message.success,
  error: text => message.error(text),
})
```

在组件 `setup` 中获取 `confirm`，业务函数用 `if (await confirm({ title, content }))` 判断是否执行。使用内置反馈时，取消、外部关闭和调用组件卸载都会结束等待。

默认中文，内置支持 `zh-CN` / `en-US`，自定义 `messages` 或 `t` 沿用现有协议。需要动态切换时提供响应式对象或 `locale` getter。Tree、Transfer、SplitPane、Chat、NotificationCenter、Theme、Language、Skeleton、Timeline、Upload、AvatarGroup、City、GlobalSearch、Guide、Login 的内置文案与已有 Form/Table/Search/Breadcrumb 一起使用该上下文；DataPicker 的局部语言也传给内嵌分类树。业务标题、菜单名称和显式传入的文案由宿主管理，上传文件名和服务端错误保持原文。

### 业务脚本中的组合函数

表格、搜索和弹窗的脚本可以共用 `/workflows`。配置助手可从业务模型和回调推断类型。跨组件使用的纯类型可从包根集中 `import type`，独立保存的配置可用 `satisfies` 保留字段检查。

```ts
import {
  createLocalDataPickerSource,
  defineActions,
  serializeSearch,
  useFormModalEditor,
} from '@robot-admin/element-plus-components/workflows'
```

`defineFormOptions` 和 `defineFormConfig` 也可从这里导入。组合入口提供数据源、配置、查询序列化和编辑会话。模板的组件及样式使用 Resolver 或组件子路径。

### Composables 单独使用

```typescript
import { useTableManager } from '@robot-admin/element-plus-components/C_Table'
import { useFormState } from '@robot-admin/element-plus-components/C_Form'
import { usePlayerCore } from '@robot-admin/element-plus-components/C_VideoPlayer'
```

### 自动按需导入（推荐）

Resolver 默认从组件子路径加载，避免只使用少量组件时把整个组件库及重型运行依赖带入首屏：

```typescript
import Components from 'unplugin-vue-components/vite'
import { RobotElementPlusResolver } from '@robot-admin/element-plus-components/resolver'

Components({
  resolvers: [RobotElementPlusResolver({ importStyle: true })],
})
```

`importStyle: true`（等价于 `'full'`）保持原有完整样式行为。只使用 C_Form/C_Table 基础字段、不使用内置富文本编辑器时，可设置 `importStyle: 'base'`，避免带入编辑器样式；其他组件会安全回退到标准样式入口。如需兼容旧项目的主入口导入，可显式设置 `importOnDemand: false`。

每个 `C_*/style.css` 都是可独立消费的完整组件样式入口：如果组件内部组合了 `C_Icon`、`C_Captcha` 等其他公共组件，对应依赖样式会自动包含，无需使用侧重复导入，也不会依赖全量 `style.css` 兜底。

`C_Menu` 会在鼠标进入或键盘聚焦叶子菜单时触发 `intent` 事件；宿主可将其绑定到路由预取函数，点击与 `select` 行为保持不变。

也可以手动选择样式层级：

```typescript
import '@robot-admin/element-plus-components/C_Form/base.css'
import '@robot-admin/element-plus-components/C_Table/base.css'
// 完整模式也可显式使用 C_Form/full.css、C_Table/full.css
```

仅使用基础字段的 `C_FormModal` 可手动导入 `C_FormModal/base.css`。含内置富文本编辑器的弹窗使用默认的 `C_FormModal/style.css`。

## Cron 与公式工作区

一个模型加一份扁平配置即可。原有独立属性继续兼容，组件内部统一处理模板、校验、预览与初始状态重置。

```vue
<script setup lang="ts">
  import { ref } from 'vue'
  import {
    C_Cron,
    type CronConfig,
  } from '@robot-admin/element-plus-components/C_Cron'
  import {
    C_FormulaEditor,
    type FormulaEditorConfig,
  } from '@robot-admin/element-plus-components/C_FormulaEditor'
  import '@robot-admin/element-plus-components/C_Cron/style.css'
  import '@robot-admin/element-plus-components/C_FormulaEditor/style.css'

  const expression = ref('0 30 8 * * ?')
  const cronConfig: CronConfig = { previewCount: 5 }
  const formula = ref('IF([完成值] > 0, 100 / [完成值], 0)')
  const formulaConfig: FormulaEditorConfig = {
    variables: [{ name: '完成值', field: 'completed', type: 'number' }],
    sampleData: { completed: 5 },
    editableSampleData: true,
  }
</script>
<template>
  <C_Cron
    v-model="expression"
    :config="cronConfig"
  />
  <C_FormulaEditor
    v-model="formula"
    :config="formulaConfig"
  />
</template>
```

Cron 支持秒到星期的六个数字字段、范围、间隔、列表及日/星期 `?` 互斥，不实现 L/W/# 扩展；预览按浏览器本地时区计算，不会调度任务。公式试算只在本地进行，不修改传入的 `sampleData`；校验和计算复用有界解析器，条件分支按需执行。通过 `showPreview`、`showKeyboard`、`showVariablePanel` 控制嵌入布局，`disabled` 同时保护试算输入。重置恢复初始模型及数据；切换独立记录时使用新 key 重新挂载。

公式键盘默认展开，可手动收起。数字、运算、比较与条件按键直接插入当前光标位置；选中文字会被替换，退格可整体删除变量，清空后继续输入。函数快捷键复用 `functions` 配置及签名说明，不需要项目额外配置；隐藏键盘仍使用 `showKeyboard: false`。

## C_Guide 配置引导

项目只需要提供目标和步骤，组件内置主题、可选 SVG 示意图及退出清理，不依赖项目的路由或 Store：

```vue
<script setup lang="ts">
  import {
    C_Guide,
    type GuideStep,
  } from '@robot-admin/element-plus-components/C_Guide'
  import '@robot-admin/element-plus-components/C_Guide/style.css'

  const steps: GuideStep[] = [
    {
      element: '[data-guide="search"]',
      popover: {
        title: '搜索',
        description: '快速查找功能。',
        illustration: 'search',
      },
    },
  ]
</script>

<template>
  <C_Guide :steps="steps" />
</template>
```

在主题作用域内会自动跟随亮暗主题和主色。目标支持选择器、元素或解析函数；默认跳过不可见目标，不传目标可展示居中步骤。引擎在打开时加载。启用 `persistence` 后，只有完成引导才记住状态；点击入口仍可重看。每一步默认显示“跳过引导”，跳过会发出 `skip` 和 `close` 事件，不记录为完成；可用 `showSkipButton` 和 `skipBtnText` 控制入口与文案。通过 `GuideExpose` 可调用 `startGuide(force?)`、`stopGuide()`、`isCompleted()` 和 `resetCompleted()`，宿主可在路由切换时主动停止。

## C_Form / C_Table 推荐用法

高频页面先从最少配置开始：

| 场景         | 最短接入                                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 普通编辑表单 | `<C_Form v-model="draft" :options="fields" />`；提交需要完整业务模型时，用 `draft` 提供包括未渲染字段在内的初值。需要在模板外统一读写或校验时，再用 `useCForm()`。 |
| 搜索远程表格 | 搜索配置直接用 `{ onSearch: setQuery }`，表格用 `v-bind="bindings"`；`setQuery` 和 `bindings` 来自同一个 `useTableQuery()`。                                       |
| 本地表格     | `<C_Table :data="rows" :columns="columns" />`；行键是 `id` 时可省略 `row-key`。                                                                                    |
| 常见工具栏   | `<C_ActionBar :actions="[{ key: 'refresh', onClick: reload }]" />`；紧凑尺寸、图标和文字都有默认值，只写有业务含义的覆盖。                                         |

推荐使用类型助手和绑定助手：业务模型只声明一次，字段路径、字段值、列 key、保存回调和实例方法即可保持同一套类型推导。字段支持 `profile.name`、`contacts.0.email` 这类嵌套路径。

```vue
<script setup lang="ts">
  import {
    C_Form,
    defineFormConfig,
    defineFormOptions,
    useCForm,
  } from '@robot-admin/element-plus-components/C_Form'

  interface UserForm {
    name: string
    departmentId: number | null
    profile: { email: string }
  }

  const fields = defineFormOptions<UserForm>([
    {
      type: 'input',
      prop: 'name',
      label: '名称',
      required: true,
    },
    {
      type: 'select',
      prop: 'departmentId',
      label: '部门',
      asyncOptions: async (_model, context) =>
        fetch('/api/departments', { signal: context?.signal }).then(response =>
          response.json()
        ),
    },
    { type: 'input', prop: 'profile.email', label: '邮箱' },
  ])
  const config = defineFormConfig<UserForm>({
    mode: 'edit',
    validateOnChange: true,
    onSubmit: async ({ model: validatedModel }) => save(validatedModel),
    onError: (error, context) => reportError(error, context),
  })
  const { model, formRef, bindings } = useCForm<UserForm>({
    initialValues: {
      name: '',
      departmentId: null,
      profile: { email: '' },
    },
    options: fields,
    config,
  })
</script>

<template>
  <C_Form
    ref="formRef"
    v-bind="bindings"
  />
</template>
```

表单已内置 `@robot-admin/form-validate`，使用侧无需另写类型适配，也不用重复安装验证依赖。`rules` / `rulesWhen` 直接接受 Element Plus 原生规则、验证库的 `ElementRule` 和框架无关的 `RuleSpec`，可以混用；`required: true` 同样复用验证库的空值判断，`0` 和 `false` 不会被误判为空。

```ts
import {
  defineFormOptions,
  PRESET_RULES,
  ELEMENT_COMBOS,
  SPEC_RULES,
} from '@robot-admin/element-plus-components/C_Form'

const fields = defineFormOptions([
  {
    type: 'input',
    prop: 'name',
    label: '名称',
    required: true,
    rules: [SPEC_RULES.length('名称', 2, 20)],
  },
  {
    type: 'input',
    prop: 'email',
    label: '邮箱',
    rules: ELEMENT_COMBOS.email('邮箱'),
  },
  {
    type: 'input',
    prop: 'mobile',
    label: '手机号',
    rules: [PRESET_RULES.mobile('手机号')],
  },
])
```

普通表单默认提供提交与重置，步骤表单最后一步默认提供提交按钮。只需配置 `submitText`、`resetText` 和 `onSubmit`；要增加预览等业务操作，使用 `action-extra` 插槽即可保留默认按钮和加载管理。需要完全定制时仍可覆盖 `action` / `step-actions`，并调用插槽的 `submit()`，不要用 `validate()` 代替提交。

异步保存放在 `config.onSubmit` 中并等待完成；`@submit` 是完成后的通知事件，不等待监听器返回的 Promise。第二参数提供 `context?.signal`，可直接传给支持取消的请求；组件卸载会发出取消信号，并停止晚到的提交事件和提示。`submitSuccessText` / `resetSuccessText` 为可选反馈文案，默认不显示成功提示，也不代表数据已持久化。

新增和编辑使用 `C_FormModal`。已有 Headless CRUD 的页面可以直接传入结构化 `editor`。只有保存回调时，使用组件库提供的 `useFormModalEditor`。

```ts
import { useFormModalEditor } from '@robot-admin/element-plus-components/C_FormModal'

const { editor, open } = useFormModalEditor(saveRecord)
// 将 editor 传给 C_FormModal，维护动作调用 open(record, '编辑记录')
```

保存回调返回 `false` 或抛出错误会保留草稿。返回成功后，编辑器会关闭当前会话。字段、校验和布局继续由 `C_Form` 配置驱动。

```vue
<script setup lang="ts">
  import { C_FormModal } from '@robot-admin/element-plus-components/C_FormModal'
  import type { FormModalEditor } from '@robot-admin/element-plus-components/C_FormModal'
  import { ElCheckbox } from 'element-plus'
  import {
    defineFormConfig,
    defineFormOptions,
  } from '@robot-admin/element-plus-components/C_Form'

  interface UserForm {
    name: string
    notify: boolean
  }

  defineProps<{ editor: FormModalEditor<UserForm> }>()

  const fields = defineFormOptions<UserForm>([
    { type: 'input', prop: 'name', label: '名称', required: true },
  ])
  const formConfig = defineFormConfig<UserForm>({ labelPlacement: 'top' })
</script>

<template>
  <C_FormModal
    :editor="editor"
    :options="fields"
    :config="formConfig"
  >
    <template #after-form="{ model, disabled, update }">
      <ElCheckbox
        :model-value="model.notify"
        :disabled="disabled"
        @update:model-value="notify => update({ notify: notify === true })"
        >保存后发送通知</ElCheckbox
      >
    </template>
  </C_FormModal>
</template>
```

`editor` 采用结构类型，不要求组件库依赖某个请求库。任何提供 `visible/mode/model/title/loading/setModel/close/submit` 的 Headless 控制器都可接入。空闲时可通过标题栏按钮、遮罩或 Esc 关闭弹窗，三种方式均可配置。校验或保存期间，弹窗暂停这三种关闭方式及页脚取消。`@submit(payload, saved)` 接收当前会话的保存结果，编辑器保存成功并自行关闭时仍会发出通知。`submitSuccessText` 仅在 `saved` 为 `true` 时显示。

表单后的业务内容使用可选的 `#after-form`，例如生效预览或额外编辑区。`model` 是当前草稿的只读视图，`update({ 字段: 新值 })` 更新同一份草稿。修改列表时传入替换后的数组。表单规则能读取更新后的值，保存会提交完整草稿，扩展区的修改也参与未保存检查。校验、保存和放弃确认期间，扩展区锁定。`after-form` 由弹窗自身处理，其余具名插槽仍转发给 `C_Form`。

需要保护未保存修改时，传 `:before-close="({ signal }) => confirmDiscard(signal)"`。四个关闭入口共用同一次确认，表单有修改才调用。业务确认函数返回 `true` 时允许关闭，返回 `false` 或发生异常时保留草稿。草稿或弹窗会话改变时，`signal` 会取消旧确认，业务可以据此关闭自己的确认框。

如果同一个弹窗保持打开并切换记录，传 `:session-key="recordId"`，通过组件实例的 `requestDiscard(() => activate(nextId))` 执行切换。`activate` 同步更新记录键和新草稿，弹窗会用新草稿重新建立初始快照。编辑器直接设置 `visible` 或保存成功自行关闭时沿用编辑器控制。

远程表格推荐交给 `useTableQuery` 管理请求取消、竞态、分页和 loading；只需把 `bindings` 绑定给组件。`rowKey` 必须稳定且唯一，默认会检测缺失和重复键。

恢复列表位置时可传 `initialPage`。异步总数返回后，分页器会校正越界页码。需要合并多次筛选操作时，`setQuery(条件, false)` 或 `resetQuery(false)` 会取消旧请求，等调用 `reload()` 再加载。被取消的查询返回 `false`。

```vue
<script setup lang="ts">
  import {
    C_Table,
    defineTableColumns,
    defineTableConfig,
    useTableQuery,
  } from '@robot-admin/element-plus-components/C_Table'

  interface UserRow {
    id: string
    name: string
  }

  const columns = defineTableColumns<UserRow>([
    { key: 'name', title: '名称', editable: true },
  ])
  const config = defineTableConfig<UserRow>({
    selection: { enabled: true },
    edit: {
      enabled: true,
      mode: 'row',
      onSave: row => saveRow(row),
      onError: error => reportError(error),
    },
  })
  const { bindings } = useTableQuery<UserRow, { keyword: string }>({
    initialQuery: { keyword: '' },
    columns,
    config,
    rowKey: 'id',
    request: async ({ page, pageSize, query, signal }) => {
      const response = await fetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({ page, pageSize, ...query }),
        signal,
      })
      return response.json() as Promise<{ data: UserRow[]; total: number }>
    },
  })
</script>

<template>
  <C_Table v-bind="bindings" />
</template>
```

将 Headless CRUD 绑定到 `:crud` 时，表格会识别操作结果中的 `{ error }`：失败不会触发删除成功事件，也不会重复展示 CRUD 控制器已经展示的反馈。自定义 `actions.delete` 可返回 Promise，或返回 `{ data, error }` 结构。

### 后端返回列和行

接口的列定义使用 `{ key, title }` 时直接绑定。把同一次查询的列和行一起提交给响应式状态：

```vue
<script setup lang="ts">
  import { shallowRef } from 'vue'
  import {
    C_Table,
    type TableColumn,
  } from '@robot-admin/element-plus-components/C_Table'
  import { getReport } from './api'

  const report = shallowRef<{
    columns: TableColumn[]
    rows: Record<string, unknown>[]
  }>({ columns: [], rows: [] })

  async function load() {
    report.value = await getReport()
  }
</script>

<template>
  <button
    type="button"
    @click="load"
    >查询</button
  >
  <C_Table
    :columns="report.columns"
    :data="report.rows"
    row-key="id"
  />
</template>
```

表格默认显示跨页连续序号和分页器（每页 10 条），标题及单元格均居中，数字也一样。通过 `:row-number="false"` 关闭自动序号，通过 `:pagination="false"` 或 `:config="{ pagination: false }"` 关闭分页。手动声明的 `{ type: 'index' }` 保留指定的位置和标题，表格只补一份序号。单列可以用 `align`、`titleAlign` 覆盖默认对齐。

同一张报表的列 `key` 保持稳定时，换列仍会应用已有的宽度、显隐、固定和排序偏好。新列使用接口给出的配置，已移除的列退出当前偏好。需要跨页面刷新恢复偏好或切换多张报表时，给每张报表一个不同的 `config.persistKey`。切换报表时一起更新该标识、列和行。

树形数据可直接使用 `<C_Table :data="rows" :columns="columns" :config="{ tree: { defaultExpandAll: true }, pagination: false }" />`；`children` 是默认子节点字段，也可通过 `tree.childrenKey` 指定。默认展开会初始化所有父节点，并在异步追加新父节点时展开新节点，不会重新展开用户手动收起的旧节点。

`C_Tabs` 是面向页面场景切换的统一数据驱动标签页，名称与全局 `C_*` 体系保持一致。默认使用紧凑
`small` 尺寸、延迟呈现面板并支持受控/非受控状态；只做筛选或视图切换时启用 `tabsOnly`，组件
不会执行面板内容，避免隐藏内容产生渲染开销或副作用。常规场景只维护数组，复杂内容可以按需使用 `render`、`pane` 或
`pane-{key}` 插槽：

```vue
<script setup lang="ts">
  import { ref } from 'vue'
  import {
    C_Tabs,
    defineTabs,
  } from '@robot-admin/element-plus-components/C_Tabs'

  const activeView = ref('basic')
  const views = defineTabs([
    { key: 'basic', label: '基础表格', icon: 'mdi:table' },
    { key: 'tree', label: '树形表格', icon: 'mdi:file-tree-outline' },
  ])
</script>

<template>
  <C_Tabs
    v-model="activeView"
    :items="views"
    type="segment"
    tabs-only
  />
</template>
```

| API                           | 说明                                                                      |
| ----------------------------- | ------------------------------------------------------------------------- |
| `items`                       | `key/label` 为必填，支持 `icon`、`badge`、禁用、关闭及 `renderTab/render` |
| `modelValue` / `defaultValue` | 同时支持受控和非受控状态                                                  |
| `type` / `size` / `placement` | `line/card/bar/segment` 与常用尺寸、方向；默认 `line/small/top`           |
| `tabsOnly`                    | 只呈现标签导航，适合表格场景和查询条件切换                                |
| `beforeChange`                | 支持同步或异步切换守卫；返回 `false` 或抛错均保留当前页                   |
| 插槽                          | `tab`、`pane` 和 `pane-{key}`，均提供当前 item 与 active 状态             |
| 事件                          | `change`、`close`、`add` 及标准 `update:modelValue`                       |

页面级和表格级按钮统一使用 `C_ActionBar`，无需再维护另一套 Toolbar。操作栏默认采用带图标的 `tiny` 紧凑按钮和 `6px` 间距；`add`、`refresh`、`export`、`columns`、`settings` 等语义 key 会自动补齐一致的文案、图标与按钮类型，自定义动作未传图标时使用中性操作图标。`show`、`disabled`、`loading` 可直接传布尔值、`Ref` 或 getter，异步操作默认防重复点击并自动展示 loading。`C_Table` 可在 `toolbar.actions` / `toolbar.rightActions` 中直接复用同一份动作配置，同时保留原有左右插槽；需要更大按钮时，通过 `actionBar.size` 或单个动作的 `size` 覆盖：

```ts
import { defineActions } from '@robot-admin/element-plus-components/C_ActionBar'
import { defineTableConfig } from '@robot-admin/element-plus-components/C_Table'

const actions = defineActions([
  { key: 'add', onClick: openCreate },
  { key: 'refresh', disabled: () => loading.value, onClick: refresh },
  { key: 'settings', group: 'right', onClick: openSettings },
])

const config = defineTableConfig({
  toolbar: {
    actions,
    actionBar: { size: 'small' }, // 可选；默认是 tiny
  },
})
```

页面工具栏可用 `config.size: 'small'`，按钮高 `24px`，字号 `12px`，紧凑组内默认间距 `8px`。显式 `config.gap` 和单个按钮的 `themeOverrides` 优先。

固定高度场景使用 `flex-height + wrapper-class`，根容器负责工具栏、表格与分页的高度分配。根容器自身或父容器必须有确定高度；组件不猜测页面可用高度。`wrapper-class` 支持 Vue 字符串、数组和对象 class 绑定，应用 scoped 样式可直接命中根容器，无需引用内部 CSS 类。普通 `class` / `style` 与其他原生表格属性保持原行为，继续传给组件内的表格容器。

```vue
<template>
  <C_Table
    wrapper-class="inventory-table"
    flex-height
    :columns="columns"
    :data="rows"
  />
</template>
<style scoped>
  .inventory-table {
    height: 480px;
  }
</style>
```

勾选行使用 `{ type: 'selection' }`，批量操作直接读取 `@selection-change="(keys, rows) => ..."` 的结果。普通单页选择中，替换同一主键的记录会通知新的行对象，删除记录或将其设为禁选会同步移出选择。主动清空调用 `clearSelection()`。

使用 `:crud="orders"` 时，表格挂载后自动绑定 `orders.tableRef`。切换数据源或卸载表格会释放原绑定，页面无需手动清理实例。

展开子表的 `selectChildRow`、`unselectChildRow`、`selectAllChildren`、`clearChildrenSelection` 与界面勾选遵循同一规则：只处理已加载且允许选择的子行，并复用父子联动及父表数量上限。`child-selection-change` 同时提供当前选中子行的 key 和完整记录；重复选择或无效 key 不产生额外事件。

`C_ActionBar` 的 `config.showDivider` 默认关闭。开启后，`dividerType: 'vertical'` 使用按钮间竖线，`'horizontal'` 使用 20px 短横线；两者均不改变按钮排列，也不在每组末尾添加分割线。

`C_Table` 继续由包内表格渲染层和 Element Plus 控件负责；需要 MachTable 时应由业务入口完整渲染 MachTable 及其原生配置，避免在两套列定义、事件和实例 API 之间做隐式转换。二者只共享 `C_ActionBar` 这类框架无关的页面动作模型，不互相污染。

## 常用组件约定

`C_Cascade` 的三级字段配置可直接使用子路径导出的 `CascadeProps`，例如 `const regionConfig = { data: regions, density: 'compact' } satisfies CascadeProps`；绑定值使用已有 `CascadeValue`。该类型与组件 Props 共用同一声明，无需从组件实例反推。

### 表单读写与校验

延续上例的 `useCForm()`，优先使用助手读写模型，减少手写双向同步和等待渲染的代码：

```ts
const { formRef, bindings, setValues, getValues, reset, submit } =
  useCForm<UserForm>({
    initialValues: { name: '', departmentId: null, profile: { email: '' } },
    options: fields,
    config,
  })

async function loadUser(user: UserForm) {
  await setValues(user)
  formRef.value?.markAsClean() // 将已加载记录设为重置基线
}

function preview() {
  return getValues() // 独立快照；刚编辑的值无需等待父模型下一轮更新
}
```

`setValues(values, shouldValidate = false)` 在挂载后直接调用表单实例，挂载前更新绑定模型；`getValues()` 返回副本。`reset()` 恢复当前干净快照，`markAsClean()` 可更新该基线。设置嵌套对象时传完整对象，或使用实例的 `setFieldValue('profile.email', value)` 修改单个路径。

`useCForm().validate()` 必须在 `formRef` 绑定后调用；挂载前或卸载后会拒绝执行，不能将未校验视为通过。`submit()` 此时返回 `false`，挂载前仍可用 `setValues()`、`getValues()` 和 `reset()` 管理草稿。

组件模板 ref 的公开状态已由 Vue 解包：脚本中读取 `formRef.value?.isSubmitting`、`formRef.value?.isDirty` 和 `formRef.value?.formModel`，无需再取一层 `.value`。助手返回的 `model`、`formRef`、`bindings` 本身仍是 Vue ref。

普通、行内、网格布局同步提供；卡片、标签、步骤、动态和自定义布局按需加载。异步布局尚未挂载时，`submit()` 返回 `false`，`validate()` 拒绝执行，避免把未呈现的字段当成通过校验。标签和步骤布局就绪后会挂载各面板字段，整表提交也校验未访问的面板；异步选项请求按字段隔离，更新请求后晚到的旧结果不会覆盖新选项。

`C_Tree` 的公开实例遵循同一规则：`ref<TreeExpose>()` 后直接读取 `tree.value?.selectedKeys`、`expandedKeys` 和 `checkedKeys` 数组，受控状态仍推荐通过 `v-model:*` 管理。独立 `useTreeOperations()` 返回的内部状态保持 Ref。

### 表格编辑校验

`required` 和 `editProps.rules` 在弹窗、行编辑、单元格编辑中使用同一口径。类型规则使用 Element Plus 的 `FormItemRule`，例如 `{ type: 'email', message: '请输入正确邮箱' }`；数字与开关编辑器可推断基础类型，也可显式指定 `type`。异步规则推荐返回 Promise，`asyncValidator` 也支持 callback。警告级规则不阻止保存。

选择、展开、序号和操作列自动排除于编辑字段，业务侧无需为它们额外声明 `editable: false`。`editable: false` 的业务列仍只读；字段键为数字时转换成表单字段字符串。校验规则属于 `rules`，编辑控件属性属于 `attrs`，组件内部统一完成转换。旧兼容入口按弃用说明继续保留。

`C_Time` 的 `TimeExpose.startTime/endTime/singleTime` 直接读取数值或 null；`C_Menu` 的 `MenuExpose.menuRef` 直接读取原生菜单实例或 null，均无需第二层 `.value`。

### 表格分页、选择与导出

`TableProps<Row>` 支持 `config`、`crud`、`remote` 与 `virtualScrollX`；CRUD 绑定已提供列和数据时不必重复传入。`TableProps` 与组件共用实际运行属性，并保留 `size`、`minHeight` 等原生显示属性和真实事件监听器。从 0.19 起，主契约不再接受未生效的旧属性（如 `editable`、`editMode`、`onLoadExpandData`、`enableSelection`）；分别迁移到 `config.edit`、`config.expand`、`config.selection`。高度上限和横向滚动使用 `config.display.maxHeight` / `config.display.scrollX`；顶层同名属性会被内部绑定覆盖，因此不再列入主契约。独立旧类型仍保留弃用声明。

表单 `onSubmit`、表格 `onSave` 和操作按钮 `onClick` 可直接传入业务函数，例如 `onClick: form.submit` 或 `onSave: saveRow`，即使函数返回 `Promise<Row>` 或 `Promise<boolean>` 也无需包装。组件等待异步完成以维护 loading、并发和错误状态；这些回调的返回值不参与业务判断。返回值有语义的切换守卫继续保留自己的布尔契约。

新页面统一通过 `config.pagination` 配置分页；远程表格直接使用上例 `useTableQuery().bindings`，分页、总数、loading 与请求只维护一份状态。兼容路径 `:pagination="..."` 接收页码、每页条数及更新回调，由 Element Plus 分页器展示；只要显式传入该 prop（包括 `false`），它就优先于 `config.pagination`，组件不会再显示第二个分页器。原生远程模式同时传 `remote` 并自行管理请求及原生更新事件。

本地数据先筛选、排序，再分页；远程模式显示服务器返回的这一页，不再次切片。`crossPageSelection: true` 保留已访问远程页中选中的行对象；`selectAll()` 只追加当前加载页，不能代表选中尚未获取的全部服务器记录。批量操作用 `getSelectedRows()`／`@selection-change` 的行对象；需要服务器“全部命中”操作时由业务提供查询条件或服务端任务。

跨页勾选用 `crossPageSelection: true` 开启，需要独立上限时写 `crossPageSelection: { enabled: true, maxSelection: 5 }`。单独设置上限会保留原有的单页勾选行为。`selection.maxSelection` 同时适用于普通和跨页选择，两个上限取较小值。单选列在另一页选择新行时会替换先前选中的行。

`TableInstance<Row>` 的 `selectRow()`、`getSelectedRows()` 和 `clearSelection()` 会自动使用当前选择模式。需要响应式数量时读取 `table.value?.crossPageSelection.selectedCount.value`；嵌套对象的 Ref 不会被 Vue 顶层解包。`getManager()` 保留为高级兼容入口，常用操作不必依赖内部管理器。

固定导出当前页可配置 `config.export.scope: 'page'`。需要让用户选择本页、已选行或全部匹配时，配置 `config.export.scopes`。全部匹配由远程数据适配器提供，服务端任务可通过 `onExportMatching` 创建。范围菜单、旧入口和快照语义见[表格导出专项指南](./table-density.md#异步导出的快照与卸载)。

异步展开失败后保留错误状态，默认展开内容提供重试入口。也可使用公开实例方法 `retryExpand(key)` 重新加载；`invalidateExpand(key?)` 清除指定行或全部缓存及错误状态，本身不发请求。同一行并发加载复用一次请求；替换数据行后旧缓存失效，晚到的旧结果不会重新写入。

动态行新增、复制必须生成与表格一致的唯一键。优先传字符串 `row-key="uuid"`；若表格必须传函数 `:row-key="row => row.uuid"`，同时指定 `config.dynamicRows.rowKey: 'uuid'`，让新增和复制知道应生成哪个字段。组件不推断任意复合键；键缺失或重复时拒绝插入，关闭动态行后相关实例方法不修改数据。

### 搜索与远程表格连接

多个页签共享查询而分别分页时，使用 [`useTabbedQuery`](./data-workflows.md#多页签共享查询)管理活动请求。选中实体时要一次回填关联字段，可通过 [`createDataPickerField` 的 `mapFields`](./data-picker.md#表单内嵌选择)声明映射。

选择字段沿用 `list` 和 `attrs`：多选只需 `attrs: { multiple: true }`，模型使用数组。`list.value` 支持字符串、数字和布尔值，展示适配由组件完成，`false`、`0` 和空值保持区分，搜索回调不会收到内部编码值。

```ts
const filters: SearchFormItem[] = [
  {
    type: 'select',
    prop: 'roles',
    attrs: { multiple: true },
    list: [{ label: '管理员', value: 'admin' }],
  },
  {
    type: 'select',
    prop: 'enabled',
    list: [
      { label: '停用', value: false },
      { label: '启用', value: true },
    ],
  },
]
// 对应模型：{ roles: ['admin'], enabled: false }
```

搜索表单使用 `C_FormSearch`，推荐 `v-model`；旧 `formParams` 继续兼容。业务请求放在 `config.onSearch`，`@search` 用于通知；两处同时发请求会由业务执行两次。下面将请求、分页和 loading 交给一份表格控制器：

```vue
<script setup lang="ts">
  import { ref } from 'vue'
  import {
    C_FormSearch,
    type SearchFormItem,
  } from '@robot-admin/element-plus-components/C_FormSearch'
  import {
    C_Table,
    useTableQuery,
  } from '@robot-admin/element-plus-components/C_Table'
  import '@robot-admin/element-plus-components/C_FormSearch/style.css'
  import '@robot-admin/element-plus-components/C_Table/base.css'

  const initialQuery = { keyword: '' }
  const filters = ref({ ...initialQuery })
  const searchFields: SearchFormItem<typeof initialQuery>[] = [
    { type: 'input', prop: 'keyword', placeholder: '关键词' },
  ]
  const { bindings, loading, setQuery } = useTableQuery({
    initialQuery,
    columns,
    request: loadUsers,
  })
</script>

<template>
  <C_FormSearch
    v-model="filters"
    :form-item-list="searchFields"
    :config="{ requireValue: false, onSearch: setQuery, searchOnReset: true }"
    :loading="loading"
  />
  <C_Table v-bind="bindings" />
</template>
```

搜索按钮、原生表单提交（含输入框 Enter）和实例 `searchFn()` 走同一校验与防重路径；仅当前挂载的搜索控件参与 Element Plus 表单校验。异步校验期间条件改变、外部 loading 开启或组件卸载，会取消本次派发，成功校验的快照才进入请求。默认要求至少一个非分页条件；需要空条件查询时设置 `requireValue: false`。

`reset(params)` 事件在同步更新 v-model 后通知重置快照。默认恢复字段初值并保留 `pageNum/pageSize`。上例启用 `searchOnReset`，重置后通过同一个 `onSearch` 刷新并回到第一页。自定义字段使用 `SearchFormItem<Query>` 的 `render` 时，`value` 和 `updateValue` 会随 `prop` 推导。任意命名的字段插槽仍需按实际值缩窄类型。

### 动作配置与异步执行

使用稳定的语义 key 继承文案和图标。返回 Promise 的回调由组件管理加载状态和执行锁。

```ts
const actions = defineActions([
  { key: 'save', onClick: () => saveCurrentUser() },
  { key: 'refresh', disabled: () => loading.value, onClick: reload },
  { key: 'publish', label: '发布', cooldownMs: 500, onClick: publishUsers },
  {
    key: 'more',
    dropdown: [{ key: 'delete', label: '删除选中项', onClick: deleteUsers }],
  },
])
```

普通动作和下拉子项的 `key` 精确匹配 `save`、`submit`、`confirm`、`delete` 或 `remove` 时，默认启用 300 ms 冷却。首次激活立即执行，窗口内的重复操作直接忽略。其他动作支持连续操作。可在动作或下拉子项上用 `cooldownMs` 指定正的有限毫秒值。设置 `0` 或无效值时，本次激活跳过冷却计时。失败后可立即重试。

同一 ActionBar 中的重复 key 共享执行锁和冷却，重建动作对象或切换左右分组会保留稳定 key 的状态。无 key 时按分组和位置识别，动态列表应显式提供 key。下拉子项独立冷却，并共享父动作的异步执行锁。加载指示只跟随执行中的任务，`autoLoading: false` 可隐藏自动加载指示，执行锁继续生效。

`action-click`／`dropdown-click` 通知已接受的激活，异步命令放在会等待 Promise 的动作 `onClick`。失败发出 `action-error(error, action, item?)`，原始错误继续交给 Vue `errorHandler`／错误捕获边界。`buttonProps.disabled/loading` 与动作状态合并。普通按钮的 `buttonProps.onClick` 观察已接受的原生点击。下拉触发按钮的打开和关闭继续遵循禁用和加载状态，子项冷却期间仍可操作触发按钮。表格行操作复用轻量执行锁。

## C_Map 推荐用法

`C_Map` 统一以 `[纬度, 经度]` 接收中心点和标记坐标；切换高德地图时会在组件内部转换为其要求的 `[经度, 纬度]`，使用侧无需维护两套数据。非法标记会被隔离，组件只清理自己创建的 Marker，不会误删通过 `ready` 事件添加的业务图层。

```vue
<script setup lang="ts">
  import { ref } from 'vue'
  import {
    C_Map,
    type MapExpose,
    type MapMarker,
  } from '@robot-admin/element-plus-components/C_Map'
  import '@robot-admin/element-plus-components/C_Map/style.css'

  const mapRef = ref<MapExpose>()
  const markers: MapMarker[] = [
    { id: 'beijing', lat: 39.9042, lng: 116.4074, popup: '北京' },
  ]
</script>

<template>
  <C_Map
    ref="mapRef"
    :markers="markers"
    fit-markers-on-init
    :tile-config="{ maxZoom: 18 }"
    @error="reportError"
  />
  <button @click="mapRef?.fitToMarkers({ maxZoom: 14 })">定位全部标记</button>
</template>
```

组件实例提供 `getMap()`、`refresh()` 和 `fitToMarkers()`，适合标签页显示、容器尺寸变化和业务图层扩展。OpenStreetMap 模式会在组件内部兼容 Leaflet 的 ESM 命名空间和 CommonJS `default` 形态，宿主无需为正确性配置整包预构建。使用 `map-type="amap"` 时必须提供 `amap-key`；2021-12-02 之后申请的 Key 还必须按[高德官方安全密钥说明](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode)配置 `:amap-security-config="{ serviceHost: '/_AMapService' }"`（生产推荐，由服务端代理保管安全密钥），或仅在开发环境传 `{ securityJsCode: '...' }`。安全配置会在 SDK 脚本加载前写入，并拒绝同页混用不同 Key。宿主应用还需在 CSP 的 `script-src` 中允许 `https://webapi.amap.com`，同时在高德控制台配置域名白名单和配额限制。

`C_Date`、`C_Time`、`C_Menu`、`C_FormSearch` 均支持标准 `v-model`。组件可直接放在没有 `NMessageProvider` / `NDialogProvider` 的页面；如需统一提示、确认和文案，可在安装时传入 `feedback`、`locale`、`form` 与 `table.defaults`。

独立 `C_Date` 默认使用格式化日期字符串。独立 `C_Time` 默认使用时间戳，需要直接绑定如 `08:30` 的业务值时，使用 `<C_Time v-model="start" mode="single" value-mode="formatted" />`。范围模式支持先选一端，值为 `[string | null, string | null]`。可用 `format` 设置显示格式，用 `value-format` 单独设置存储格式。

表单的 `datePicker`、`daterange` 和 `timePicker` 默认保留时间戳。改用字符串时声明 `valueMode: 'formatted'`，并通过 `attrs.valueFormat` 指定接口格式。例如 `{ prop: 'delivery', type: 'datePicker', valueMode: 'formatted', attrs: { valueFormat: 'yyyy-MM-dd' } }`。同一字段配置可传给 `C_Form` 或 `C_FormModal`。

表格日期列使用 `editType: 'date'` 与 `editProps: { valueMode: 'formatted', valueFormat: 'yyyy-MM-dd' }`。单元格、整行和弹窗编辑都会保留字符串。

## C_Captcha 服务端校验

验证码入口使用组件库内置 SVG 状态图标，不依赖操作系统 Emoji 或在线图标服务；默认、校验中、成功和失败状态均保持一致的尺寸与语义颜色。`C_Login` 会把验证入口放在提交按钮之前并显示明确操作文案，同时透传 `captcha-visible-change`，宿主可在拼图交互期间暂停高开销背景动画。品牌接入可在外层通过 `--cc-height`、`--cc-radius`、`--cc-color`、`--cc-icon-color`、`--cc-bg`、`--cc-bg-hover`、`--cc-border`、`--cc-border-hover` 和 `--cc-focus` 调整外观，无需穿透组件内部 DOM。

默认本地模式仅证明浏览器内的拼图交互已经完成，不能作为登录、支付等敏感操作的安全凭证。生产场景应传入 `verifier`，并开启 `require-server-verification`；组件会处理超时、取消和竞态，只在独立的服务端/验证码提供商确认后发出 `success`。请求中的 `token`、`timestamp` 都由客户端生成，只能用于关联和日志，服务端绝不能把它们本身当作可信证明。

需要国内网络可用且长期免费的方案时，可显式选择开源 MIT 的 ALTCHA 自托管模式。该模式仅在使用时懒加载，不增加默认拼图入口的首屏执行成本；组件会强制服务端校验，缺少 `challenge-url` 或 `verifier` 时失败关闭。应用后端必须签发新鲜的一次性挑战、验证 PoW payload、阻止重放并限流；密钥只存于服务端。

```vue
<C_Captcha
  provider="altcha"
  challenge-url="/api/auth/captcha/challenge"
  :verifier="
    async ({ token, signal }) => {
      const response = await fetch('/api/auth/captcha/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ payload: token }),
        signal,
      })
      return response.json() // { valid: boolean, token: '服务端一次性登录令牌' }
    }
  "
/>
```

```vue
<C_Captcha
  require-server-verification
  :verification-timeout="8000"
  :verifier="
    async ({ signal }) => {
      // providerProof 必须来自服务端或可信验证码提供商，不能由本地拼图结果伪造。
      const providerProof = await obtainTrustedCaptchaProof({ signal })
      const response = await fetch('/api/captcha/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerProof }),
        signal,
      })
      return response.json() // { valid: boolean, token: 'server-issued-token' }
    }
  "
  @verify-error="reportError"
/>
```

开启 `require-server-verification` 后，成功响应必须包含服务端 token。该 token 应短期、一次性使用，并绑定当前会话或业务请求。`C_Login` 可通过 `captchaProvider`、`captchaChallengeUrl`、`captchaVerifier`、`requireCaptchaServerVerification` 和 `captchaVerificationTimeout` 透传同一安全策略，并在 `submit` 数据中通过 `captchaType` 与 `captchaVerifiedBy` 标识验证类型和来源。更多边界说明见 [SECURITY.md](../../SECURITY.md)。

`C_Login` 的“记住我”只保存用户名，不保存密码。短信验证码仅对格式正确的手机号触发事件；组件会立即开始本地倒计时，发送结果和服务端限流仍由宿主处理。`C_City` 在首次打开时才加载城市索引，字母跳转只作用于当前实例；默认触发器、字母和城市项均可用键盘操作。

## 表格加载态

`C_Table` 默认显示跟随主题主色的数据光环 SVG 加载动画：环形轨道、数据行和细光束提示等待状态，保留已有数据，并遵循系统减少动态效果设置，无需页面配置。内置异步展开行同样复用 `C_Loading`；自定义展开内容仍由使用侧决定展示。可通过 `loading` 插槽替换默认内容。独立的 `C_Loading` 支持 `size`（16–120，默认 48）、`label`（可选说明）和 `color`（可选颜色）；原生 `NSpin` 使用时请关闭旋转，避免 SVG 整体转动：

```vue
<NSpin :show="loading" :size="48" :rotate="false">
  <template #icon><C_Loading /></template>
  <section>页面内容</section>
</NSpin>
```

## C_Draggable 键盘排序

有多项且允许排序时，按 Tab 聚焦项目，再用 Alt + ↑ / ↓ 按列表顺序移动。组件在宿主接收 `v-model` 后把焦点移到新位置，并读出排序结果。键盘移动沿用 `update:modelValue` 和 `list-change`，自定义插槽中的输入框和按钮继续接收自己的按键。

## C_Login 扩展表单

`password-fields` 插槽位于密码输入框下方，提供 `username`、`loading`，可配置工作空间或其他业务字段。`username-change` 在初始预填、恢复记住的账号和输入变化时同步触发。宿主通过 `submitDisabled` 阻止扩展字段尚未就绪时的按钮与回车提交；`loading` 期间凭据输入禁用。公司查询、成员关系和权限始终由宿主认证服务处理，组件不保存业务上下文。

## 页面切换加载

路由生命周期只需要关联 `start()` / `finish(id)`；动画、主题和减少动态效果由组件库处理。默认延迟 160ms 显示，快速切换不闪烁，旧任务完成不会关闭新任务。

```vue
<C_PageLoading :show="loading.visible.value" />
```

```ts
import { createPageLoading } from '@robot-admin/element-plus-components/C_PageLoading'
const loading = createPageLoading({ delay: 160 })
const id = loading.start()
// 路由完成、取消或失败后
loading.finish(id)
```

## 应用级扩展与迁移

`createHighlight()`、`setupHighlight()` 各自持有独立高亮实例；组件中的 `useHighlight()` 读取应用注入，独立调用创建新的 API。默认不写入 `window.hljs`，只有兼容旧窗口用法时显式开启 `exposeToWindow: true`。

全量插件为每个应用持有独立表单 registry。已有全局 `registerRenderer()` 用法应迁移到 `createFormRendererRegistry()` 与插件的 `formRenderers` 选项；子路径接入可以显式提供 `FORM_RENDERER_REGISTRY_KEY`。示例、优先级和所有权规则见[架构与隔离](../architecture.md)。

### 业务模型与公开类型（0.18）

使用侧定义业务模型，组件负责保留其类型，无需继承 `DataRecord`、`SearchFormParams` 或 `TreeNodeData`。这些宽松默认类型用于动态配置；继承字符串索引会削弱字段拼写检查。

- 表单继续使用 `defineFormOptions<Model>(...)`；字段初值和 `valueWhen` 返回值与 `prop` 关联，空值应在业务模型中如实声明。递归模型支持有限深度的常用字段路径，避免类型循环展开。
- 搜索从 `v-model` 推导查询模型，字段名、配置回调与事件同步保留类型；日期范围可使用 `SearchDateRangeValue`。`config.onSearch` 可以直接返回请求 Promise，无需额外包装。
- 表格用 `defineTableColumns<Row>(...)` 校验业务字段；父子表使用 `TableConfig<Row, Child>`、`TableInstance<Row, Child>`。配置、模板事件及公开实例保留父子记录类型，展开回调直接获得 `Child[]` 与 `ChildSelectionState`。
- 树、拖拽与穿梭框由 `data` / `modelValue` 推导业务项，回调与插槽无需强制断言。业务扩展字段仍由项目模型定义。
- 日期/时间推荐 `mode` 加标准 `v-model`；静态模式推导单值或范围，动态模式保留联合值类型。旧别名继续兼容。
- 工作流节点可通过 `node.type` 直接缩窄对应 `node.data`。复杂组件可导入 `WorkflowExpose`、`DiagramExpose`、`GanttExpose`，甘特配置和布局上下文沿用 SDK 的准确类型；业务任务属性通过扩展 `GanttTask` 定义。同构任务声明 `children?: MyTask[]`；异构后代在回调中保留联合，按业务判别字段缩窄。SDK 编辑后的任务日期为 `string | Date`。

CRUD 控制器只需满足结构契约；`@robot-admin/request-core` 0.6.3 起可直接接收组件列，无需应用内列转换器。组件库与请求包保持独立依赖关系。

明确业务模型启用动态增行时，提供已有 `dynamicRows.defaultRowData` 工厂返回完整记录和合法唯一主键；`false` 仍可直接关闭。工厂主键不会被组件改成字符串。复制使用字符串主键时保留原业务字段、从工厂取得新主键；函数主键场景由工厂接收可选原行副本并返回完整新记录。缺失、重复或无效主键会反馈失败并保持原数据。宽松动态记录继续支持原有空行简写。

## 面包屑与目录导航

`C_Breadcrumb` 默认根据当前路由生成路径；父级点击展开目录，末项标识当前页。可选 `menus` 直接接收宿主已授权的菜单（`path/key`、`label/meta.title`、`children`），无需转换成 Naive UI 菜单选项。

```vue
<C_Breadcrumb
  :menus="permissionStore.showMenuListGet"
  :label-formatter="translateRouteTitle"
  :show-icon="settingsStore.showBreadcrumbIcon"
  @select="navigateTo"
/>
```

组件只发出 `select(path)`，不执行路由跳转或权限请求。传入 `menus`（包括空数组）后，目录仅使用这份数据；隐藏项、无标题占位和不可直接跳转的动态参数叶页不进入快捷导航。隐藏详情页仍保留当前路径，显式 `meta.breadcrumb: false` 可隐藏对应层级。未传 `menus` 时继续使用路由子项；原生路由表并非权限边界，业务项目应传入与侧栏同源的授权菜单。

已有 `items` 手动路径继续优先，标签沿用传入值并接受只读嵌套数据，`disabled` 对目录整支生效。完整路径在窄容器中自动收拢，保留当前页；目录支持方向键、Home/End、Enter/Space 和 Escape。颜色跟随 Naive 主题，浮层中的通用文案使用既有组件国际化服务。组件不保存菜单快照、不读取应用 Store，也不改写传入数据。

## 状态一致性与资源边界（0.21）

- 表单 `action` / `action-extra` 插槽直接提供当前业务模型，字段名 `value` 没有特殊含义。
- 搜索折叠仅隐藏字段，字段保持挂载及校验；失败自动展开。`show: false` 才移除该字段的渲染与校验注册。大型自定义控件会在折叠状态初始化，应按业务配置实际需要的字段。
- 表格全部展开在换数据或卸载后失效；子表禁选、父级数量上限、strict 联动与选择事件保持同一约束。
- Menu 的路由模式事件仍为字符串路径；原生 `options` 支持字符串和数字 key，`0` 有效，`1` 与 `'1'` 不合并。
- Chat 按会话保留草稿，发送后清空当前草稿；移除联系人清理旧草稿，最多缓存最近 50 个非空会话。
- ER 的节点拖动与 Workflow 的拖动、连接、删除会同步外部快照；父级回填不再次触发用户变更事件。
- Login 的人机验证门禁适用于密码模式；短信模式使用自己的字段规则及验证码提交事件。

`C_GlobalSearch` 的 `menuItems()` 可读取响应式授权菜单。最近访问的菜单按键匹配当前数据，菜单移除后历史入口随之隐藏，仍可使用旧版纯文本查询。

`C_CollapsePanel` 可通过 `v-model:active-keys` 受控使用。监听 `update:activeKeys` 可决定是否接受切换，`change`、`expand`、`collapse` 和持久化以实际生效的键为准。

`C_FullCalendar` 配合 `v-model:events` 使用时，可监听 `@event-dropped` 和 `@event-resized` 观察拖动和时段调整，内置写回会先更新事件。需要接管写回或调用 FullCalendar 的 `revert()` 时，再配置 `config.eventDrop` 或 `config.eventResize`。旧有的 `@event-updated` 仍会在内置时段调整后发出。

### 上传、文档和长列表

`C_Upload.concurrency` 统一限制普通上传与分片上传请求。取消、移除和卸载会停止后续哈希读取并释放排队任务；已经开始的单次 Blob 读取完成后不再处理结果。业务自行提供的校验、合并回调仍由业务负责其网络生命周期。

同一文件的恢复与传输重试复用 `beforeUpload` 处理后的文件和首次传输的分片尺寸。服务端通过 `uploadedChunksQuery` 返回已上传索引时，须保证这些索引使用同一分片尺寸，跨上传实例也遵循此约定。

在同一编辑弹窗切换记录时，调用上传实例的 `replaceFileList(record.attachments)`。它会废弃上一条记录尚未返回的文件选择结果和拖入目录，取消上传任务，再回填新记录的附件。`defaultFileList` 用于首次初始化。`clearAll()` 使用同样的取消路径。

普通单文件模式一次只接收一个符合 `accept` 的文件，点击、拖放和粘贴一致。需要接收整个目录时开启 `directory`；需要限制整个列表的数量时使用 `maxCount`。

Excel 保留原始值、单元格类型和工作簿格式，不把文本编号转换为数值，也不自行舍入小数。工作表数据在首次打开时展开，默认文件预算 32 MiB、每表 100000 格；超限明确提示下载原文件，不静默截断。可使用一个配置调整预算：

```vue
<C_FilePreview
  :file="file"
  :preview-limits="{ maxBytes: 64 * 1024 * 1024, maxCells: 200000 }"
/>
```

预算必须是有限安全正整数。远程 Excel 会在读取响应时执行字节上限，超限立即取消读取。工作簿解压后的内存消耗取决于文件内容。

支持模块 Worker 的浏览器由随包分发的 Worker 解析 Excel。工作簿只在后台保留一份，打开工作表时才送回表格数据。浏览器无法启动 Worker 时沿用普通解析方式。关闭预览或更换文件会终止当前 Worker。

宽表按需增加列分页，跨页合并单元格仍会显示原值。工作表超出预览上限时，可以继续打开同一文件内的其他工作表。

`C_FilePreview` 的远程 URL 支持 HTTPS 和同源 HTTP。通过 `v-model:show` 控制浮层时，关闭会释放当前预览资源。打开期间切换文件源会刷新预览，过期的加载结果会被丢弃。

WaterFall 会在哨兵持续可见时继续补页，每轮最多自动请求 5 页，避免空响应循环。达到上限后可点击“继续加载”；自定义 `footer` 插槽获得 `paused` 和 `loadMore`。使用侧继续维护 `loading` 和 `noMore`。

Draggable 默认只在自身排序。需要跨列表拖动时，在相关实例上显式设置相同 `group`；此前依赖隐式 `default` 分组的页面应补上该属性。

### 视频协议与通知预览

视频默认支持 MP4/HLS。DASH/FLV 需要通过 `sourceAdapters` 提供按需加载、兼容 xgplayer 接口的播放器构造器；缺少适配器会进入错误状态并发出 `error`，不再尝试当作普通 MP4 播放。协议 SDK 的依赖与授权由使用该协议的项目管理。

`C_NotificationCenter.categoryOptions` 只定制已有 `all/system/business/alarm` 分类的标签和顺序，不扩展消息领域协议。`filters` 插槽提供 `{ controller }`，`item` / `item-actions` 提供 `{ message, index, busy, select, read, remove }`，可组合独立筛选和业务操作。异步操作应沿用提供的回调以保留 busy/错误处理。

审批命令、租户、权限和后端协议由宿主管理。Robot_Admin 的企业消息使用领域 Store 与自己的通知铃铛；本包提供可复用的通知展示与交互，二者的能力边界不同。

### 简单组件配置与瀑布流业务类型

`BarcodeProps`、`CascadeProps`、`ProgressProps`、`StepsProps`、`CodeProps`、`EditorProps`、`MarkdownProps` 与组件共用同一份声明，可从根入口或各组件子路径导入。提取公共配置时直接使用 `satisfies`，不必从组件实例反推类型，也不需要配置工厂：

```typescript
import type { CodeProps } from '@robot-admin/element-plus-components/C_Code'
const code = {
  code: 'const value = 1',
  language: 'typescript',
} satisfies CodeProps
// <C_Code v-bind="code" />
```

`C_WaterFall` 从 `items` 自动推导事件和 `item` 插槽的业务字段；普通业务接口无需索引签名或额外类型转换。`useWaterFallLayout` 保留来源业务类型，并沿用原有深只读代理和嵌套 Ref 解包行为，事件、插槽与布局读取保持一致。`WaterFallProps<T>` / `WaterFallEmits<T>` / `WaterFallSlots<T>` 可用于提取配置或封装，常规模板无需显式填写泛型。`footer` 插槽继续提供 `status`、`paused`、`loadMore`。

时间线标签的 `type` 支持 `default/success/warning/error/info`，颜色跟随当前主题；未指定和历史自定义字符串保留默认主色。`C_Skeleton.repeat` 用于 `text/card/image`，列表数量继续由 `list.items` 控制。
