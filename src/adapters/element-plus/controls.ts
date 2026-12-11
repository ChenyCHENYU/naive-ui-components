import type {
  ButtonProps,
  ComponentSize,
  ProgressProps,
  TagProps,
} from 'element-plus'

/** 包内尺寸档保持稳定，Element 原生控件使用自己的尺寸名称。 */
export function elementSize(
  size: ComponentSize | 'tiny' | 'medium' | undefined
): ComponentSize | undefined {
  if (size === 'tiny') return 'small'
  if (size === 'medium') return 'default'
  return size
}

/** 将业务状态映射到原生状态色。 */
export function elementTag(type?: string): TagProps['type'] {
  if (type === 'error') return 'danger'
  if (
    type === 'warning' ||
    type === 'success' ||
    type === 'primary' ||
    type === 'danger'
  )
    return type
  return 'info'
}

/** 保留按钮的业务危险态。 */
export function elementButton(type?: ButtonProps['type'] | 'error') {
  return type === 'error' ? 'danger' : type
}

/** 映射进度状态，普通进度使用默认轨道。 */
export function elementProgress(type?: string): ProgressProps['status'] {
  if (type === 'error' || type === 'exception') return 'exception'
  if (type === 'success' || type === 'warning') return type
  return ''
}
