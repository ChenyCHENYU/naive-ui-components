import type { HTMLAttributes, VNodeChild } from 'vue'
import type { ComponentDensity } from '../../core/density'

export type TreeKey = string | number
export type TreeMode = 'menu' | 'file' | 'org' | 'custom'
export type StatusType = 'success' | 'warning' | 'error' | 'info'
export type ButtonType = 'primary' | 'info' | 'warning' | 'error' | 'default'

/** Custom fields are allowed; keyField/labelField select the actual identity and label. */
export interface TreeOption extends Record<string, unknown> {
  key?: TreeKey
  label?: string
  checkboxDisabled?: boolean
  disabled?: boolean
  isLeaf?: boolean
  prefix?: () => VNodeChild
  suffix?: () => VNodeChild
  id?: TreeKey
  children?: TreeOption[]
}
export interface TreeNodeData extends TreeOption {
  name?: string
  type?: string
  children?: TreeNodeData[]
}
export interface DropInfo<T extends object = TreeOption> {
  node: T
  dragNode: T
  dropPosition: 'before' | 'inside' | 'after'
  event: DragEvent
}
export interface StatusConfig {
  field: string
  values: Record<string | number, { text: string; type: StatusType }>
}
export interface ActionConfig<T extends object = TreeNodeData> {
  key: string
  text: string
  icon: string
  type?: ButtonType
  show?: (node: T) => boolean
  disabled?: boolean | ((node: T) => boolean)
  loading?: boolean | ((node: T) => boolean)
  confirm?: string
}
export interface TreeNodeIcon {
  name: string
  size?: number | string
  color?: string
}
export interface IconConfig<T extends object = TreeNodeData> {
  default?: string
  typeMap?: Record<string, string>
  colorMap?: Record<string, string>
  /** null 隐藏图标；undefined 继续使用 iconField/typeMap/default。 */
  resolve?: (
    context: TreeNodeRenderContext<T>
  ) => string | TreeNodeIcon | null | undefined
}

/** 路径按根节点到命中节点排列；路径不代表各级的完整子项列表。 */
export interface TreeSearchSource<T extends object = TreeNodeData> {
  request: (context: {
    search: string
    signal: AbortSignal
    limit: number
  }) => Promise<readonly (readonly T[])[]>
  /** 根据唯一键恢复一个尚未加载的节点及其祖先。 */
  resolve?: (key: TreeKey, signal: AbortSignal) => Promise<readonly T[] | null>
  /** 返回该节点的完整直接子项；与搜索补入的部分路径严格区分。 */
  load?: (node: T, context: { signal: AbortSignal }) => Promise<readonly T[]>
  debounce?: number
  minChars?: number
  limit?: number
  /** 身份或业务范围改变时取消旧请求并丢弃远程覆盖层。 */
  scope?: string | number
}
type MaybeArray<T> = T | T[]
type TreeUpdateHandler<T extends object, A extends TreeUpdateMeta['action']> = (
  keys: TreeKey[],
  options: Array<T | null>,
  meta: TreeUpdateMeta<T, A>
) => void
type TreeDragHandler<T extends object> = (info: {
  node: T
  event: DragEvent
}) => void

export type TreeCheckStrategy = 'all' | 'parent' | 'child'
type TreeNodeClickBehavior =
  'toggleSelect' | 'toggleExpand' | 'toggleCheck' | 'default' | 'none'

