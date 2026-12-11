import type { VNode } from 'vue'

/** 布局只依据渲染器传下来的字段标识，不读取原生控件内部状态。 */
export function fieldNodePath(node: VNode): string | undefined {
  const path: unknown = node.props?.prop ?? node.props?.path
  return typeof path === 'string' && path ? path : undefined
}

/** 显式键优先，缺省时使用字段路径，位置只用于无身份节点。 */
export function fieldNodeKey(node: VNode, fallback: string): PropertyKey {
  return node.key ?? fieldNodePath(node) ?? fallback
}
