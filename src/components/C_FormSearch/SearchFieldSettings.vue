<template>
  <ElPopover
    trigger="click"
    placement="bottom-end"
    :show-arrow="false"
  >
    <template #reference>
      <ElButton
        :size="size"
        :aria-label="t('search.fieldSettings')"
      >
        <span
          class="i-mdi:tune-variant"
          aria-hidden="true"
        />
        {{ t('search.fields') }}
      </ElButton>
    </template>
    <div
      class="search-field-settings"
      role="group"
      :aria-label="t('search.fieldSettings')"
    >
      <ElCheckboxGroup
        :model-value="value"
        @update:model-value="next => emit('update', next.map(String))"
      >
        <ElCheckbox
          v-for="field in fields"
          :key="field.key"
          :value="field.key"
          :disabled="field.locked"
          :label="field.label"
        />
      </ElCheckboxGroup>
      <ElButton
        link
        size="small"
        @click="emit('reset')"
        >{{ t('search.restoreFields') }}</ElButton
      >
    </div>
  </ElPopover>
</template>
<script setup lang="ts">
  import {
    ElButton,
    ElCheckbox,
    ElCheckboxGroup,
    ElPopover,
  } from 'element-plus'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import type { ComponentLocale } from '../../core/contracts'
  const props = defineProps<{
    fields: readonly { key: string; label: string; locked: boolean }[]
    value: string[]
    size: 'small' | 'default' | 'large'
    locale?: ComponentLocale
  }>()
  const emit = defineEmits<{ update: [keys: string[]]; reset: [] }>()
  const { t } = useComponentLocale(() => props.locale)
</script>
<style scoped lang="scss">
  .search-field-settings {
    max-inline-size: min(20rem, calc(100vw - 3rem));
    :deep(.el-checkbox-group) {
      display: grid;
      gap: 8px;
      max-block-size: min(24rem, 55vh);
      overflow: auto;
      margin-block-end: 12px;
    }
  }
</style>