/** 树交互配置与节点回调使用同一个业务类型，独立于底层控件。 */
export interface TreeNativeProps<T extends object = TreeNodeData> {
  keyField?: string
  labelField?: string
  childrenField?: string
  disabledField?: string
  checkable?: boolean
  multiple?: boolean
  cascade?: boolean
  checkStrategy?: TreeCheckStrategy
  allowCheckingNotLoaded?: boolean
  selectable?: boolean
  disabled?: boolean
  virtualScroll?: boolean
  accordion?: boolean
  expandOnClick?: boolean
  expandOnDragenter?: boolean
  draggable?: boolean
  showLine?: boolean
  blockLine?: boolean
  blockNode?: boolean
  showIrrelevantNodes?: boolean
  cancelable?: boolean
  keyboard?: boolean
  animated?: boolean
  ellipsis?: boolean
  indent?: number
  checkboxPlacement?: 'left' | 'right'
  themeOverrides?: { nodeHeight?: string; nodeWrapperPadding?: string }
  pattern?: string
  defaultExpandAll?: boolean
  defaultExpandedKeys?: TreeKey[]
  defaultSelectedKeys?: TreeKey[]
  defaultCheckedKeys?: TreeKey[]
  expandedKeys?: TreeKey[]
  selectedKeys?: TreeKey[]
  checkedKeys?: TreeKey[]
  indeterminateKeys?: TreeKey[]
  watchProps?: Array<
    'defaultCheckedKeys' | 'defaultSelectedKeys' | 'defaultExpandedKeys'
  >
  filter?: (pattern: string, node: T) => boolean
  onLoad?: (node: T) => Promise<unknown>
  getChildren?: (node: T) => unknown
  renderLabel?: (context: TreeNodeRenderContext<T>) => VNodeChild
  renderPrefix?: (context: TreeNodeRenderContext<T>) => VNodeChild
  renderSuffix?: (context: TreeNodeRenderContext<T>) => VNodeChild
  renderSwitcherIcon?: (context: {
    expanded: boolean
    selected: boolean
    option: T
  }) => VNodeChild
  nodeProps?: (context: {
    option: T
  }) => HTMLAttributes & Record<string, unknown>
  allowDrop?: (info: {
    dropPosition: DropInfo['dropPosition']
    node: T
    phase: 'drag' | 'drop'
  }) => boolean
  checkOnClick?: boolean | ((node: T) => boolean)
  overrideDefaultNodeClickBehavior?: (info: {
    option: T
  }) => TreeNodeClickBehavior
  onDrop?: MaybeArray<(info: DropInfo<T>) => void>
  onDragenter?: MaybeArray<TreeDragHandler<T>>
  onDragleave?: MaybeArray<TreeDragHandler<T>>
  onDragend?: MaybeArray<TreeDragHandler<T>>
  onDragstart?: MaybeArray<TreeDragHandler<T>>
  onDragover?: MaybeArray<TreeDragHandler<T>>
  onUpdateExpandedKeys?: MaybeArray<
    TreeUpdateHandler<T, 'expand' | 'collapse' | 'filter'>
  >
  'onUpdate:expandedKeys'?: MaybeArray<
    TreeUpdateHandler<T, 'expand' | 'collapse' | 'filter'>
  >
  onUpdateSelectedKeys?: MaybeArray<TreeUpdateHandler<T, 'select' | 'unselect'>>
  'onUpdate:selectedKeys'?: MaybeArray<
    TreeUpdateHandler<T, 'select' | 'unselect'>
  >
  onUpdateCheckedKeys?: MaybeArray<TreeUpdateHandler<T, 'check' | 'uncheck'>>
  'onUpdate:checkedKeys'?: MaybeArray<TreeUpdateHandler<T, 'check' | 'uncheck'>>
  onUpdateIndeterminateKeys?: MaybeArray<
    (keys: TreeKey[], options: Array<T | null>) => void
  >
  'onUpdate:indeterminateKeys'?: MaybeArray<
    (keys: TreeKey[], options: Array<T | null>) => void
  >
}
export interface TreeRenderContext<T extends object = TreeOption> {
  option: T
  checked: boolean
  selected: boolean
}
/** 包装层提供的节点状态；旧 TreeRenderContext 的三字段构造继续兼容。 */
export interface TreeNodeRenderContext<
  T extends object = TreeOption,
> extends TreeRenderContext<T> {
  expanded: boolean
  isLeaf: boolean
  loading: boolean
}
export interface TreeUpdateMeta<
  T extends object = TreeOption,
  A extends
    | 'select'
    | 'unselect'
    | 'check'
    | 'uncheck'
    | 'expand'
    | 'collapse'
    | 'filter' =
    | 'select'
    | 'unselect'
    | 'check'
    | 'uncheck'
    | 'expand'
    | 'collapse'
    | 'filter',
