<template>
  <div class="c-filter-builder__rule">
    <div class="c-filter-builder__controls">
      <LocalSelect
        class="c-filter-builder__field"
        :model-value="rule.field"
        :options="settings.fieldOptions"
        :size="settings.size"
        :disabled="settings.disabled"
        :placeholder="t('field')"
        :aria-label="t('field')"
        @update:model-value="setField"
      />
      <LocalSelect
        class="c-filter-builder__operator"
        :model-value="rule.operator"
        :options="operatorOptions"
        :size="settings.size"
        :disabled="settings.disabled || !field"
        :placeholder="t('operator')"
        :aria-label="t('operator')"
        @update:model-value="setOperator"
      />
      <div
        v-if="field && operatorValid && hasFilterValue(rule.operator)"
        class="c-filter-builder__value"
      >
        <ElInput
          v-if="field.type === 'text'"
          :model-value="textValue"
          :size="elementSize(settings.size)"
          :disabled="settings.disabled"
          v-bind="{ 'aria-label': t('value') }"
          :placeholder="t('value')"
          @update:model-value="value => setValue(value || null)"
        />
        <ElInputNumber
          v-else-if="field.type === 'number'"
          :value-on-clear="null"
          :model-value="numberValue"
          :size="elementSize(settings.size)"
          :disabled="settings.disabled"
          v-bind="{ 'aria-label': t('value') }"
          :placeholder="t('value')"
          :controls="false"
          @update:model-value="value => setValue(value ?? null)"
        />
        <ElDatePicker
          v-else-if="field.type === 'date'"
          :model-value="dateValue"
          value-format="YYYY-MM-DD"
          :size="elementSize(settings.size)"
          :disabled="settings.disabled"
          :placeholder="t('value')"
          :aria-label="t('value')"
          clearable
          @update:model-value="
            value => setValue(typeof value === 'string' ? value : null)
          "
        />
        <LocalSelect
          v-else
          :model-value="choiceValue"
          :options="valueOptions"
          :size="settings.size"
          :disabled="settings.disabled"
          :placeholder="t('value')"
          :aria-label="t('value')"
          clearable
          @update:model-value="setChoice"
        />
      </div>
      <ElButton
        native-type="button"
        text
        :size="elementSize(settings.size)"
        :disabled="settings.disabled"
        :aria-label="t('removeRule')"
        @click="emit('remove')"
      >
        {{ t('remove') }}
      </ElButton>
    </div>
    <small
      v-if="issue"
      class="c-filter-builder__issue"
      >{{ issue }}</small
    >
  </div>
</template>

<script setup lang="ts" generic="K extends string">
  import { ElButton, ElDatePicker, ElInput, ElInputNumber } from 'element-plus'
  import LocalSelect from '../C_Select/index.vue'
  import { elementSize } from '../../adapters/element-plus/controls'

  import { computed } from 'vue'
  import type { SelectOptionItem } from '../C_Select/types'
  import type { FilterEditorSettings } from './editor'
  import { getFilterOperators, hasFilterValue, isFilterDate } from './model'
  import type { FilterOperator, FilterRule, FilterValue } from './types'

  const props = defineProps<{
    rule: FilterRule<K>
    settings: FilterEditorSettings<K>
    issue?: string
  }>()
  const emit = defineEmits<{
    update: [rule: FilterRule<K>]
    remove: []
  }>()
  const t = (key: string) => props.settings.t(key)
  const field = computed(() => props.settings.fields.get(props.rule.field))
  const operators = computed(() =>
    field.value ? getFilterOperators(field.value) : []
  )
  const operatorOptions = computed(() =>
    operators.value.map(value => ({ value, label: t(`operators.${value}`) }))
  )
  const operatorValid = computed(() =>
    operators.value.includes(props.rule.operator)
  )
  const textValue = computed(() =>
    typeof props.rule.value === 'string' ? props.rule.value : null
  )
  const dateValue = computed(() =>
    isFilterDate(props.rule.value) ? props.rule.value : null
  )
  const numberValue = computed(() =>
    typeof props.rule.value === 'number' && Number.isFinite(props.rule.value)
      ? props.rule.value
      : null
  )
  const choiceValue = computed(() =>
    typeof props.rule.value === 'boolean'
      ? String(props.rule.value)
      : (textValue.value ?? numberValue.value)
  )
  const valueOptions = computed<SelectOptionItem<string | number>[]>(() =>
    field.value?.type === 'select'
      ? field.value.options.map(({ value, label, disabled }) => ({
          value,
          label,
          disabled,
        }))
      : [
          { value: 'true', label: t('true') },
          { value: 'false', label: t('false') },
        ]
  )

  const setField = (key: K | null) => {
    if (key == null) return
    const nextField = props.settings.fields.get(key)
    const operator = nextField && getFilterOperators(nextField)[0]
    if (!props.settings.disabled && operator && key !== props.rule.field) {
      emit('update', { ...props.rule, field: key, operator, value: null })
    }
  }
  const setOperator = (operator: FilterOperator | null) => {
    if (
      operator == null ||
      props.settings.disabled ||
      !operators.value.includes(operator)
    )
      return
    emit('update', {
      ...props.rule,
      operator,
      value: hasFilterValue(operator) ? props.rule.value : null,
    })
  }
  const setValue = (value: FilterValue) => {
    if (
      !props.settings.disabled &&
      operatorValid.value &&
      hasFilterValue(props.rule.operator)
    ) {
      emit('update', { ...props.rule, value })
    }
  }
  const setChoice = (value: string | number | null) => {
    if (
      value !== null &&
      !valueOptions.value.some(
        option => option.value === value && !option.disabled
      )
    )
      return
    setValue(
      field.value?.type === 'boolean' && value !== null
        ? value === 'true'
        : value
    )
  }
</script>
