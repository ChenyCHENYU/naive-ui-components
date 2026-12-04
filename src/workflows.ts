/** 可选组合工作流入口；普通表格与表单不会因此挂载资源或监听器。 */
export { defineActions } from './components/C_ActionBar/presets'
export { createLocalDataPickerSource } from './components/C_DataPicker/localSource'
export type { LocalDataPickerSourceOptions } from './components/C_DataPicker/localSource'
export {
  defineFormConfig,
  defineFormOptions,
} from './components/C_Form/helpers'
export { useFormModalEditor } from './components/C_FormModal/useFormModalEditor'
export {
  serializeSearch,
  type SerializeSearchOptions,
} from './components/C_FormSearch/serializeSearch'
export { useDataResource } from './composables/useDataResource'
export type {
  DataResourceOptions,
  DataResourceStatus,
} from './composables/useDataResource'
export { useTabbedQuery } from './composables/useTabbedQuery'
export type {
  TabbedQueryContext,
  TabbedQueryOptions,
  TabbedQueryResult,
} from './composables/useTabbedQuery'
export { useValidationScope } from './composables/useValidationScope'
export type { ValidationParticipant } from './composables/useValidationScope'
export { useFormArray } from './composables/useFormArray'
export type { FormArrayEntry } from './composables/useFormArray'
