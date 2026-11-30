<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-11-19
 * @Description: 语言切换组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <NDropdown
    v-if="active"
    v-model:show="open"
    size="small"
    trigger="hover"
    :options="finalOptions"
    :value="modelValue"
    @clickoutside="open = false"
    @select="handleLanguageChange"
  >
    <NButton
      text
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="tooltipText"
      @click="open = true"
      @keydown.tab="open = false"
    >
      <div class="flex items-center">
        <C_Icon
          name="mdi:language"
          :size="18"
          :title="tooltipText"
        />
      </div>
    </NButton>
  </NDropdown>
</template>

<script setup lang="ts">
  import { useComponentLocale } from '../../component-config'
  import { computed, h, onActivated, onDeactivated, ref } from 'vue'
  import { NDropdown, NButton } from 'naive-ui'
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
  const open = ref(false)
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    // 悬停延迟结束时，旧页面的下拉层应已卸载。
    active.value = false
    open.value = false
  })

  /** 当前语言显示名 */
  const currentLabel = computed(() => {
    const opt = props.options.find(o => o.key === props.modelValue)
    return opt?.label ?? props.modelValue
  })

  const tooltipText = computed(
    () => `${props.tooltip ?? t('language.switch')} (${currentLabel.value})`
  )

  const finalOptions = computed(() =>
    props.options.map(opt => {
      const icon = opt.iconClass
      return {
        key: opt.key,
        label: opt.label,
        icon: icon ? () => h(C_Icon, { name: icon, size: 16 }) : undefined,
      }
    })
  )

  const handleLanguageChange = (key: string) => {
    open.value = false
    if (key === props.modelValue) return
    emit('update:modelValue', key)
    emit('change', key)
  }
</script>
