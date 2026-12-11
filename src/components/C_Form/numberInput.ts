import type { DirectiveBinding, ObjectDirective } from 'vue'
import type { ComponentDensity } from '../../core/density'
import type { FormOption } from './types'
import type { RendererProps } from './composables/useFormRenderer'

/** 显式属性优先，范围、精度与键盘交由 Element Plus 的数字控件处理。 */
export function resolveNumberInputProps(
  props: RendererProps,
  item: FormOption,
  density: ComponentDensity
) {
  const input = getInputAttributes(props.inputProps) ?? {}
  return {
    controls: props.controls ?? props.showButton ?? density !== 'compact',
    inputmode:
      props.inputmode ??
      input.inputmode ??
      (props.precision === 0 ? 'numeric' : 'decimal'),
    ariaLabel: props.ariaLabel ?? input['aria-label'] ?? item.label,
  }
}

/** 字段允许按需提供原生输入的属性。 */
export function getInputAttributes(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function updateInputDescription(
  root: HTMLElement,
  { value, oldValue }: DirectiveBinding<Record<string, unknown> | undefined>
) {
  if (!value && !oldValue) return
  const input = root.querySelector('input')
  if (!input) return
  // ElInputNumber 持有输入元素，兼容的描述属性需要同步到实际焦点目标。
  const previous = oldValue ?? {}
  const current = value ?? {}
  for (const name of new Set([
    ...Object.keys(previous),
    ...Object.keys(current),
  ])) {
    if (!/^(aria-(describedby|labelledby|errormessage)$|data-)/.test(name))
      continue
    const value = current[name]
    if (value == null || value === false) input.removeAttribute(name)
    else input.setAttribute(name, String(value))
  }
}

export const numberInputDescription: ObjectDirective<
  HTMLElement,
  Record<string, unknown> | undefined
> = {
  mounted: updateInputDescription,
  updated: updateInputDescription,
}
