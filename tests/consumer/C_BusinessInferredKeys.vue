<script setup lang="ts">
  import { ref } from 'vue'
  import { C_BatchResult } from '@robot-admin/element-plus-components/C_BatchResult'
  import { C_SectionNav } from '@robot-admin/element-plus-components/C_SectionNav'

  const sections = [
    { key: 'overview', label: 'Overview' },
    { key: 'details', label: 'Details' },
  ] as const
  const failed = [
    { key: 'ORDER-12', status: 'failure', retryable: true },
  ] as const
  const rejected = [{ key: 12, status: 'failure', retryable: true }] as const
  const activeSection = ref('overview')

  const showSection = (section: 'overview' | 'details') => section
  const retryOrders = (keys: string[]) => keys.join(',')
  const retryInvoices = (keys: number[]) =>
    keys.reduce((sum, key) => sum + key, 0)
</script>

<template>
  <C_SectionNav
    :items="sections"
    v-model="activeSection"
    @select="showSection"
  />
  <C_BatchResult
    :results="failed"
    @retry="retryOrders"
  />
  <C_BatchResult
    :results="rejected"
    @retry="retryInvoices"
  />
  <!-- @vue-expect-error A retry callback must accept the numeric keys emitted by the supplied results. -->
  <C_BatchResult
    :results="rejected"
    @retry="retryOrders"
  />
</template>
