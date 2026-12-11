<template>
  <section
    class="c-batch-result"
    :aria-label="resolvedTitle"
  >
    <header class="c-batch-result__header">
      <strong>{{ resolvedTitle }}</strong>
      <span role="status">{{
        t('batch.summary', {
          total: counts.all,
          success: counts.success,
          failure: counts.failure,
          conflict: counts.conflict,
          skipped: counts.skipped,
        })
      }}</span>
    </header>
    <div class="c-batch-result__toolbar">
      <LocalSelect
        v-model="filter"
        :options="options"
        size="small"
        :aria-label="t('batch.filterLabel')"
      />
      <ElButton
        v-if="showRetry"
        size="small"
        :disabled="!retryKeys.length"
        @click="emit('retry', [...retryKeys])"
      >
        <template #icon>
          <span
            class="i-mdi:refresh w-4 h-4"
            aria-hidden="true"
          />
        </template>
        {{ t('batch.retry', { count: retryKeys.length }) }}
      </ElButton>
    </div>
    <C_Table
      :data="rows"
      :columns="columns"
      row-key="key"
      :config="tableConfig"
    />
    <ElPagination
      v-if="filtered.length > pageSize"
      v-model:current-page="page"
      :page-size="pageSize"
      :total="filtered.length"
      size="small"
    />
  </section>
</template>

<script setup lang="ts" generic="K extends string | number">
  import { ElButton, ElPagination, ElTag } from 'element-plus'
  import LocalSelect from '../C_Select/index.vue'

  import { h, computed } from 'vue'

  import C_Table from '../C_Table/index.vue'
  import type { TableColumn, TableConfig } from '../C_Table'
  import type { BatchOperationResult } from '../../core/batchPatch'
  import type { BatchResultProps, BatchResultEmits } from './types'
  import { useBatchResults } from './data'

  defineOptions({ name: 'C_BatchResult' })
  const props = withDefaults(defineProps<BatchResultProps<K>>(), {
    pageSize: 20,
    showRetry: true,
  })
  const emit = defineEmits<BatchResultEmits<K>>()
  const {
    filter,
    page,
    pageSize,
    counts,
    options,
    filtered,
    rows,
    retryKeys,
    t,
  } = useBatchResults(props)
  const resolvedTitle = computed(() => props.title ?? t('batch.title'))
  const colors = {
    success: 'success',
    failure: 'danger',
    conflict: 'warning',
    skipped: 'info',
  } as const
  const columns = computed(() => {
    const result: TableColumn<BatchOperationResult<K>>[] = [
      { key: 'key', title: t('batch.id'), minWidth: 130 },
      {
        key: 'status',
        title: t('batch.status'),
        width: 90,
        render: row =>
          h(
            ElTag,
            { size: 'small', type: colors[row.status] },
            {
              default: () => t(`batch.${row.status}`),
            }
          ),
      },
      { key: 'message', title: t('batch.message'), minWidth: 220 },
    ]
    if (props.showRetry) {
      result.push({
        key: 'retryable',
        title: t('batch.retryColumn'),
        width: 90,
        render: row =>
          row.retryable &&
          (row.status === 'failure' || row.status === 'conflict')
            ? t('batch.retryable')
            : '—',
      })
    }
    return result
  })
  const tableConfig = computed<TableConfig<BatchOperationResult<K>>>(() => ({
    locale: props.locale,
    density: 'compact',
    pagination: false,
    toolbar: { show: false },
    display: { singleLine: false, maxHeight: 420 },
    // Ordinary result pages are bounded. Reserve measured virtual rows for larger pages.
    virtualScroll: { enabled: rows.value.length > 20, maxHeight: 420 },
  }))
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
