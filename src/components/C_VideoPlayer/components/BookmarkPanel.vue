<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-26
 * @Description: 书签面板
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->

<template>
  <div class="vp-bookmark-panel">
    <!-- 添加书签按钮 -->
    <ElButton
      text
      size="small"
      class="vp-bookmark-add-btn"
      @click="handleAdd"
    >
      <template #icon>
        <C_Icon
          name="mdi:bookmark-plus-outline"
          :size="16"
        />
      </template>
      书签
    </ElButton>

    <!-- 书签列表弹窗 -->
    <ElPopover
      v-if="bookmarks.length"
      trigger="click"
      placement="top-start"
      :show-arrow="false"
      @before-enter="popoverVisible = true"
      @after-leave="popoverVisible = false"
      :popper-style="{ ...popoverTheme, maxHeight: '300px', overflowY: 'auto' }"
    >
      <template #reference>
        <ElBadge
          :value="bookmarks.length"
          :max="99"
          type="info"
        >
          <ElButton
            text
            size="small"
            class="vp-bookmark-list-btn"
          >
            列表
          </ElButton>
        </ElBadge>
      </template>

      <div class="vp-bookmark-list">
        <div
          v-for="bm in bookmarks"
          :key="bm.id"
          class="vp-bookmark-item"
        >
          <button
            type="button"
            class="vp-bookmark-time"
            :aria-label="`跳转到 ${formatTime(bm.time)}`"
            @click="$emit('goTo', bm.id)"
          >
            {{ formatTime(bm.time) }}
          </button>

          <span class="vp-bookmark-note">
            {{ bm.note || '无备注' }}
          </span>

          <ElButton
            text
            size="small"
            type="danger"
            :aria-label="`移除 ${formatTime(bm.time)} 的书签`"
            @click="$emit('remove', bm.id)"
          >
            <template #icon
              ><C_Icon
                name="mdi:close"
                :size="14"
            /></template>
          </ElButton>
        </div>
      </div>
    </ElPopover>
  </div>
</template>

<script setup lang="ts">
  import { ElBadge, ElButton, ElPopover } from 'element-plus'

  import { ref } from 'vue'
  import { useElementOverlayTheme } from '../../../adapters/element-plus/theme'
  import { useComponentTheme } from '../../../composables/useComponentTheme'
  import C_Icon from '../../C_Icon/index.vue'
  const themeStyle = useComponentTheme()
  const popoverVisible = ref(false)
  const popoverTheme = useElementOverlayTheme(
    () => themeStyle.value,
    () => popoverVisible.value
  )
  import type { Bookmark } from '../types'

  interface Props {
    bookmarks: Bookmark[]
  }

  defineProps<Props>()

  const emit = defineEmits<{
    add: [note: string]
    remove: [id: string]
    goTo: [id: string]
  }>()

  /** 添加书签 */
  function handleAdd() {
    emit('add', '')
  }

  /** 格式化时间为 mm:ss */
  function formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }
</script>

<style scoped lang="scss">
  .vp-bookmark-panel {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .vp-bookmark-add-btn,
  .vp-bookmark-list-btn {
    color: #fff;
    font-size: 12px;
  }

  .vp-bookmark-list {
    display: flex;
    flex-direction: column;
    min-width: 220px;
    gap: 2px;
  }

  .vp-bookmark-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 4px;
    font-size: 13px;

    &:hover {
      background-color: var(--c-bg-hover, var(--c-theme-bg-hover));
    }
  }

  .vp-bookmark-time {
    appearance: none;
    border: 0;
    padding: 0;
    background: transparent;
    font: inherit;
    color: var(--c-primary, var(--c-theme-primary, #18a058));
    cursor: pointer;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
  }

  .vp-bookmark-note {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.7;
  }
</style>
