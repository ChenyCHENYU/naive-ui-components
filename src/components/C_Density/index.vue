<!-- 区域密度只覆盖子树的默认值；无额外 DOM、无全局样式或对象写入。 -->
<template><slot /></template>

<script setup lang="ts">
  import { computed, inject, provide, shallowReactive, watch } from 'vue'
  import {
    FORM_GLOBAL_CONFIG_KEY,
    COMPONENT_DENSITY_KEY,
    TABLE_GLOBAL_CONFIG_KEY,
  } from '../../context'
  import type { ComponentDensity } from '../../core/density'

  defineOptions({ name: 'C_Density' })

  function scopedDefaults<T extends object>(resolve: () => T): T {
    const config = shallowReactive({} as T)
    watch(
      resolve,
      (next, previous) => {
        // 保持注入对象的引用，同时跟进父级新增、更新和删除的默认项。
        if (previous)
          for (const key of Object.keys(previous) as (keyof T)[])
            if (!(key in next)) delete config[key]
        Object.assign(config, next)
      },
      { immediate: true, flush: 'sync' }
    )
    return config
  }

  const props = defineProps<{ density: ComponentDensity }>()
  const formDefaults = inject(FORM_GLOBAL_CONFIG_KEY, {})
  const tableDefaults = inject(TABLE_GLOBAL_CONFIG_KEY, {})
  const density = computed(() => props.density)
  provide(COMPONENT_DENSITY_KEY, density)
  provide(
    FORM_GLOBAL_CONFIG_KEY,
    scopedDefaults(() => ({ ...formDefaults, density: density.value }))
  )
  provide(
    TABLE_GLOBAL_CONFIG_KEY,
    scopedDefaults(() => ({
      ...tableDefaults,
      defaults: { ...tableDefaults.defaults, density: density.value },
    }))
  )
</script>
