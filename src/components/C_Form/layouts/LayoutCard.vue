<template>
  <ElCard
    :shadow="hoverable ? 'hover' : 'never'"
    :style="{
      '--el-card-border-color': bordered === false ? 'transparent' : undefined,
    }"
  >
    <template
      v-if="title || $slots.header || $slots['header-extra']"
      #header
    >
      <div class="c-form-card-header">
        <slot name="header">{{ title }}</slot>
        <slot name="header-extra" />
      </div>
    </template>
    <slot />
  </ElCard>
</template>

<script setup lang="ts">
  import { ElCard } from 'element-plus'

  defineProps<{ bordered?: boolean; hoverable?: boolean; title?: string }>()
</script>

<style scoped>
  .c-form-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .c-form-card-header > :only-child {
    flex: 1;
    min-width: 0;
  }
</style>
