# C_Tree 树状态与交互

`C_Tree` 提供搜索、工具栏、菜单／文件／组织预设和节点操作。交互层统一处理受控状态、级联勾选、键盘、拖拽和按需加载，使用 Element Plus 控件和虚拟列表展示。

## 最小接入与密度

```vue
<C_Tree
  v-model:selected-keys="selected"
  :data="departments"
  density="compact"
  :addable="false"
  :refreshable="false"
  @node-select="loadDepartmentRecords"
/>
```

默认字段仍是 `id`、`name`、`children`，已有调用不需要改数据。`data` 接受普通业务对象数组，不要求业务 interface 添加字符串索引签名或强制转型。身份、标题和子级字段由 `keyField/labelField/childrenField` 映射；普通模式直接消费原生节点，显式远程搜索模式使用下方说明的隔离投影，不修改传入数据。`density="default | compact | comfortable"` 与表单、搜索表单、表格使用同一协议；对应树节点高度为 34/28/40px，工具栏控件使用 default/small/large。

主题颜色继承宿主容器配置的 Element Plus CSS 变量。长标题省略并保留原生 title；操作在悬停和键盘聚焦时显示，在触屏/窄屏始终显示。工具栏按容器宽度换行，不需要为左树右表侧栏写固定搜索宽度。

## 官方能力放进一个 treeProps

```vue
<C_Tree
  v-model:selected-keys="selected"
  v-model:expanded-keys="expanded"
  v-model:checked-keys="checked"
  v-model:search-pattern="keyword"
  :data="departments"
  :tree-props="{
    keyField: 'uuid',
    labelField: 'title',
    childrenField: 'nodes',
    disabledField: 'inactive',
    checkable: true,
    cascade: true,
    checkStrategy: 'child',
    showIrrelevantNodes: false,
    expandOnClick: true,
  }"
/>
```

`treeProps` 采用组件库导出的 `TreeNativeProps<T>`。`multiple`、`allowDrop`、`nodeProps`、`overrideDefaultNodeClickBehavior`、`getChildren`、`renderSwitcherIcon` 和 `indeterminateKeys` 共同使用当前业务节点类型。

**配置优先级**：显式包装层属性 > `treeProps` > `mode` 预设 > 包装层默认值。这个优先级适用于重叠的字段、拖拽、连线、默认状态与受控状态。`actions: []` 能明确关闭预设操作；`draggable: false`、`showLine: false` 能覆盖菜单预设。图标 `typeMap/colorMap` 按键合并。`treeProps.themeOverrides` 能覆盖密度对应的原生节点高度。

新增状态不受控时，保留 `defaultSelectedKeys/defaultExpandedKeys/defaultCheckedKeys` 的初始化语义；后续要响应外部变更请使用三个 `v-model`。官方的 `watchProps` 也被保留。外部替换数据时，包装层保留 key 状态，不裁剪暂时不在当前数据中的受控 key，适用于分批加载和恢复选择。

`defaultExpandAll`、工具栏和实例 `expandAll()` 只展开已经加载的父节点，避免一次操作递归拉取整棵后端树。非受控“全部展开”期间新出现的已加载父节点会加入展开；手动折叠后不再自动打开。受控时新增节点的展开 keys 由父组件维护。本地搜索建议展开命中节点的祖先，清空搜索时恢复进入筛选前的展开状态。

`searchPattern` 是真正受控值：空字符串表示清空。未提供时搜索框使用内部状态。若在 `treeProps.pattern` 中控制关键词，同样通过 `update:searchPattern` 接收输入。

## 事件与方法

三个 `update:selectedKeys`、`update:expandedKeys`、`update:checkedKeys` 都保留官方的 `(keys, options, meta)`。`meta` 保留操作节点和 select/unselect、expand/collapse/filter、check/uncheck 动作；实例命令没有具体操作节点时 `meta.node` 为 null。已有 `node-select`、`node-action`、`node-drop`、`add`、`refresh` 保留。

`treeProps` 内的更新回调会收到同一份节点和事件信息。不要把同一个业务副作用同时绑定到包装事件和原生回调。

实例提供：

- `expandAll()`、`collapseAll()`、`selectNode(key)`、`clearSelection()`。
- `setCheckedKeys(keys)`、`clearChecked()`；输入 keys 交给官方级联/半选规则，不自行模拟“全选所有后端节点”。
- `getSelectedNode()`、`getCheckedData()`、`getIndeterminateData()`。
- 官方 `scrollTo()` 的所有重载，以及 `expandedKeys/selectedKeys/checkedKeys` 引用。

