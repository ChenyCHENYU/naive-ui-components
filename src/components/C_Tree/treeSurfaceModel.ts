import type { TreeSurfaceProps } from './surfaceTypes'
import type { TreeCheckStrategy, TreeKey } from './types'

export interface TreeRow<T extends object> {
  key: TreeKey
  node: T
  children: TreeRow<T>[]
  parent?: TreeRow<T>
  level: number
  expandable: boolean
  disabled: boolean
  checkDisabled: boolean
}

/** Keep a single index for disclosure, checks, keyboard navigation and drag targets. */
export function indexTreeRows<T extends object>(props: TreeSurfaceProps<T>) {
  const all: TreeRow<T>[] = []
  const rows = new Map<TreeKey, TreeRow<T>>()
  const roots: TreeRow<T>[] = []
  const pending: Array<{ node: T; parent?: TreeRow<T> }> = []
  const append = (nodes: readonly T[], parent?: TreeRow<T>) => {
    for (let index = nodes.length - 1; index >= 0; index--)
      pending.push({ node: nodes[index], parent })
  }
  append(props.data)
  while (pending.length) {
    const { node, parent } = pending.pop()!
    if (!node || typeof node !== 'object') continue
    const key: unknown = Reflect.get(node, props.keyField)
    if ((typeof key !== 'string' && typeof key !== 'number') || rows.has(key))
      continue
    const children: unknown = props.getChildren(node)
    const disabled = Boolean(
      props.disabled || Reflect.get(node, props.disabledField ?? 'disabled')
    )
    const row: TreeRow<T> = {
      key,
      node,
      children: [],
      parent,
      level: (parent?.level ?? 0) + 1,
      expandable: Boolean(
        (Array.isArray(children) && children.length) ||
        (props.onLoad && Reflect.get(node, 'isLeaf') === false)
      ),
      disabled,
      checkDisabled: disabled || Reflect.get(node, 'checkboxDisabled') === true,
    }
    rows.set(key, row)
    all.push(row)
    if (parent) parent.children.push(row)
    else roots.push(row)
    if (Array.isArray(children)) append(children, row)
  }
  return { all, rows, roots }
}

/** Resolve complete and indeterminate checks against the loaded forest. */
export function buildTreeChecks<T extends object>(
  all: TreeRow<T>[],
  keys: readonly TreeKey[],
  cascade: boolean
) {
  const checked = new Set(keys)
  const partial = new Set<TreeKey>()
  if (!cascade) return { checked, partial }

  for (const row of all)
    if (!row.checkDisabled && row.parent && checked.has(row.parent.key))
      checked.add(row.key)

  for (let index = all.length - 1; index >= 0; index--) {
    const row = all[index]
    if (row.checkDisabled) continue
    const children = row.children.filter(child => !child.checkDisabled)
    if (!children.length) continue
    if (children.every(child => checked.has(child.key))) checked.add(row.key)
    else {
      checked.delete(row.key)
      if (
        children.some(child => checked.has(child.key) || partial.has(child.key))
      )
        partial.add(row.key)
    }
  }
  return { checked, partial }
}

/** Only the emitted key representation depends on checkStrategy. */
export function projectChecked<T extends object>(
  checked: Set<TreeKey>,
  rows: Map<TreeKey, TreeRow<T>>,
  strategy: TreeCheckStrategy
) {
  if (strategy === 'all') return [...checked]
  return [...checked].filter(key => {
    const row = rows.get(key)
    if (!row) return true
    if (strategy === 'child')
      return !row.children.some(child => !child.checkDisabled)
    return row.checkDisabled || !row.parent || !checked.has(row.parent.key)
  })
}
