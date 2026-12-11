import { computed, createApp, h, ref } from 'vue'
import type {
  ActionItem,
  ActionDropdownItem,
} from '@robot-admin/element-plus-components/C_ActionBar'
import type {
  TableProps,
  TableConfig,
} from '@robot-admin/element-plus-components/C_Table'
import { ElInput, type FormItemRule, type FormRules } from 'element-plus'
import { ELEMENT_RULES, ELEMENT_COMBOS } from '@robot-admin/form-validate'
import Components, {
  C_Form,
  C_Table,
  createHighlight,
  createFormRendererRegistry,
  type ComponentLibOptions,
  type HighlightAPI,
} from '@robot-admin/element-plus-components'
import {
  defineFormOptions,
  useCForm,
  type FieldPath,
  type FieldPathValue,
  type FormConfig,
  type FormOption,
  type UseCFormReturn,
} from '@robot-admin/element-plus-components/C_Form'
import { useSearchState } from '@robot-admin/element-plus-components/C_FormSearch'
import type { MenuExpose } from '@robot-admin/element-plus-components/C_Menu'
import { RobotElementPlusResolver } from '@robot-admin/element-plus-components/resolver'

interface Model {
  name: string
  enabled: boolean
}

const options = defineFormOptions<Model>([
  { type: 'input', prop: 'name', label: 'Name' },
])
const form: UseCFormReturn<Model> = useCForm({
  initialValues: { name: '', enabled: true },
  options,
})
const { name }: Pick<Model, 'name'> = form.model.value
const field: FieldPath<Model> = 'name'
// @ts-expect-error Fields must belong to the business model.
const invalidField: FieldPath<Model> = 'missing'

declare const menu: MenuExpose
declare const search: ReturnType<typeof useSearchState>
menu.menuRef?.open('settings')
search.formRef.value?.clearValidate()
const highlight: HighlightAPI = createHighlight({ autoDetect: true })
const renderers = createFormRendererRegistry({
  input: props => h(ElInput, { ...props, clearable: true }),
})
const pluginOptions: ComponentLibOptions = { formRenderers: renderers }
createApp({ render: () => null }).use(Components, pluginOptions)
void [
  Components.install,
  C_Form,
  C_Table,
  RobotElementPlusResolver,
  name,
  field,
  invalidField,
  highlight.getLoadedLanguages(),
]

// Publish-time contract: template-facing events and inferred instances preserve business models.
interface ChildModel {
  id: number
  title: string
}
type TablePublicProps = Parameters<typeof C_Table<Model, ChildModel>>[0]
type TablePublicExpose = Parameters<
  NonNullable<Parameters<typeof C_Table<Model, ChildModel>>[2]>
>[0]
type IsAny<T> = 0 extends 1 & T ? true : false
type Assert<T extends true> = T
type SaveRowIsTyped = Assert<
  IsAny<Parameters<NonNullable<TablePublicProps['onSave']>>[0]> extends false
    ? true
    : false
>
const saveHandler: NonNullable<TablePublicProps['onSave']> = row =>
  row.name.toUpperCase()
// @ts-expect-error Wrong callback models must fail on the published component props.
const wrongSaveHandler: NonNullable<TablePublicProps['onSave']> = (_row: {
  name: number
}) => _row.name.toFixed()
declare const tableInstance: TablePublicExpose
const { name: selectedName }: { name: string } =
  tableInstance.getSelectedRows()[0]
const { title: childTitle }: { title: string } =
  tableInstance.getChildSelectedRows(1)[0]
const saveRowIsTyped: SaveRowIsTyped = true
void [saveHandler, wrongSaveHandler, selectedName, childTitle, saveRowIsTyped]

interface RecursiveFormModel {
  name: string
  count: number
  parent?: RecursiveFormModel
  children?: RecursiveFormModel[]
}
const deepField: FieldPath<RecursiveFormModel> =
  'parent.parent.parent.parent.parent.name'
const arrayField: FieldPath<RecursiveFormModel> = 'children.0.children.0.name'
// @ts-expect-error Recursive paths retain the six-property depth limit.
const tooDeepField: FieldPath<RecursiveFormModel> =
  'parent.parent.parent.parent.parent.parent.name'
const nestedValue: FieldPathValue<RecursiveFormModel, 'children.0.count'> = 1
// @ts-expect-error Nested array field values retain the declared number type.
const wrongNestedValue: FieldPathValue<RecursiveFormModel, 'children.0.count'> =
  'wrong'

// TypeScript 5.8 must compare Vue's unwrapped FormOption union without recursion.
interface OptionalFormModel {
  employeeId?: string
  fullName?: string
  gender?: 'male' | 'female'
  birthDate?: number
  phone?: string
  email?: string
  address?: string
  department?: string
  position?: string
  joinDate?: number
  salary?: number
  skills?: string[]
  performance?: number
  isActive?: boolean
  remarks?: string
}
const optionalFields = ref<FormOption<OptionalFormModel>[]>([])
const updateOptionalFields = (
  fields: FormOption<OptionalFormModel>[]
): void => {
  optionalFields.value = fields
}
const optionalConfig = computed<FormConfig<OptionalFormModel>>(() => ({
  onFieldsChange: updateOptionalFields,
}))
const fieldMetadata = optionalFields.value.map(field => ({
  prop: field.prop,
  label: field.label,
  type: field.type,
}))
const dynamicField: FormOption<object> = {
  type: 'input',
  prop: 'applicationField',
  value: { arbitrary: true },
}
const directAction: ActionItem = { key: 'save', onClick: form.submit }
const directDropdown: ActionDropdownItem = {
  key: 'save',
  label: 'Save',
  onClick: form.submit,
}
const saveModel = async (model: Model) => model
const callbackConfig: TableConfig<Model> = {
  edit: { onSave: saveModel },
  display: { maxHeight: 400, scrollX: 1200 },
  actions: {
    custom: [{ key: 'save', label: 'Save', icon: 'save', onClick: saveModel }],
  },
}
const submitConfig: FormConfig<Model> = {
  onSubmit: ({ model }) => saveModel(model),
}
const currentProps: TableProps<Model> = {
  data: [form.model.value],
  config: callbackConfig,
  size: 'small',
  minHeight: 100,
  onSave: saveModel,
  'onSelection-change': (_keys, rows) => rows.map(row => row.name),
}
const unsupportedScroll: TableProps<Model> = {
  // @ts-expect-error Use config.display.scrollX; the runtime manages scrolling.
  scrollX: 1200,
}
void unsupportedScroll
const unsupportedProps: TableProps<Model> = {
  // @ts-expect-error 旧编辑属性不属于当前公开运行契约。
  editable: true,
}
void [
  directAction,
  directDropdown,
  submitConfig,
  currentProps,
  unsupportedProps,
]
void [
  deepField,
  arrayField,
  tooDeepField,
  nestedValue,
  wrongNestedValue,
  optionalConfig,
  fieldMetadata,
  dynamicField,
]

// Generated validation rules must assign directly to the official UI contracts.
const nativeRule: FormItemRule = { required: true, message: 'Required' }
const nativeRules: FormRules = { name: [nativeRule] }
const mixedRules = defineFormOptions<Model>([
  {
    prop: 'name',
    type: 'input',
    rules: [
      nativeRule,
      ELEMENT_RULES.required('Name'),
      ...ELEMENT_COMBOS.username(),
    ],
  },
])
void [nativeRules, mixedRules]