`getCheckedData()` 返回官方的完整已勾选数据；`checkStrategy` 影响更新回调 keys，二者不能假设恒等。受控模式下实例方法发出更新建议，最终状态仍由父组件接受的值决定。

## 渲染与空态

```vue
<C_Tree :data="nodes" :tree-props="{ nodeProps: bindContextMenu }">
  <template #label="{ option, selected, checked }">
    <span>{{ option.name }}</span>
  </template>
  <template #suffix="{ option }"><NodeActions :node="option" /></template>
  <template #empty><EmptyState title="暂无匹配的部门" /></template>
  <template #toolbar-actions><NButton @click="reload">刷新部门</NButton></template>
</C_Tree>
```

`label/prefix/suffix` 插槽优先于 `treeProps.renderLabel/renderPrefix/renderSuffix`，再使用节点自身的 `prefix()/suffix()`，最后使用包装层默认渲染。节点函数继续按原生协议无参数调用。状态标签和预设按钮属于默认渲染，自定义插槽可完全接管；例如自定义 suffix 会替换预设按钮，自定义 label 不影响默认前缀图标。

## 状态图标与组织树展示

已有插槽和三个 renderer 统一提供 `{ option, selected, checked, expanded, isLeaf, loading }`，业务节点类型从 `data` 推导，不需要类型断言。`expanded` 跟随实际生效的展开 keys，受控父组件拒绝展开建议时仍为 false；本地过滤产生的展开也沿用原生更新协议。`isLeaf` 遵循原生语义：节点显式字段优先，否则使用有效的 `children/getChildren`。`loading` 表示当前节点的有效子项加载，涵盖 `treeProps.onLoad` 和 `searchSource.load`，不等同于整树搜索请求状态。

旧的 `TreeRenderContext` 保持三个字段，已有手工构造及回调类型继续可用；需要单独声明完整状态时使用导出的 `TreeNodeRenderContext<Node>`。

```vue
<C_Tree
  :data="departments"
  mode="org"
  key-field="code"
  label-field="title"
  children-field="items"
  type-field="category"
  :icon-config="{
    resolve: ({ option, expanded, selected }) =>
      option.category === 'department'
        ? {
            name: expanded ? 'mdi:folder-open-outline' : 'mdi:domain',
            color: selected ? '#2080f0' : undefined,
          }
        : undefined,
  }"
  :actions="[
    {
      key: 'edit',
      text: '编辑',
      icon: 'mdi:pencil',
      disabled: node => !node.editable,
      loading: node => savingIds.has(node.code),
    },
  ]"
>
  <template #label="{ option, loading }">
    <span :aria-busy="loading">{{ option.title }}</span>
    <ElTag v-if="option.memberCount != null" size="small">
      {{ option.memberCount }} 人
    </ElTag>
  </template>
</C_Tree>
```

`mode="org"` 提供 department/user/manager 图标与新增下级、编辑操作；`typeField` 默认仍为 `type`，可映射业务分类字段。只需要状态图标时配置 `iconConfig.resolve`，无需接管 prefix 插槽。返回值规则：

- 字符串：图标名称；`{ name, size?, color? }`：名称及可选尺寸、颜色，复用 `C_Icon`，默认尺寸仍为 16。
- `undefined`：完整回退旧的 `iconField`（默认 `icon`）→ `typeMap` → `default`；`colorMap` 仍按类型生效。描述符省略颜色/尺寸时同样使用旧默认。
- `null`：明确隐藏默认前缀图标。解析器仅在默认前缀路径运行，不抢占插槽、原生 renderer 或节点自身的 prefix 函数。

`actions[].disabled/loading` 均支持布尔值或 `(node) => boolean`。全树禁用、节点的原生 disabledField、操作禁用和忙碌状态共同约束按钮；忙碌时显示等待并阻止重复操作。弹层确认时重新检查最新 show/disabled/loading，节点被替换、远程投影重建或来源 scope 改变后，旧确认不能操作复用相同 key 的另一个节点。同一响应式节点属性更新仍按最新值判断。组件只发出一次事件，不接管异步业务；使用侧通过 `loading` 维护实际请求周期。

