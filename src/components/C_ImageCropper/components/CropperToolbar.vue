<template>
  <div class="cropper-toolbar">
    <ElButtonGroup>
      <ElButton
        v-for="item in ratioPresets"
        :key="item.value"
        :type="
          elementButton(currentRatio === item.value ? 'primary' : 'default')
        "
        :disabled="disabled"
        @click="$emit('ratio', item.value)"
      >
        {{ item.label }}
      </ElButton>
    </ElButtonGroup>

    <ElDivider direction="vertical" />

    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="逆时针旋转 90°"
          @click="$emit('rotate', -90)"
        >
          <template #icon><C_Icon name="mdi:rotate-left" /></template>
        </ElButton> </template
      ><template #content> 逆时针旋转 90° </template></ElTooltip
    >
    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="顺时针旋转 90°"
          @click="$emit('rotate', 90)"
        >
          <template #icon><C_Icon name="mdi:rotate-right" /></template>
        </ElButton> </template
      ><template #content> 顺时针旋转 90° </template></ElTooltip
    >

    <ElDivider direction="vertical" />

    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="水平翻转"
          @click="$emit('flipX')"
        >
          <template #icon><C_Icon name="mdi:flip-horizontal" /></template>
        </ElButton> </template
      ><template #content> 水平翻转 </template></ElTooltip
    >
    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="垂直翻转"
          @click="$emit('flipY')"
        >
          <template #icon><C_Icon name="mdi:flip-vertical" /></template>
        </ElButton> </template
      ><template #content> 垂直翻转 </template></ElTooltip
    >

    <ElDivider direction="vertical" />

    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="放大"
          @click="$emit('zoom', 0.1)"
        >
          <template #icon><C_Icon name="mdi:magnify-plus-outline" /></template>
        </ElButton> </template
      ><template #content> 放大 </template></ElTooltip
    >
    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="缩小"
          @click="$emit('zoom', -0.1)"
        >
          <template #icon><C_Icon name="mdi:magnify-minus-outline" /></template>
        </ElButton> </template
      ><template #content> 缩小 </template></ElTooltip
    >

    <ElDivider direction="vertical" />

    <ElTooltip>
      <template #default>
        <ElButton
          size="small"
          text
          :disabled="disabled"
          aria-label="重置裁剪"
          @click="$emit('reset')"
        >
          <template #icon><C_Icon name="mdi:refresh" /></template>
        </ElButton> </template
      ><template #content> 重置 </template></ElTooltip
    >
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElButtonGroup, ElDivider, ElTooltip } from 'element-plus'
  import { elementButton } from '../../../adapters/element-plus/controls'

  import C_Icon from '../../C_Icon/index.vue'
  import type { AspectRatioPreset } from '../types'

  defineProps<{
    currentRatio: number
    ratioPresets: AspectRatioPreset[]
    disabled?: boolean
  }>()

  defineEmits<{
    ratio: [value: number]
    rotate: [angle: number]
    flipX: []
    flipY: []
    zoom: [scale: number]
    reset: []
  }>()
</script>

<style lang="scss" scoped>
  .cropper-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    padding: 8px 0;
  }
</style>
