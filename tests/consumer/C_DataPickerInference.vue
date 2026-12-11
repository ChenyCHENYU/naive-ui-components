<script setup lang="ts">
  import { ref } from 'vue'
  import {
    C_DataPicker,
    createLocalDataPickerSource as createLegacyLocalSource,
    type DataPickerValue,
  } from '@robot-admin/element-plus-components/C_DataPicker'
  import { createLocalDataPickerSource } from '@robot-admin/element-plus-components/workflows'

  const material = { id: 1, name: '物料' }
  const source = {
    rowKey: 'id' as const,
    request: async () => ({ rows: [material], total: 1 }),
    value: (row: typeof material) => row.id,
    label: (row: typeof material) => row.name,
  }
  const single = ref<number | null>(null)
  const multiple = ref<number[]>([])
  const savedSelection = ref<DataPickerValue | DataPickerValue[] | null>(null)
  const invalid = ref<string | null>(null)
  const local = createLocalDataPickerSource({
    rows: [material],
    rowKey: 'id',
    value: row => row.id,
    label: row => row.name,
  })
  const legacySource = {
    rowKey: source.rowKey,
    request: source.request,
    label: source.label,
  }
  const legacyLocal = createLegacyLocalSource({
    rows: [material],
    rowKey: 'id',
    label: source.label,
  })
  function setChecked(keys: number[]) {
    multiple.value = keys
  }
</script>

<template>
  <C_DataPicker
    v-model="single"
    :source="source"
    :columns="[]"
    :multiple="false"
  />
  <C_DataPicker
    v-model="multiple"
    :source="source"
    :columns="[]"
    multiple
  />
  <C_DataPicker
    v-model="multiple"
    :source="local"
    :columns="[]"
    multiple
  />
  <C_DataPicker
    v-model="savedSelection"
    :source="legacySource"
    :columns="[]"
    multiple
  />
  <C_DataPicker
    v-model="savedSelection"
    :source="legacyLocal"
    :columns="[]"
    multiple
  />
  <!-- @vue-expect-error Single selection publishes a scalar. -->
  <C_DataPicker
    :source="source"
    :columns="[]"
    :multiple="false"
    @update:model-value="setChecked"
  />
  <!-- @vue-expect-error A numeric source must not update a string model. -->
  <C_DataPicker
    v-model="invalid"
    :source="source"
    :columns="[]"
    :multiple="false"
  />
</template>
