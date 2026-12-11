import type { ButtonProps } from 'element-plus'
import type { CSSProperties } from 'vue'
import type { ActionButtonOptions, ActionButtonSize, ActionItem } from './types'

const sizeNames = {
  tiny: 'Tiny',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
} as const

/** Element 的最小号由外层操作栏区分为 tiny 和 small。 */
export function toElementButtonSize(
  size: ActionButtonSize
): ButtonProps['size'] {
  if (size === 'medium') return 'default'
  return size === 'tiny' ? 'small' : size
}

function buttonVariant(
  options: ActionButtonOptions,
  type: ButtonProps['type']
) {
  const text = options.text || options.tertiary || options.quaternary
  const explicit = [options.ghost, options.dashed, text, options.link].some(
    Boolean
  )
  const secondary =
    options.secondary ??
    (type === 'warning' && !explicit && options.plain === undefined)
  const solidPrimary =
    type === 'primary' && ![explicit, secondary, options.plain].some(Boolean)
  return { text, secondary, solidPrimary }
}

/** 将操作栏的尺寸、语义配色和旧外观选项转换成真实 Element 按钮参数。 */
export function resolveElementActionButton(
  action: ActionItem,
  size: ActionButtonSize
) {
  const options = action.buttonProps ?? {}
  const variant = options.type ?? action.type ?? 'default'
  const type = variant === 'error' ? 'danger' : variant
  const { text, secondary, solidPrimary } = buttonVariant(options, type)
  return {
    native: {
      type,
      size: toElementButtonSize(size),
      nativeType: options.nativeType ?? options.attrType,
      color: options.color,
      circle: options.circle,
      round: options.round,
      dashed: options.dashed,
      plain: options.plain ?? Boolean(secondary || options.ghost),
      text,
      link: options.link,
      bg: options.bg,
      dark: options.dark,
      tag: options.tag,
      icon: options.renderIcon ? undefined : options.icon,
      loadingIcon: options.loadingIcon,
      autofocus: options.autofocus,
      autoInsertSpace: options.autoInsertSpace ?? false,
    } satisfies ButtonProps,
    classes: {
      'action-button': true,
      [`action-button--${size}`]: true,
      'action-button--secondary': secondary,
      'action-button--ghost': options.ghost,
      'action-button--solid-primary': solidPrimary,
      'action-button--block': options.block,
      'action-button--strong': options.strong,
      'action-button--borderless': options.bordered === false,
    },
    style: buttonStyle(action, size),
  }
}

function buttonStyle(
  action: ActionItem,
  size: ActionButtonSize
): CSSProperties {
  const options = action.buttonProps
  const overrides = options?.themeOverrides
  const sized = sizeNames[size]
  const style: CSSProperties = {}
  const vars = {
    '--action-height': `height${sized}`,
    '--action-font-size': `fontSize${sized}`,
    '--action-padding': `padding${sized}`,
    '--action-icon-gap': `iconMargin${sized}`,
    '--action-secondary-opacity': 'colorOpacitySecondary',
    '--action-secondary-hover-opacity': 'colorOpacitySecondaryHover',
    '--el-button-text-color': 'textColor',
    '--el-button-hover-text-color': 'textColorHover',
    '--el-button-active-text-color': 'textColorPressed',
  } as const
  for (const [variable, key] of Object.entries(vars)) {
    const value = overrides?.[key]
    if (typeof value === 'string' || typeof value === 'number')
      style[variable as `--${string}`] = value
  }
  if (options?.textColor) {
    style['--el-button-text-color'] = options.textColor
    style['--el-button-hover-text-color'] ??= options.textColor
    style['--el-button-active-text-color'] ??= options.textColor
  }
  return style
}
