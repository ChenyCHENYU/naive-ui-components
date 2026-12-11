import type { HTMLAttributes, VNodeChild } from 'vue'
import type { MenuInstance } from 'element-plus'
import type { MenuAdapterConfig } from '../_shared/menuAdapter'
import type { RouteItem } from '../_shared/types'

export type MenuKey = string | number
export type MenuValue = MenuKey | null

/** 业务导航项；字符串和数值键均保留原类型。 */
export interface MenuOption {
  key?: MenuKey
  label?: string | ((option: MenuOption) => VNodeChild)
  icon?: (() => VNodeChild) | string
  extra?: string | ((option: MenuOption) => VNodeChild)
  children?: MenuOption[]
  type?: 'group' | 'divider'
  disabled?: boolean
  show?: boolean
  props?: HTMLAttributes
}

export interface MenuDropdownOptions {
  trigger?: 'click' | 'hover'
  showDelay?: number
  hideDelay?: number
  teleported?: boolean
  popperClass?: string
  popperOffset?: number
}

/** Instance-local colors and dimensions for the Element navigation surface. */
export interface MenuThemeOverrides {
  color?: string
  colorInverted?: string
  borderRadius?: string
  dividerColor?: string
  groupTextColor?: string
  fontSize?: string
  itemHeight?: string
  itemTextColor?: string
  itemTextColorHover?: string
  itemTextColorActive?: string
  itemTextColorActiveHover?: string
  itemTextColorChildActive?: string
  itemTextColorChildActiveHover?: string
  itemIconColor?: string
  itemIconColorHover?: string
  itemIconColorActive?: string
  itemIconColorActiveHover?: string
  itemIconColorChildActive?: string
  itemIconColorChildActiveHover?: string
  itemIconColorCollapsed?: string
  itemColorHover?: string
  itemColorActive?: string
  itemColorActiveHover?: string
  itemColorActiveCollapsed?: string
  arrowColor?: string
  arrowColorHover?: string
  arrowColorActive?: string
  arrowColorActiveHover?: string
  arrowColorChildActive?: string
  arrowColorChildActiveHover?: string
  common?: { primaryColor?: string }
  peers?: { Tooltip?: { borderRadius?: string } }
}

type OwnMenuKey<Option> = Option extends { key?: infer Key }
  ? Extract<Key, MenuKey>
  : never

/** 已遇到的递归业务类型或原生完整键类型均停止展开，内联配置包含子节点。 */
type MenuOptionKeys<Option, Seen = never> = Option extends Seen
  ? OwnMenuKey<Option>
  : MenuKey extends OwnMenuKey<Option>
    ? MenuKey
    : | OwnMenuKey<Option>
      | (Option extends { children?: infer Children }
          ? Children extends readonly unknown[]
            ? MenuOptionKeys<Children[number], Seen | Option>
            : never
          : never)

type WidenMenuKey<Key> = Key extends string
  ? string
  : Key extends number
    ? number
    : never

export type MenuSelectionKey<O extends MenuOption[] | undefined> =
  O extends MenuOption[]
    ? [MenuOptionKeys<O[number]>] extends [never]
      ? MenuKey
      : WidenMenuKey<MenuOptionKeys<O[number]>>
    : string

export interface MenuProps<
  O extends MenuOption[] | undefined = MenuOption[] | undefined,
> {
  options?: O
  routes?: RouteItem[]
  adapterConfig?: MenuAdapterConfig
  labelFormatter?: (label: string) => string
  /** @deprecated Use modelValue. */
  value?: MenuValue
  modelValue?: MenuValue
  expandedKeys?: MenuKey[]
  defaultExpandedKeys?: MenuKey[]
  mode?: 'vertical' | 'horizontal'
  collapsed?: boolean
  collapsedWidth?: number
  /** 常态图标尺寸；未配置时使用 Element Plus 的菜单图标尺寸。 */
  iconSize?: number
  collapsedIconSize?: number
  inverted?: boolean
  /** 菜单颜色兼容配置，CSS 变量也可直接绑定到菜单根节点。 */
  themeOverrides?: MenuThemeOverrides
  indent?: number
  rootIndent?: number
  dropdownProps?: MenuDropdownOptions
}

export interface MenuEmits<
  O extends MenuOption[] | undefined = MenuOption[] | undefined,
> {
  select: [key: MenuSelectionKey<O>]
  /** 鼠标或键盘聚焦叶子项时触发，可用于无副作用的路由预取。 */
  intent: [key: MenuSelectionKey<O>]
  'update:modelValue': [key: MenuSelectionKey<O> | null]
  /** @deprecated Use update:modelValue. */
  'update:value': [key: MenuSelectionKey<O> | null]
  'update:expandedKeys': [keys: MenuSelectionKey<O>[]]
}

export interface MenuExpose {
  showOption: (key: MenuKey) => void
  /** Vue 公开实例会解包顶层 Ref。 */
  menuRef: MenuInstance | null
}