部门人数、岗位、状态可通过 label 和已有 `statusConfigs` 组合；头像使用 prefix 插槽。自定义内容应保持在现有单行高度内；多行卡片需选择非虚拟树或明确设置合适的固定 nodeHeight。树状选择/管理使用 `C_Tree`，连线卡片式组织架构图使用独立 `C_OrgChart`，不混合两套布局和状态引擎。

## 异步加载：保持官方协议和数据所有权

在 `treeProps.onLoad` 中返回 Promise，未加载节点设为 `isLeaf: false`。成功时由使用侧更新响应式树数据，组件显示等待状态。不可变更新树数据时保持 `onLoad` 函数引用稳定。同一节点等待期间刷新无关兄弟节点，重复点击仍沿用已发出的请求。

```vue
<C_Tree
  :data="nodes"
  :tree-props="{ onLoad: loadChildren }"
  @load-error="showLoadFailure"
/>
```

当前节点的请求失败会触发 `load-error(error, node)`，并转为官方支持的 `false` 结果。按官方交互折叠后再次展开即可重试。调用 `collapseAll()`、更换加载函数或卸载后，等待中的加载结果不会再触发展开。

**后端请求的取消和过期写入由请求所有者处理**。包装层无法取消使用侧闭包中已经发出的请求，也无法拦截闭包直接修改数据的行为。切换公司、切换查询、换根节点或卸载时，应取消旧请求，并在提交数据前检查请求代次。例如：

```ts
let generation = 0
let abort = new AbortController()

function invalidateLoads() {
  generation++
  abort.abort()
  abort = new AbortController()
}

async function loadChildren(node: TreeNodeData) {
  const current = generation
  const signal = abort.signal
  try {
    const children = await fetchChildren(node.id, { signal })
    if (signal.aborted || generation !== current) return false
    // 在使用侧基于最新数据不可变更新；不要写回已替换的旧节点引用。
    nodes.value = replaceNodeChildren(nodes.value, node.id, children)
  } catch (error) {
    if (signal.aborted || generation !== current) return false
    throw error
  }
}

onBeforeUnmount(invalidateLoads)
```

示例中的 `fetchChildren/replaceNodeChildren` 是应用自身的请求和树数据更新方法。空结果应写入 `children: []` 并将该节点置为 `isLeaf: true`。搜索已加载数据不能替代服务端全树搜索，未加载节点的权限全选也需要后端契约。

## 大树与验证边界

```vue
<C_Tree
  style="height: 480px"
  :data="nodes"
  density="compact"
  :tree-props="{ virtualScroll: true, animated: false }"
/>
```

空数据和零匹配直接显示 `empty` 插槽或内置空态。匹配和渲染共用节点索引，自定义 `filter` 应保持纯函数。

必须给容器确定的高度。虚拟列表的测量高度取自 `themeOverrides.nodeHeight`，避免给行另加影响测量的外边距。自定义插槽若换行或使用可变高度，需改为非虚拟模式，或保证内容不会超过配置高度。

辅助遍历采用共享迭代索引，避免深层递归及宽树的展开参数溢出；没有深度 watch 和跨数据集的历史节点缓存。这不意味着浏览器渲染无限量节点：大树仍应开启虚拟滚动并按需加载。

组件测试覆盖自定义字段、冻结输入、受控／非受控状态、级联与禁用勾选、节点插槽、选择事件、加载失败重试、并发去重、过期结果和密度。500 节点的虚拟树验证了可见窗口、End 定位和 Enter 选中。节点数据应提供唯一键和无环的父子关系。

## 常用能力直接配置

```vue
<C_Tree
  :data="departments"
  checkable
  cascade
  check-strategy="child"
  virtual-scroll
  :addable="false"
  :tree-props="{ keyboard: true, allowDrop: canDrop }"
/>
```

`checkable/multiple/cascade/checkStrategy/selectable/disabled/virtualScroll/accordion/expandOnClick` 可直接配置。未提供时保留 `treeProps` 值及原有默认行为；显式 `false` 仍优先。其他能力继续使用 `treeProps`，不重复定义一套原生树协议。虚拟树需要可计算的容器高度；节点高度只通过 `themeOverrides.nodeHeight` 调整，不给行增加额外 margin，避免测量与滚动位置不一致。

## 懒树远程搜索与路径定位

当根数据只加载了少量层级，本地 `filter` 无法找到尚未加载的节点。此时可选传 `searchSource`，由服务返回每个命中节点的完整祖先路径，组件负责补入、展开、定位和请求竞态。

