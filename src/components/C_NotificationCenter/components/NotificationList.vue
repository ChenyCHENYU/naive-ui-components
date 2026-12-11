<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-27
 * @Description: 消息列表
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->

<template>
  <div class="notification-list">
    <!-- 分类 Tab -->
    <div class="notification-list__tabs">
      <button
        v-for="tab in categoryTabs"
        :key="tab.key"
        class="notification-list__tab"
        :class="{
          'notification-list__tab--active': activeCategory === tab.key,
        }"
        type="button"
        :aria-pressed="activeCategory === tab.key"
        @click="$emit('switchCategory', tab.key)"
      >
        <span>{{ tab.label }}</span>
        <span
          v-if="getTabCount(tab.key) > 0"
          class="notification-list__tab-count"
        >
          {{ getTabCount(tab.key) }}
        </span>
      </button>
    </div>

    <!-- 操作栏 -->
    <div
      v-if="messages.length > 0"
      class="notification-list__toolbar"
    >
      <ElButton
        text
        size="small"
        :disabled="busy || (currentUnread !== undefined && currentUnread === 0)"
        :loading="busy"
        @click="$emit('markAllRead')"
      >
        <template #icon>
          <C_Icon
            name="mdi:check-all"
            :size="14"
          />
        </template>
        {{ t('notification.allRead') }}
      </ElButton>
      <ElButton
        text
        size="small"
        :disabled="busy"
        @click="$emit('clear')"
      >
        <template #icon>
          <C_Icon
            name="mdi:delete-sweep-outline"
            :size="14"
          />
        </template>
        {{ t('notification.clear') }}
      </ElButton>
    </div>

    <!-- 消息列表 -->
    <ElScrollbar
      class="notification-list__scroll"
      :style="{ maxHeight: `${scrollHeight}px` }"
    >
      <template v-if="loading && messages.length === 0">
        <!-- 骨架屏 -->
        <div
          v-for="i in 4"
          :key="i"
          class="notification-list__skeleton"
        >
          <ElSkeletonItem
            variant="circle"
            :style="{
              width: typeof 36 === 'number' ? 36 + 'px' : 36,
              height: 36 + 'px',
            }"
          />
          <div class="notification-list__skeleton-text">
            <ElSkeletonItem
              variant="text"
              :style="{
                width: typeof '60%' === 'number' ? '60%' + 'px' : '60%',
                height: 14 + 'px',
              }"
            />
            <ElSkeletonItem
              variant="text"
              :style="{
                width: typeof '90%' === 'number' ? '90%' + 'px' : '90%',
                height: 12 + 'px',
              }"
            />
            <ElSkeletonItem
              variant="text"
              :style="{
                width: typeof '40%' === 'number' ? '40%' + 'px' : '40%',
                height: 10 + 'px',
              }"
            />
          </div>
        </div>
      </template>

      <template v-else-if="messages.length > 0">
        <div class="notification-list__items">
          <template
            v-for="(msg, index) in messages"
            :key="msg.id"
          >
            <slot
              name="item"
              v-bind="slotContext(msg, index)"
            >
              <NotificationItem
                :message="msg"
                :busy="busy || pendingIds.includes(msg.id)"
                @click="$emit('itemClick', $event)"
                @read="$emit('read', $event)"
                @delete="$emit('delete', $event)"
              >
                <template
                  v-if="$slots['item-actions']"
                  #actions
                >
                  <slot
                    name="item-actions"
                    v-bind="slotContext(msg, index)"
                  />
                </template>
              </NotificationItem>
            </slot>
          </template>
        </div>

        <!-- 加载更多 -->
        <button
          v-if="hasMore"
          class="notification-list__load-more"
          type="button"
          :disabled="loading"
          @click="$emit('loadMore')"
        >
          <LoadingGlyph
            v-if="loading"
            :size="14"
          />
          <span>{{
            loading ? t('notification.loading') : t('notification.loadMore')
          }}</span>
        </button>
      </template>

      <!-- 空状态 -->
      <div
        v-else
        class="notification-list__empty"
      >
        <C_Icon
          name="mdi:bell-off-outline"
          :size="48"
          class="notification-list__empty-icon"
        />
        <span class="notification-list__empty-text">{{
          t('notification.empty')
        }}</span>
      </div>
    </ElScrollbar>
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElScrollbar, ElSkeletonItem } from 'element-plus'
  import LoadingGlyph from '../../C_Loading/index.vue'

  import { useComponentLocale } from '../../../component-config'
  import { computed } from 'vue'
  import C_Icon from '../../C_Icon/index.vue'
  import type {
    NotificationMessage,
    NotificationCategoryOption,
    NotificationCenterSlots,
    NotificationCategory,
    NotificationUnreadByCategory,
  } from '../types'
  import { CATEGORY_TABS } from '../constants'
  import NotificationItem from './NotificationItem.vue'

  interface Props {
    /** 消息列表 */
    messages: NotificationMessage[]
    categoryOptions?: readonly NotificationCategoryOption[]
    /** 当前分类 */
    activeCategory: NotificationCategory | 'all'
    /** 各分类未读数 */
    unreadByCategory: NotificationUnreadByCategory
    busy?: boolean
    pendingIds?: readonly string[]
    /** 总未读数 */
    unreadCount: number
    /** 是否加载中 */
    loading: boolean
    /** 是否有更多 */
    hasMore: boolean
    /** 滚动区域高度 */
    scrollHeight?: number
  }

  const { t } = useComponentLocale()
  const props = withDefaults(defineProps<Props>(), {
    scrollHeight: 420,
    busy: false,
    pendingIds: () => [],
  })

  const emit = defineEmits<{
    switchCategory: [key: NotificationCategory | 'all']
    itemClick: [message: NotificationMessage]
    read: [id: string]
    delete: [id: string]
    markAllRead: []
    clear: []
    loadMore: []
  }>()

  defineSlots<Pick<NotificationCenterSlots, 'item' | 'item-actions'>>()
  const slotContext = (message: NotificationMessage, index: number) => ({
    message,
    index,
    busy: props.busy || props.pendingIds.includes(message.id),
    select: () => emit('itemClick', message),
    read: () => emit('read', message.id),
    remove: () => emit('delete', message.id),
  })

  const categoryTabs = computed(() =>
    (props.categoryOptions ?? CATEGORY_TABS).map(tab => ({
      key: tab.key,
      label: props.categoryOptions
        ? (tab.label ?? t(`notification.${tab.key}`))
        : t(`notification.${tab.key}`),
    }))
  )

  /** 当前分类下的未读数 */
  const currentUnread = computed(() => {
    if (props.activeCategory === 'all') return props.unreadCount
    return props.unreadByCategory[props.activeCategory]
  })

  /** 获取 Tab 的未读数 */
  function getTabCount(key: NotificationCategory | 'all'): number {
    if (key === 'all') return props.unreadCount
    return props.unreadByCategory[key] ?? 0
  }
