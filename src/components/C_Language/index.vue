<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-11-19
 * @Description: 语言切换组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <ElDropdown
    v-if="active"
    ref="dropdown"
    size="small"
    :trigger="['hover', 'click']"
    :persistent="false"
    @command="handleLanguageChange"
  >
    <ElButton
      text
      aria-haspopup="menu"
      :aria-label="tooltipText"
      @keydown.esc="dropdown?.handleClose()"
      @keydown.tab="dropdown?.handleClose()"
    >
      <div class="flex items-center">
        <C_Icon
          name="mdi:language"
          :size="18"
          :title="tooltipText"
        />
      </div>
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem
          v-for="option in options"
          :key="option.key"
          :command="option.key"
          :aria-current="option.key === modelValue ? 'true' : undefined"
        >
          <C_Icon
            v-if="option.iconClass"
            :name="option.iconClass"
            :size="16"
          />
          {{ option.label }}
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<script setup lang="ts">
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import {
    computed,
    onActivated,
    onDeactivated,
    ref,
    useTemplateRef,
  } from 'vue'
  import {
    ElButton,
    ElDropdown,
    ElDropdownItem,
    ElDropdownMenu,
  } from 'element-plus'
  import C_Icon from '../C_Icon/index.vue'
  import type { LanguageOption } from './types'

  defineOptions({ name: 'C_Language' })

  const { t } = useComponentLocale()
  const props = withDefaults(
    defineProps<{
      modelValue?: string
      options?: LanguageOption[]
      /** Tooltip 文案，默认 "语言切换" */
      tooltip?: string
    }>(),
    {
      modelValue: 'zh-cn',
      options: () => [
        { key: 'zh-cn', label: '简体中文', iconClass: 'mdi:alpha-c' },
        { key: 'en', label: 'English', iconClass: 'mdi:alpha-u' },
        { key: 'ja', label: '日本語', iconClass: 'mdi:alpha-j' },
        { key: 'ko', label: '한국어', iconClass: 'mdi:alpha-k' },
      ],
    }
  )

  const emit = defineEmits<{
    'update:modelValue': [key: string]
    change: [key: string]
  }>()
  const active = ref(true)
  const dropdown = useTemplateRef('dropdown')
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    // 悬停延迟结束时，旧页面的下拉层应已卸载。
    active.value = false
  })

  /** 当前语言显示名 */
  const currentLabel = computed(() => {
    const opt = props.options.find(o => o.key === props.modelValue)
    return opt?.label ?? props.modelValue
  })

  const tooltipText = computed(
    () => `${props.tooltip ?? t('language.switch')} (${currentLabel.value})`
  )

  const handleLanguageChange = (key: unknown) => {
    if (typeof key !== 'string' || key === props.modelValue) return
    emit('update:modelValue', key)
    emit('change', key)
  }
</script>