```ts
import type { TreeSearchSource } from '@robot-admin/element-plus-components/C_Tree'

interface Department {
  id: number
  name: string
  isLeaf?: boolean
  children?: Department[]
}

const roots: Department[] = [{ id: 0, name: '总部', isLeaf: false }]
const searchSource: TreeSearchSource<Department> = {
  scope: 'company-1',
  request: ({ search, signal, limit }) =>
    departmentApi.searchPaths({ search, limit, signal }),
  resolve: (key, signal) => departmentApi.resolvePath(key, signal),
  load: (node, { signal }) => departmentApi.loadChildren(node.id, signal),
}
```

```vue
<C_Tree
  ref="tree"
  v-model:selected-keys="selected"
  :data="roots"
  :search-source="searchSource"
  :addable="false"
  @search-error="reportSearchFailure"
  @load-error="reportBranchFailure"
/>
```

来源协议：

- `request({search, signal, limit})` 返回 `readonly Department[][]`，每条数组按根→祖先→命中节点排列。例如 `[[总部, 研发部, 前端组], [总部, 质量部]]`；空结果返回 `[]`。后端负责权限、模糊匹配和排序，组件不再用本地字符串规则过滤这些结果。
- `resolve(key, signal)` 可选，返回单条完整路径或 `null`。`tree.locate(key)` 先查已加载树，未知时才调用 resolve；不因一个未知受控 key 自动发请求。
- `load(node, {signal})` 可选，返回节点的**完整直接子项**。路径补入只表示部分子项，不能当成完整分支。程序定位只展开已知路径，不批量加载所有祖先分支；用户后续展开部分分支时才补齐。`load` 存在时接管新来源模式，未配置时仍可用既有 `treeProps.onLoad`。
- `debounce=250`、`minChars=1`、`limit=100`。输入低于门槛或清空即取消搜索；limit 上限 1000，每条路径最多 256 层，重复命中、路径循环、键冲突和无效响应会拒绝并触发 `search-error`。键仍只接受字符串/有限数字，`0` 有效。
- `scope`、来源函数、字段映射或根 `data` 数组替换时，取消旧搜索/定位/分支请求并清除远程覆盖层。源内闭包的身份条件改变时同步更新 scope，避免旧公司路径进入新上下文。卸载和 KeepAlive 停用同样取消；激活后重新查询当前关键词。

远程搜索仅在组件实例内保存隔离视图，不修改 `data`、路径节点或返回数组。自定义 `keyField/labelField/childrenField/getChildren` 继续有效。清空关键词移除匹配列表，保留最近定位的路径及已完整加载分支，便于继续查看选中节点；换源/根数据会清掉这些覆盖。失败保留原始树，可使用状态区“重试”。来源不支持 AbortSignal 时，迟到结果也不会提交。

方法与反馈：

- `locate(key)`、`locateMatch(index)`、`nextMatch()`、`previousMatch()` 均返回 `Promise<boolean>`；前后跳转循环定位当前命中，空结果返回 false。搜索框 Enter/Shift+Enter 定位下一项/上一项，输入法组合期间不触发。
- 定位会请求展开祖先，并在允许选择时选择节点；disabled/selectable 约束继续生效。受控 selected/expanded 仍由父组件决定是否接受更新，组件不越权写入。
- `retrySearch()` 立即重试当前查询；`searchLoading/searchError/searchMatchCount/searchMatchIndex` 提供状态，索引未定位时为 -1。
- 搜索期间显示加载状态、失败与重试；分支补全显示行内加载指示。未知远程键不代表已经有授权；勾选未完全加载树的服务端计算仍需按官方 `allowCheckingNotLoaded/checkStrategy` 语义约定，不自动宣称勾选整棵后端树。

旧的 `treeProps.onLoad` 仍由调用方拥有其请求和写入。新来源的 AbortSignal 只能取消遵循该信号的来源函数，无法阻止旧 onLoad 闭包直接写业务数据；旧模式继续使用前文的代次保护。

## 搜索预览与加载竞态

搜索成功后会一次性展开命中祖先并滚动到首项，仅做预览，不自动选择或触发业务 `node-select`；使用前后按钮或 Enter 后才定位并选择。加载期间调用 `collapseAll()`、折叠单节点或外部受控折叠，迟到子项可以缓存，但不会重新展开；一个节点的折叠不影响兄弟节点的有效加载。既有 onLoad 的在途请求按原始业务节点去重，搜索投影更新不会重复调用它。
