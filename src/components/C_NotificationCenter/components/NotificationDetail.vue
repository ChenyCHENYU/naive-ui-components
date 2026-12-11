<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-27
 * @Description: 消息详情
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->

<template>
  <div class="notification-detail">
    <!-- 返回栏 -->
    <div class="notification-detail__back">
      <ElButton
        text
        size="small"
        @click="$emit('back')"
      >
        <template #icon>
          <C_Icon
            name="mdi:arrow-left"
            :size="16"
          />
        </template>
        {{ t('notification.back') }}
      </ElButton>
    </div>

    <!-- 消息头部 -->
    <div class="notification-detail__header">
      <h3 class="notification-detail__title">{{ message.title }}</h3>
      <div class="notification-detail__meta">
        <ElTag
          :type="elementTag(categoryTag.color)"
          size="small"
          round
        >
          <template #icon>
            <C_Icon
              :name="categoryTag.icon"
              :size="12"
            />
          </template>
          {{ t(`notification.${message.category}`) }}
        </ElTag>
        <ElTag
          v-if="message.priority === 'urgent' || message.priority === 'high'"
          :type="elementTag(priorityTag.type)"
          size="small"
          round
        >
          {{ t(`notification.${message.priority}`) }}
        </ElTag>
        <span class="notification-detail__time">{{ formattedTime }}</span>
      </div>
      <div
        v-if="message.sender"
        class="notification-detail__sender"
      >
        <ElAvatar
          v-if="message.sender.avatar"
          :src="message.sender.avatar"
          :size="20"
          shape="circle"
        />
        <span>{{ message.sender.name }}</span>
      </div>
    </div>

    <!-- 消息内容 -->
    <ElScrollbar
      class="notification-detail__content"
      :style="{ maxHeight: `${scrollHeight}px` }"
    >
      <div
        v-if="message.content"
        class="notification-detail__body"
        v-html="sanitizedContent"
      />
      <div
        v-else
        class="notification-detail__body"
      >
        {{ message.summary }}
      </div>
    </ElScrollbar>

    <!-- 操作区 -->
    <div
      v-if="message.actionUrl"
      class="notification-detail__footer"
    >
      <ElButton
        type="primary"
        size="small"
        @click="handleAction"
      >
        {{ message.actionText || t('notification.details') }}
        <template #icon>
          <C_Icon
            name="mdi:arrow-right"
            :size="16"
          />
        </template>
      </ElButton>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElAvatar, ElButton, ElScrollbar, ElTag } from 'element-plus'
  import { elementTag } from '../../../adapters/element-plus/controls'

  import { useComponentLocale } from '../../../component-config'
  import { computed } from 'vue'
  import C_Icon from '../../C_Icon/index.vue'
  import type { NotificationMessage } from '../types'
  import { CATEGORY_MAP, PRIORITY_MAP } from '../constants'
  import { useNotificationFormat } from '../composables/useNotificationFormat'
  import { sanitizeRichHtml } from '../../../utils/html'
  import { resolveNotificationActionUrl } from '../actionUrl'

  interface Props {
    /** 消息数据 */
    message: NotificationMessage
    /** 内容滚动区高度 */
    scrollHeight?: number
  }

  const { t } = useComponentLocale()
  const props = withDefaults(defineProps<Props>(), {
    scrollHeight: 320,
  })

  const emit = defineEmits<{
    back: []
    action: [url: string]
    navigate: [url: string]
  }>()
  const { formatRelativeTime } = useNotificationFormat()

  /** 分类标签 */
  const categoryTag = computed(
    () => CATEGORY_MAP[props.message.category] ?? CATEGORY_MAP.system
  )

  /** 优先级标签 */
  const priorityTag = computed(
    () => PRIORITY_MAP[props.message.priority] ?? PRIORITY_MAP.normal
  )

  /** 格式化时间 */
  const formattedTime = computed(() =>
    formatRelativeTime(props.message.timestamp)
  )

  const sanitizedContent = computed(() =>
    sanitizeRichHtml(props.message.content || '')
  )

  /** 处理操作按钮点击 */
  function handleAction() {
    const action = resolveNotificationActionUrl(props.message.actionUrl)
    if (!action) return

    emit('action', action.url)
    if (action.kind === 'external') {
      window.open(action.url, '_blank', 'noopener,noreferrer')
    } else {
      emit('navigate', action.url)
    }
  }
</script>

<style scoped lang="scss">
  .notification-detail {
    display: flex;
    flex-direction: column;
    height: 100%;

    &__back {
      padding: 8px 16px;
      border-bottom: 1px solid var(--c-border, var(--c-theme-border));
    }

    &__header {
      padding: 16px;
      border-bottom: 1px solid var(--c-border, var(--c-theme-border));
    }

    &__title {
      font-size: 15px;
      font-weight: 600;
      color: var(--c-text-1, var(--c-theme-text-1));
      line-height: 1.5;
      margin: 0 0 8px;
    }

    &__meta {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    &__time {
      font-size: 11px;
      color: var(--c-text-4, var(--c-theme-text-4));
    }

    &__sender {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--c-text-2, var(--c-theme-text-2));
    }

    &__content {
      flex: 1;
      min-height: 0;
    }

    &__body {
      padding: 16px;
      font-size: 13px;
      line-height: 1.7;
      color: var(--c-text-1, var(--c-theme-text-1));
      word-break: break-word;

      :deep(p) {
        margin: 0 0 8px;
      }

      :deep(ul),
      :deep(ol) {
        padding-left: 20px;
        margin: 8px 0;
      }

      :deep(li) {
        margin: 4px 0;
      }

      :deep(strong) {
        font-weight: 600;
        color: var(--c-primary, var(--c-theme-primary));
      }
    }

    &__footer {
      padding: 12px 16px;
      border-top: 1px solid var(--c-border, var(--c-theme-border));
      display: flex;
      justify-content: flex-end;
    }
  }
</style>
