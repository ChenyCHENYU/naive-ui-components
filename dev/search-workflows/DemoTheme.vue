<script setup lang="ts">
  import { computed } from 'vue'
  import { ElConfigProvider } from 'element-plus'
  import zhCn from 'element-plus/es/locale/lang/zh-cn'
  import {
    createComponentTheme,
    type ComponentThemeConfig,
  } from '@robot-admin/element-plus-components/config'
  import 'element-plus/es/components/button/style/css'
  import 'element-plus/es/components/switch/style/css'
  import 'element-plus/es/components/tag/style/css'

  const props = defineProps<{
    dark?: boolean
    theme?: ComponentThemeConfig
  }>()
  const config = computed(
    () =>
      props.theme ??
      createComponentTheme({ mode: props.dark ? 'dark' : 'light' })
  )
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div
      :style="config.style"
      :data-theme="config.mode"
    >
      <slot />
    </div>
  </ElConfigProvider>
</template>

<style>
  .demo-tag-borderless {
    border-color: transparent;
  }
</style>
