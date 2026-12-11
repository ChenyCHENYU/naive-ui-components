/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-27 17:25:23
 * @LastEditors: ChenYu ycyplus@gmail.com
 * @LastEditTime: 2026-03-09 10:45:24
 * @FilePath: \Robot_Admind:\project\robot\naive-ui-components\src\components\C_ActionBar\types.ts
 * @Description:
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
 */
import type { Ref, Directive, VNodeChild } from 'vue'
import type { ButtonProps } from 'element-plus'

export type ActionState = boolean | Ref<boolean> | (() => boolean)

export type ActionButtonType =
  'default' | 'primary' | 'info' | 'success' | 'warning' | 'error'

export type ActionButtonSize = 'tiny' | 'small' | 'medium' | 'large'

export type ActionGroupAlign =
  'left' | 'center' | 'right' | 'space-between' | 'space-around'

/** 按钮外观与原生点击选项。动作的执行状态由操作栏合并。 */
export interface ActionButtonOptions extends Omit<
  ButtonProps,
  'size' | 'type'
> {
  size?: ActionButtonSize | 'default'
  type?: ActionButtonType | ButtonProps['type']
  textColor?: string
  block?: boolean
  ghost?: boolean
  secondary?: boolean
  tertiary?: boolean
  quaternary?: boolean
  strong?: boolean
  focusable?: boolean
  keyboard?: boolean
  nativeFocusBehavior?: boolean
  renderIcon?: () => VNodeChild
  iconPlacement?: 'left' | 'right'
  attrType?: ButtonProps['nativeType']
  bordered?: boolean
  onClick?: ((event: MouseEvent) => void) | ((event: MouseEvent) => void)[]
  /** 兼容操作栏原有的字号、高度、间距及前景色配置。 */
  themeOverrides?: Readonly<Record<string, unknown>>
}

export interface ActionDropdownItem {
  key: string
  label: string
  icon?: string
  disabled?: ActionState
  show?: ActionState
  /** 本项的最短重复触发间隔（毫秒）。0 关闭时间保护，执行锁仍生效。 */
  cooldownMs?: number
  /** 返回值忽略；Promise 用于执行锁、loading 与错误传播。 */
  onClick?: () => unknown
}

export interface ActionItem {
  /** 动作建议使用稳定 key；重复 key 共享执行锁，无 key 时按所在分组和位置识别。 */
  key?: string
  /** 内置语义 key 可省略 label、icon 与 type，并自动继承一致的视觉预设。 */
  label?: string
  icon?: string
  type?: ActionButtonType
  size?: ActionButtonSize
  loading?: ActionState
  disabled?: ActionState
  show?: ActionState
  tooltip?: string
  group?: 'left' | 'right'
  /** 在窄容器中允许移入「更多」；自定义按钮、指令及已有下拉动作留在原位。 */
  overflow?: boolean
  dropdown?: ActionDropdownItem[]
  /** 是否自动显示 loading；执行期间始终阻止同 key 动作重复触发。 */
  autoLoading?: boolean
  /** 最短重复触发间隔（毫秒）。保存、提交、确认和删除语义键默认 300，0 可关闭。 */
  cooldownMs?: number
  /** 返回值忽略；Promise 用于执行锁、loading 与错误传播。 */
  onClick?: () => unknown
  /** 视觉属性透传。disabled/loading 与动作状态合并；onClick 作为原生点击观察者保留。 */
  buttonProps?: ActionButtonOptions
  directives?: [
    directive: Directive,
    value?: unknown,
    argument?: string,
    modifiers?: Record<string, boolean>,
  ][]
}

/** Shared identity for inline and overflow rendering. */
export interface ActionEntry {
  action: ActionItem
  taskKey: string
  renderKey: string
}

export interface ActionBarConfig {
  align?: ActionGroupAlign
  /** `small` 工具栏使用 24px 高度和 12px 文字。 */
  size?: ActionButtonSize
  /** 按钮间距；紧凑 small 为 8px，其余紧凑档为 6px，常规模式为 12px。 */
  gap?: number
  /** 允许分组及组内按钮随可用宽度换行。 */
  wrap?: boolean
  showDivider?: boolean
  /** 按钮之间的分隔方向；horizontal 显示短横线，不改变按钮排列方向。 */
  dividerType?: 'vertical' | 'horizontal'
  /** 减少容器留白和默认按钮间距；行内模式也生效。 */
  compact?: boolean
  inline?: boolean
  /** 容器宽度低于该像素值时收纳明确标记的次要动作。0 表示关闭。 */
  overflowAt?: number
}

export interface TableActionsProps {
  actions?: ActionItem[]
  leftActions?: ActionItem[]
  rightActions?: ActionItem[]
  config?: ActionBarConfig
}

export interface TableActionsEmits {
  (e: 'action-click', action: ActionItem): void
  (e: 'dropdown-click', item: ActionDropdownItem, action: ActionItem): void
  /** 执行失败通知；错误继续交给 Vue 的错误处理边界。 */
  (
    e: 'action-error',
    error: unknown,
    action: ActionItem,
    item?: ActionDropdownItem
  ): void
}
