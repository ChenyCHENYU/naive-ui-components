import { defineComponent, h, type PropType } from 'vue'
import { createComponentTheme } from '../../src/adapters/element-plus/theme'
import type { ComponentThemeOptions } from '../../src/core/theme'

/** Exercises the same CSS scope that a consuming application puts around a workspace. */
export const ElementThemeScope = defineComponent({
  props: {
    mode: String as PropType<ComponentThemeOptions['mode']>,
    colors: Object as PropType<Partial<ComponentThemeOptions>>,
  },
  setup(props, { slots }) {
    return () => {
      const theme = createComponentTheme({ mode: props.mode, ...props.colors })
      return h(
        'section',
        { 'data-theme': theme.mode, style: theme.style },
        slots.default?.()
      )
    }
  },
})

/** 补齐 Happy DOM 的 CSSOM 对继承变量的读取。 */
export function themeToken(element: Element, token: string) {
  for (
    let scope: Element | null = element;
    scope;
    scope = scope.parentElement
  ) {
    const value = getComputedStyle(scope).getPropertyValue(token).trim()
    if (value) return value
  }
  return ''
}