</script>

<style scoped lang="scss">
  .notification-list {
    &__tabs {
      display: flex;
      border-bottom: 1px solid var(--c-border, var(--c-theme-border));
      padding: 0 4px;
    }

    &__tab {
      appearance: none;
      border: 0;
      background: transparent;
      font-family: inherit;
      position: relative;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 10px 12px;
      font-size: 13px;
      color: var(--c-text-2, var(--c-theme-text-2));
      cursor: pointer;
      transition: all var(--c-transition, 0.2s ease);
      user-select: none;

      &::after {
        content: '';
        position: absolute;
        bottom: 0;
        left: 12px;
        right: 12px;
        height: 2px;
        background: transparent;
        border-radius: 1px;
        transition: background var(--c-transition, 0.2s ease);
      }

      &:hover {
        color: var(--c-text-1, var(--c-theme-text-1));
      }

      &--active {
        color: var(--c-primary, var(--c-theme-primary));
        font-weight: 500;

        &::after {
          background: var(--c-primary, var(--c-theme-primary));
        }
      }
    }

    &__tab-count {
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 8px;
      background: color-mix(
        in srgb,
        var(--c-error, var(--c-theme-error, #d03050)) 16%,
        var(--c-bg-surface, var(--c-theme-bg-surface, #fff))
      );
      color: var(--c-text-1, var(--c-theme-text-1, #262626));
      font-size: 10px;
      font-weight: 600;
      line-height: 16px;
      text-align: center;
    }

    &__toolbar {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      padding: 6px 16px;
      border-bottom: 1px solid var(--c-border, var(--c-theme-border));
    }

    &__scroll {
      flex: 1;
    }

    &__skeleton {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 16px;
    }

    &__skeleton-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    &__load-more {
      appearance: none;
      border: 0;
      background: transparent;
      font-family: inherit;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 12px;
      font-size: 12px;
      color: var(--c-text-2, var(--c-theme-text-2));
      cursor: pointer;
      transition: color var(--c-transition, 0.2s ease);

      &:hover {
        color: var(--c-primary, var(--c-theme-primary));
      }
    }

    &__empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 60px 0;
      gap: 12px;
    }

    &__empty-icon {
      color: var(--c-text-4, var(--c-theme-text-4));
      opacity: 0.5;
    }

    &__empty-text {
      font-size: 13px;
      color: var(--c-text-4, var(--c-theme-text-4));
    }
  }
</style>
