/** Cell and row editors share the same Element Plus control map. */
import { defineAsyncComponent, type Component } from 'vue'
import { ElInput, ElInputNumber, ElSwitch } from 'element-plus'
import { C_Select, C_AutoComplete } from '../../internal/sourceControls'
import type { EditType } from './types'

export const EDIT_COMPONENTS: Record<EditType, Component> = {
  number: ElInputNumber,
  autocomplete: C_AutoComplete,
  switch: ElSwitch,
  input: ElInput,
  email: ElInput,
  mobile: ElInput,
  date: defineAsyncComponent(() => import('./components/dateEditor')),
  select: C_Select,
  textarea: ElInput,
}