> {
  node: T | null
  action: A
}
export interface TreeProps<T extends object = TreeNodeData> {
  /** Business interfaces need no string index signature; fields are selected by config. */
  data: readonly T[]
  mode?: TreeMode
  /** Native tree capabilities; explicit wrapper props have priority. */
  treeProps?: TreeNativeProps<T>
  density?: ComponentDensity
  keyField?: string
  labelField?: string
  childrenField?: string
  searchPattern?: string
  searchable?: boolean
  searchPlaceholder?: string
  searchSource?: TreeSearchSource<T>
  /** 常用原生能力可直接配置；未传时继续使用 treeProps 和原生默认值。 */
  checkable?: boolean
  multiple?: boolean
  cascade?: boolean
  checkStrategy?: TreeCheckStrategy
  selectable?: boolean
  disabled?: boolean
  virtualScroll?: boolean
  accordion?: boolean
  expandOnClick?: boolean
  draggable?: boolean
  showLine?: boolean
  showToolbar?: boolean
  addable?: boolean
  addText?: string
  refreshable?: boolean
  iconField?: string
  typeField?: string
  iconConfig?: IconConfig<T>
  statusConfigs?: StatusConfig[]
  actions?: ActionConfig<T>[]
  defaultExpandAll?: boolean
  defaultExpandedKeys?: TreeKey[]
  defaultSelectedKeys?: TreeKey[]
  defaultCheckedKeys?: TreeKey[]
  expandedKeys?: TreeKey[]
  selectedKeys?: TreeKey[]
  checkedKeys?: TreeKey[]
}
type TreeScrollOptions = { behavior?: ScrollBehavior; debounce?: boolean }
export interface TreeScrollTo {
  (x: number, y: number): void
  (
    options: TreeScrollOptions &
      (
        | { left?: number; top?: number }
        | { index: number }
        | { key: TreeKey }
        | { position: 'top' | 'bottom' }
      )
  ): void
}

export interface TreeExpose<T extends object = TreeNodeData> {
  expandAll: () => void
  collapseAll: () => void
  selectNode: (key: TreeKey) => void
  clearSelection: () => void
  setCheckedKeys: (keys: TreeKey[]) => void
  clearChecked: () => void
  getSelectedNode: () => T | null
  getCheckedData: () => { keys: TreeKey[]; options: Array<T | null> }
  getIndeterminateData: () => { keys: TreeKey[]; options: Array<T | null> }
  scrollTo: TreeScrollTo
  /** 展开已知路径，或经 searchSource.resolve 恢复未知节点。 */
  locate: (key: TreeKey) => Promise<boolean>
  locateMatch: (index: number) => Promise<boolean>
  nextMatch: () => Promise<boolean>
  previousMatch: () => Promise<boolean>
  retrySearch: () => Promise<void>
  searchLoading: boolean
  searchError: unknown
  searchMatchCount: number
  searchMatchIndex: number
  /** Vue 公开实例会解包顶层 Ref；这些属性直接读取数组。 */
  expandedKeys: TreeKey[]
  selectedKeys: TreeKey[]
  checkedKeys: TreeKey[]
}
export interface TreeEmits<T extends object = TreeNodeData> {
  'update:searchPattern': [pattern: string]
  'update:expandedKeys': [
    keys: TreeKey[],
    options: Array<T | null>,
    meta: TreeUpdateMeta<T>,
  ]
  'update:selectedKeys': [
    keys: TreeKey[],
    options: Array<T | null>,
    meta: TreeUpdateMeta<T>,
  ]
  'update:checkedKeys': [
    keys: TreeKey[],
    options: Array<T | null>,
    meta: TreeUpdateMeta<T>,
  ]
  'node-select': [node: T | null, selectedKeys: TreeKey[]]
  'node-action': [action: string, node: T]
  'node-drop': [info: DropInfo<T>]
  'load-error': [error: unknown, node: T]
  'search-error': [error: unknown]
  add: [parentNode?: T]
  refresh: []
}
export interface TreeSlots<T extends object = TreeOption> {
  'toolbar-actions'?: () => VNodeChild
  label?: (context: TreeNodeRenderContext<T>) => VNodeChild
  prefix?: (context: TreeNodeRenderContext<T>) => VNodeChild
  suffix?: (context: TreeNodeRenderContext<T>) => VNodeChild
  empty?: () => VNodeChild
}
