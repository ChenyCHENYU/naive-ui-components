/** 项目既有规格 medium/tiny 与 Element Plus 控件的规格对应。 */
export function nativeSize(
  size?: unknown
): 'small' | 'default' | 'large' | undefined {
  if (size === 'medium' || size === 'default') return 'default'
  if (size === 'small' || size === 'tiny') return 'small'
  if (size === 'large') return 'large'
}

/** 配置了旧版 to=false 时，将弹层留在字段所在的容器内。 */
export function isFieldTeleported(attrs: Record<string, unknown>) {
  return typeof attrs.teleported === 'boolean'
    ? attrs.teleported
    : attrs.to !== false
}

/** ElTreeSelect 用 data 接收节点。显式空数组也表示业务已经清空候选。 */
export function nativeFieldOptions(
  type: string,
  attrs?: Record<string, unknown>
): unknown[] | undefined {
  if (type === 'treeSelect' && Array.isArray(attrs?.data)) return attrs.data
  return Array.isArray(attrs?.options) ? attrs.options : undefined
}

/** 层级字段保留原有节点别名，并允许业务使用 Element Plus 的 props 配置。 */
export function hierarchyFieldProps(
  tree: boolean,
  options: object[] = [],
  attrs: Record<string, unknown> = {}
) {
  const stringOption = (value: unknown, fallback: string) =>
    typeof value === 'string' ? value : fallback
  const fields = {
    value: stringOption(
      attrs.nodeKey ?? attrs.keyField ?? attrs.valueField,
      tree ? 'key' : 'value'
    ),
    label: stringOption(attrs.labelField, 'label'),
    children: stringOption(attrs.childrenField, 'children'),
    ...(typeof attrs.props === 'object' ? attrs.props : undefined),
  }
  const teleported = isFieldTeleported(attrs)
  return tree
    ? {
        data: options,
        teleported,
        nodeKey: fields.value,
        showCheckbox: Boolean(attrs.showCheckbox ?? attrs.checkable),
        checkStrictly: Boolean(attrs.checkStrictly ?? attrs.cascade === false),
        props: fields,
      }
    : {
        options,
        teleported,
        props: {
          multiple: attrs.multiple === true,
          emitPath: false,
          ...fields,
        },
      }
}
