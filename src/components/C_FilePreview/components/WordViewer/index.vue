<!--
  WordViewer — Word 文档预览子组件
  负责: 目录导航 + 缩放 + 文档内容渲染
-->
<template>
  <div class="file-container word-container">
    <div class="file-toolbar">
      <div class="flex gap-2 items-center">
        <ElButton
          size="small"
          @click="showOutline = !showOutline"
        >
          <template #icon><C_Icon name="ic:outline-list" /></template>
          {{ showOutline ? '隐藏' : '显示' }}目录
        </ElButton>
        <ElDivider direction="vertical" />
        <ElButton
          size="small"
          aria-label="缩小"
          :disabled="wordZoom <= 50"
          @click="adjustWordZoom('out')"
        >
          <template #icon><C_Icon name="ic:outline-zoom-out" /></template>
        </ElButton>
        <span class="text-sm text-gray-600 min-w-12 text-center">
          {{ wordZoom }}%
        </span>
        <ElButton
          size="small"
          aria-label="放大"
          :disabled="wordZoom >= 200"
          @click="adjustWordZoom('in')"
        >
          <C_Icon
            class="preview-action-icon"
            name="ic:outline-zoom-in"
          />
        </ElButton>
        <ElButton
          size="small"
          @click="adjustWordZoom('reset')"
        >
          <template #icon><C_Icon name="ic:outline-fit-screen" /></template>
          重置
        </ElButton>
      </div>
    </div>

    <div class="word-layout">
      <div class="word-main">
        <!-- 侧边栏目录 -->
        <div
          v-if="showOutline"
          class="word-outline"
        >
          <div class="outline-header">
            <h3 class="text-sm font-semibold">文档目录</h3>
          </div>
          <div class="outline-content">
            <div
              v-for="(heading, index) in headings"
              :key="index"
              class="outline-item"
              :class="`level-${heading.level}`"
              @click="scrollToHeading(heading.id)"
            >
              {{ heading.text }}
            </div>
          </div>
        </div>

        <!-- 主要内容区域 -->
        <div class="word-content">
          <div
            ref="documentRef"
            class="word-document"
            :style="{
              transform: `scale(${wordZoom / 100})`,
              transformOrigin: 'top center',
            }"
            v-html="content"
          ></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref } from 'vue'
  import { C_Icon } from '../../../C_Icon'
  import { ElButton, ElDivider } from 'element-plus'
  import { createZoomHandler, ZOOM_CONFIGS } from '../../data'
  import type { DocHeading } from '../../types'

  defineProps<{
    content: string
    headings: DocHeading[]
  }>()

  const documentRef = ref<HTMLElement>()
  const showOutline = ref(true)
  const wordZoom = ref(100)

  const adjustWordZoom = createZoomHandler(wordZoom, ZOOM_CONFIGS.word)

  const scrollToHeading = (headingId: string) => {
    Array.from(documentRef.value?.querySelectorAll('[id]') ?? [])
      .find(element => element.id === headingId)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
