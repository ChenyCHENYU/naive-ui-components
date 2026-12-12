import { h, nextTick, toRaw, type Ref } from 'vue'
import { ElButton, ElPopconfirm, ElTag } from 'element-plus'
import C_Icon from '../../C_Icon/index.vue'
import { treePresetIcon } from '../presetIcons'
import type {
  ActionConfig,
  IconConfig,
  TreeNativeProps,
  TreeNodeRenderContext,
  TreeProps,
  TreeRenderContext,
  TreeSlots,
} from '../types'

interface RenderingOptions<T extends object> {
  props: TreeProps<T>
  native: Ref<TreeNativeProps<T>>
  actions: Ref<ActionConfig<T>[]>
  preset: Ref<{ iconConfig?: Omit<IconConfig<T>, 'resolve'> }>
  labelField: Ref<string>
  actionRevision: Ref<number>
  slots: TreeSlots<T>
  context: (info: TreeRenderContext<T>) => TreeNodeRenderContext<T>
  currentNode: (node: T) => T | undefined
  onAction: (action: string, node: T) => void
  loadingLabel: () => string
}

/** 节点展示不接管选择、展开或业务请求；所有状态由现有树协议提供。 */
export function useTreeNodeRendering<T extends object>(
  options: RenderingOptions<T>
) {
  const { props, native, slots } = options
  const defaultIcon = (node: T, type: string) => {
    const field: unknown = Reflect.get(node, props.iconField ?? 'icon')
    if (typeof field === 'string') return { name: field }
    const custom = props.iconConfig?.typeMap?.[type]
    if (custom != null) return { name: custom }
    const preset = options.preset.value.iconConfig
    const mapped = preset?.typeMap?.[type]
    if (mapped != null) return treePresetIcon(mapped)
    const fallback = props.iconConfig?.default
    return fallback != null
      ? { name: fallback }
      : treePresetIcon(preset?.default ?? 'mdi:circle-outline')
  }
  const resolveIcon = (context: TreeNodeRenderContext<T>) => {
    const resolved = props.iconConfig?.resolve?.(context)
    if (resolved === null) return null
    const descriptor =
      typeof resolved === 'string' ? { name: resolved } : resolved
    const node = context.option
    const nodeType: unknown = Reflect.get(node, props.typeField ?? 'type')
    const type = typeof nodeType === 'string' ? nodeType : ''
    // 显式名称始终交给项目的图标源，包括与内置名称相同的情况。
    return {
      ...(descriptor?.name != null
        ? { name: descriptor.name }
        : defaultIcon(node, type)),
      size: descriptor?.size ?? 16,
      color:
        descriptor?.color ??
        props.iconConfig?.colorMap?.[type] ??
        options.preset.value.iconConfig?.colorMap?.[type] ??
        'currentColor',
    }
  }
  const renderPrefix = (info: TreeRenderContext<T>) => {
    const context = options.context(info)
    if (slots.prefix) return slots.prefix(context)
    if (native.value.renderPrefix) return native.value.renderPrefix(context)
    const prefix: unknown = Reflect.get(info.option, 'prefix')
    if (typeof prefix === 'function') return prefix()
    const icon = resolveIcon(context)
    if (!icon) return null
    return h(C_Icon, {
      ...icon,
      class: 'c-tree-node-icon',
    })
  }
  const renderLabel = (info: TreeRenderContext<T>) => {
    const context = options.context(info)
    if (slots.label) return slots.label(context)
    if (native.value.renderLabel) return native.value.renderLabel(context)
    const text = String(
      Reflect.get(info.option, options.labelField.value) ?? ''
    )
    return h('span', { class: 'c-tree-node-label' }, [
      h('span', { class: 'c-tree-node-title', title: text }, text),
      ...(props.statusConfigs ?? []).flatMap(statusConfig => {
        const value: unknown = Reflect.get(info.option, statusConfig.field)
        const status =
          typeof value === 'number' || typeof value === 'string'
            ? statusConfig.values[value]
            : undefined
        return status?.text
          ? [
              h(
                ElTag,
                {
                  type: status.type === 'error' ? 'danger' : status.type,
                  size: 'small',
                  class: 'c-tree-node-status',
                },
                { default: () => status.text }
              ),
            ]
          : []
      }),
    ])
  }
  const stateValue = (value: ActionConfig<T>['disabled'], node: T) =>
    typeof value === 'function' ? value(node) : Boolean(value)
  const actionState = (action: ActionConfig<T>, node: T) => {
    const loading = stateValue(action.loading, node)
    const disabled = Boolean(
      native.value.disabled ||
      Reflect.get(node, native.value.disabledField ?? 'disabled') ||
      stateValue(action.disabled, node) ||
      loading
    )
    return { loading, disabled }
  }
  const dispatched = new WeakMap<T, Set<string>>()
  const invokeAction = (key: string, node: T, revision: number) => {
    if (options.actionRevision.value !== revision) return false
    const current = options.currentNode(node)
    if (!current || toRaw(current) !== toRaw(node)) return false
    const action = options.actions.value.find(item => item.key === key)
    if (!action || actionState(action, current).disabled) return false
    if (action.show && !action.show(current)) return false
    const rawNode = toRaw(current)
    const keys = dispatched.get(rawNode) ?? new Set<string>()
    if (keys.has(key)) return false
    keys.add(key)
    dispatched.set(rawNode, keys)
    // 同一次渲染提交前只发出一次；异步操作的完整周期仍由 loading 控制。
    void nextTick(() => keys.delete(key))
    options.onAction(key, current)
    return true
  }
  const renderAction = (action: ActionConfig<T>, node: T) => {
    const revision = options.actionRevision.value
    // 原生本地过滤会复制祖先节点；渲染时绑定当前业务身份，确认时再验证未被替换。
    const target = options.currentNode(node) ?? node
    const state = actionState(action, target)
    const button = () =>
      h(
        ElButton,
        {
          size: 'small',
          type:
            action.type === 'error'
              ? 'danger'
              : action.type === 'default'
                ? undefined
                : action.type,
          text: true,
          ...state,
          'aria-label': action.text || action.key,
          title: action.text,
          onClick: (event: Event) => {
            event.stopPropagation()
            if (!action.confirm) invokeAction(action.key, target, revision)
          },
        },
        {
          icon: () =>
            h(C_Icon, {
              ...(props.actions
                ? { name: action.icon }
                : treePresetIcon(action.icon)),
              size: 14,
            }),
        }
      )
    return action.confirm
      ? h(
          ElPopconfirm,
          {
            disabled: state.disabled,
            title: action.confirm,
            // 弹层打开后权限和 busy 仍可能改变，确认时读取最新节点与操作配置。
            onConfirm: () => {
              invokeAction(action.key, target, revision)
            },
          },
          { reference: button }
        )
      : button()
  }
  const renderNodeSuffix = (context: TreeNodeRenderContext<T>) => {
    if (slots.suffix) return slots.suffix(context)
    if (native.value.renderSuffix) return native.value.renderSuffix(context)
    const suffix: unknown = Reflect.get(context.option, 'suffix')
    if (typeof suffix === 'function') return suffix()
    const actions = options.actions.value.filter(
      action => !action.show || action.show(context.option)
    )
    return actions.length
      ? h(
          'span',
          {
            class: 'tree-actions',
            onClick: (event: Event) => event.stopPropagation(),
          },
          actions.map(action => renderAction(action, context.option))
        )
      : null
  }
  const renderSuffix = (info: TreeRenderContext<T>) => {
    const context = options.context(info)
    const content = renderNodeSuffix(context)
    if (!context.loading) return content
    return h('span', { class: 'c-tree-suffix' }, [
      h('span', {
        class: 'c-tree-node-loading',
        role: 'status',
        'aria-label': options.loadingLabel(),
      }),
      content,
    ])
  }
  return { renderPrefix, renderLabel, renderSuffix }
}
