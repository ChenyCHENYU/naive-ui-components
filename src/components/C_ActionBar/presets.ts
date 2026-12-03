/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-09-13
 * @FilePath: \naive-ui-components\src\components\C_ActionBar\presets.ts
 * @Description: C_ActionBar 语义动作预设与响应式状态解析
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
 */

import { unref } from 'vue'
import type { ButtonProps } from 'naive-ui'
import {
  resolvePrimaryActionColors,
  type PrimaryActionTheme,
} from '../../core/theme'
import type { ActionBarConfig, ActionItem, ActionState } from './types'

/** 未命中语义预设时使用的中性图标，保证操作按钮默认都有清晰入口。 */
export const DEFAULT_ACTION_ICON = 'mdi:gesture-tap-button'

/**
 * 操作栏默认服务于表格和高频业务工具区，因此采用最紧凑规格。
 * 使用侧仍可通过 config 或单个 action 覆盖尺寸。
 */
export const ACTION_BAR_DEFAULT_CONFIG: Readonly<Required<ActionBarConfig>> = {
  align: 'left',
  size: 'tiny',
  gap: 6,
  wrap: false,
  showDivider: false,
  dividerType: 'vertical',
  compact: true,
  inline: true,
  overflowAt: 0,
}

/** 小号工具栏保留独立比例，避免修改表单或页面上的原生 small 控件。 */
export const SMALL_ACTION_ICON_SIZE = 13
export const SMALL_ACTION_BUTTON_THEME = Object.freeze({
  heightSmall: '24px',
  fontSizeSmall: '12px',
  paddingSmall: '0 6px',
  iconSizeSmall: '13px',
  iconMarginSmall: '4px',
} satisfies NonNullable<ButtonProps['themeOverrides']>)

export const ACTION_PRESETS: Readonly<
  Record<string, Pick<ActionItem, 'label' | 'icon' | 'type'>>
> = {
  add: { label: '新增', icon: 'mdi:plus', type: 'primary' },
  create: { label: '新增', icon: 'mdi:plus', type: 'primary' },
  save: { label: '保存', icon: 'mdi:content-save-outline', type: 'primary' },
  confirm: { label: '确认', icon: 'mdi:check', type: 'primary' },
  cancel: { label: '取消', icon: 'mdi:close' },
  close: { label: '关闭', icon: 'mdi:close' },
  view: { label: '查看', icon: 'mdi:eye-outline' },
  edit: { label: '编辑', icon: 'mdi:pencil-outline' },
  delete: { label: '删除', icon: 'mdi:delete-outline', type: 'error' },
  remove: { label: '删除', icon: 'mdi:delete-outline', type: 'error' },
  refresh: { label: '刷新', icon: 'mdi:refresh' },
  import: { label: '导入', icon: 'mdi:file-import-outline' },
  export: { label: '导出', icon: 'mdi:file-export-outline' },
  print: { label: '打印', icon: 'mdi:printer-outline' },
  reset: { label: '重置', icon: 'mdi:restore' },
  columns: { label: '列设置', icon: 'mdi:view-column-outline' },
  fullscreen: { label: '全屏', icon: 'mdi:fullscreen' },
  settings: { label: '功能配置', icon: 'mdi:tune-variant' },
  more: { label: '更多', icon: 'mdi:dots-horizontal' },
}

export const resolveActionPreset = (
  action: ActionItem
): ActionItem & { label: string; icon: string } => {
  const preset = ACTION_PRESETS[action.key ?? ''] ?? {}

  return {
    ...preset,
    ...action,
    label: action.label || preset.label || action.key || '操作',
    icon: action.icon || preset.icon || DEFAULT_ACTION_ICON,
    type: action.type ?? preset.type,
  }
}

export const resolveActionState = (
  state: ActionState | undefined
): boolean | undefined => (typeof state === 'function' ? state() : unref(state))

/** 默认警告按钮使用浅底。调用方显式选择的按钮变体优先。 */
export function resolveActionButtonProps(
  { type, buttonProps }: ActionItem,
  theme: PrimaryActionTheme
) {
  const buttonType = buttonProps?.type ?? type
  if (buttonType === 'primary') {
    return { ...resolvePrimaryActionColors(theme), ...buttonProps }
  }
  if (buttonType !== 'warning') return buttonProps
  const explicit = [
    'ghost',
    'dashed',
    'text',
    'tertiary',
    'quaternary',
  ] as const
  if (
    buttonProps &&
    (buttonProps.secondary === false ||
      explicit.some(variant => buttonProps[variant]))
  )
    return buttonProps
  return {
    ...buttonProps,
    secondary: true,
    themeOverrides: {
      colorOpacitySecondary: '0.16',
      colorOpacitySecondaryHover: '0.21',
      ...buttonProps?.themeOverrides,
    },
  }
}

/** 保留动作字面量推导，使用侧无需重复声明 ActionItem[]。 */
export const defineActions = <const T extends ActionItem[]>(actions: T): T =>
  actions
