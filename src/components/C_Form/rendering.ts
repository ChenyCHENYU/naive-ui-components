import { defineAsyncComponent, type Component } from 'vue'
import {
  ElButton,
  ElCheckbox,
  ElCheckboxGroup,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElRadio,
  ElRadioGroup,
  ElSpace,
  ElSwitch,
  ElTooltip,
} from 'element-plus'
import type { ComponentMap } from './composables/useFormRenderer'
import type { LayoutType } from './types'
import DefaultLayout from './layouts/Default/index.vue'
import InlineLayout from './layouts/Inline/index.vue'
import GridLayout from './layouts/Grid/index.vue'
import { C_Select, C_AutoComplete } from '../../internal/sourceControls'

export const SYNCHRONOUS_FORM_LAYOUTS: readonly LayoutType[] = [
  'default',
  'inline',
  'grid',
]

/** Definitions are shared; each async module loads only when its field is used. */
export const FORM_COMPONENTS: ComponentMap = {
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElSwitch,
  ElCheckboxGroup,
  ElCheckbox,
  ElRadioGroup,
  ElRadio,
  ElButton,
  ElSpace,
  ElTooltip,
  C_Select,
  C_AutoComplete,
  ElSlider: defineAsyncComponent(() =>
    import('element-plus/es/components/slider/index.mjs').then(
      module => module.ElSlider
    )
  ),
  ElRate: defineAsyncComponent(() =>
    import('element-plus/es/components/rate/index.mjs').then(
      module => module.ElRate
    )
  ),
  ElDatePicker: defineAsyncComponent(() =>
    import('element-plus/es/components/date-picker/index.mjs').then(
      module => module.ElDatePicker
    )
  ),
  ElTimePicker: defineAsyncComponent(() =>
    import('element-plus/es/components/time-picker/index.mjs').then(
      module => module.ElTimePicker
    )
  ),
  ElCascader: defineAsyncComponent(() =>
    import('element-plus/es/components/cascader/index.mjs').then(
      module => module.ElCascader
    )
  ),
  ElTreeSelect: defineAsyncComponent(() =>
    import('element-plus/es/components/tree-select/index.mjs').then(
      module => module.ElTreeSelect
    )
  ),
  ElColorPicker: defineAsyncComponent(() =>
    import('element-plus/es/components/color-picker/index.mjs').then(
      module => module.ElColorPicker
    )
  ),
  ElUpload: defineAsyncComponent(() =>
    import('element-plus/es/components/upload/index.mjs').then(
      module => module.ElUpload
    )
  ),
  C_Editor: defineAsyncComponent(() =>
    import('../C_Editor').then(module => module.C_Editor)
  ),
}

export const FORM_LAYOUTS: Record<LayoutType, Component> = {
  default: DefaultLayout,
  inline: InlineLayout,
  grid: GridLayout,
  card: defineAsyncComponent(() => import('./layouts/Card/index.vue')),
  tabs: defineAsyncComponent(() => import('./layouts/Tabs/index.vue')),
  steps: defineAsyncComponent(() => import('./layouts/Steps/index.vue')),
  dynamic: defineAsyncComponent(() => import('./layouts/Dynamic/index.vue')),
  custom: defineAsyncComponent(() => import('./layouts/Custom/index.vue')),
}
