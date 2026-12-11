import type { VNodeChild } from 'vue'
import type {
  TreeKey,
  TreeNativeProps,
  TreeRenderContext,
  TreeScrollTo,
} from './types'

export type TreeSurfaceProps<T extends object> = Omit<
  TreeNativeProps<T>,
  | 'renderPrefix'
  | 'renderLabel'
  | 'renderSuffix'
  | 'onUpdate:checkedKeys'
  | 'onUpdate:expandedKeys'
  | 'onUpdate:selectedKeys'
  | 'onUpdate:indeterminateKeys'
> & {
  data: readonly T[]
  keyField: string
  labelField: string
  getChildren: (node: T) => unknown
  expandedKeys: TreeKey[]
  selectedKeys: TreeKey[]
  checkedKeys: TreeKey[]
  renderPrefix: (context: TreeRenderContext<T>) => VNodeChild
  renderLabel: (context: TreeRenderContext<T>) => VNodeChild
  renderSuffix: (context: TreeRenderContext<T>) => VNodeChild
}

export interface TreeSurfaceExpose<T extends object> {
  getCheckedData: () => { keys: TreeKey[]; options: Array<T | null> }
  getIndeterminateData: () => { keys: TreeKey[]; options: Array<T | null> }
  scrollTo: TreeScrollTo
}
