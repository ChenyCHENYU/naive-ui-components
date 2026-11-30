<template>
  <NDrawer
    :show="show"
    width="min(420px, calc(100vw - 24px))"
    placement="right"
    @update:show="emit('update:show', $event)"
  >
    <NDrawerContent
      :title="title"
      :style="theme"
      closable
    >
      <ColumnSettings
        :columns="columns"
        @change="emit('change', $event)"
        @reset="emit('reset')"
      />
    </NDrawerContent>
  </NDrawer>
</template>

<script setup lang="ts">
  import type { CSSProperties } from 'vue'
  import { NDrawer, NDrawerContent } from 'naive-ui'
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
