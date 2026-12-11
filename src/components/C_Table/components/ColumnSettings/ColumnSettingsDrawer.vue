<template>
  <ElDrawer
    :model-value="show"
    size="min(420px, calc(100vw - 24px))"
    direction="rtl"
    :title="title"
    :style="theme"
    @update:model-value="emit('update:show', $event)"
  >
    <ColumnSettings
      :columns="columns"
      @change="emit('change', $event)"
      @reset="emit('reset')"
    />
  </ElDrawer>
</template>

<script setup lang="ts">
  import type { CSSProperties } from 'vue'
  import { ElDrawer } from 'element-plus'
  import ColumnSettings from './index.vue'

  type SettingsColumns = InstanceType<
    typeof ColumnSettings
  >['$props']['columns']

  defineProps<{
    show: boolean
    title: string
    theme: CSSProperties
    columns: SettingsColumns
  }>()
  const emit = defineEmits<{
    'update:show': [show: boolean]
    change: [columns: SettingsColumns]
    reset: []
  }>()
</script>
