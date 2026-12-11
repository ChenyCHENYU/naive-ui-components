<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-27
 * @Description: 通知中心组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->

<template>
  <div
    ref="center"
    class="c-notification-center"
    :style="componentTheme"
  >
    <ElPopover
      v-model:visible="core.popoverVisible.value"
      :width="420"
      placement="bottom-end"
      :show-arrow="false"
      popper-class="c-notification-center__popover"
      :popper-style="popoverTheme"
      @after-leave="handlePopoverClose"
    >
      <!-- 触发器：角标铃铛 -->
      <template #reference>
        <NotificationBadge
          :count="core.unreadCount.value"
          :max-count="props.maxBadgeCount"
          :has-urgent="hasUrgentMessage"
          @click="handleBadgeClick"
        />
      </template>

      <!-- 面板内容 -->
      <div
        ref="panel"
        class="c-notification-center__panel"
      >
        <!-- 头部标题 -->
        <div class="c-notification-center__header">
          <span class="c-notification-center__title">{{
            t('notification.title')
          }}</span>
          <div class="c-notification-center__header-extra">
            <!-- WebSocket 连接状态 -->
            <ElTooltip
              v-if="props.wsConfig || core.wsStatus.value !== 'disconnected'"
              trigger="hover"
              placement="top"
            >
              <template #default>
                <span
                  class="c-notification-center__ws-dot"
                  :class="`c-notification-center__ws-dot--${core.wsStatus.value}`"
                /> </template
              ><template #content> {{ wsStatusText }}</template>
            </ElTooltip>
          </div>
        </div>

        <div
          v-if="core.error.value"
          class="c-notification-center__error"
          role="alert"
        >
          <span>{{ core.error.value }}</span>
          <ElButton
            size="small"
            :loading="core.loading.value"
            @click="handleRetry"
            >{{ t('common.retry') }}</ElButton
          >
        </div>

        <slot
          name="filters"
          :controller="core"
        />

        <!-- 列表 / 详情切换 -->
        <Transition
          name="slide-fade"
          mode="out-in"
        >
          <!-- 消息详情 -->
          <NotificationDetail
            v-if="core.selectedMessage.value"
            :key="core.selectedMessage.value.id"
            :message="core.selectedMessage.value"
            @back="core.clearSelection"
            @action="handleAction"
            @navigate="url => emit('navigate', url)"
          />

          <!-- 消息列表 -->
          <NotificationList
            v-else
            :messages="core.filteredMessages.value"
            :category-options="props.categoryOptions"
            :active-category="core.activeCategory.value"
            :unread-by-category="core.unreadByCategory.value"
            :unread-count="core.unreadCount.value"
            :loading="core.loading.value"
            :has-more="core.hasMore.value"
            :busy="core.busy.value"
            :pending-ids="core.pendingIds.value"
            @switch-category="core.switchCategory"
            @item-click="handleItemClick"
            @read="handleRead"
            @delete="handleDelete"
            @mark-all-read="handleMarkAllRead"
            @clear="handleClear"
            @load-more="handleLoadMore"
          >
            <template
              v-if="$slots.item"
              #item="context"
              ><slot
                name="item"
                v-bind="context"
            /></template>
            <template
              v-if="$slots['item-actions']"
              #item-actions="context"
              ><slot
                name="item-actions"
                v-bind="context"
            /></template>
          </NotificationList>
        </Transition>
        <div class="c-notification-center__footer">
          <ElButton
            text
            type="primary"
            size="small"
            @click="handleViewAll"
            >{{ t('notification.viewAll') }}</ElButton
          >
        </div>
      </div>
    </ElPopover>
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElPopover, ElTooltip } from 'element-plus'

  import { useComponentLocale } from '../../component-config'
  import { computed, useTemplateRef, watch } from 'vue'
  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import type {
    NotificationCenterProps,
    NotificationCenterEmits,
    NotificationCenterSlots,
    NotificationCenterExpose,
    NotificationMessage,
    NotificationCategory,
  } from './types'
  import { useNotificationCore } from './composables/useNotificationCore'
  import NotificationBadge from './components/NotificationBadge.vue'
  import NotificationList from './components/NotificationList.vue'
  import NotificationDetail from './components/NotificationDetail.vue'

  defineOptions({ name: 'C_NotificationCenter' })

  const { t } = useComponentLocale()
  const componentTheme = useComponentTheme()
  const props = withDefaults(defineProps<NotificationCenterProps>(), {
    autoStart: true,
    desktopNotification: false,
    maxBadgeCount: 99,
    pollingInterval: 60_000,
    pageSize: 20,
    storageKey: 'notification_center',
  })

  const emit = defineEmits<NotificationCenterEmits>()

  defineSlots<NotificationCenterSlots>()

  // 外部控制器由应用拥有，避免重复请求、重复 WebSocket 和组件卸载销毁 Store。
  const core =
    props.controller ??
    useNotificationCore(props, {
      onNewMessage: message => emit('newMessage', message),
      onWSStatusChange: status => emit('wsStatusChange', status),
    })

  /* ─── 计算属性 ───────────────────────────────── */

  /** 是否有紧急未读消息 */
  const hasUrgentMessage = computed(() =>
    core.messages.value.some(
      m => m.status === 'unread' && m.priority === 'urgent'
    )
  )

  /** WebSocket 状态文本 */
  const wsStatusText = computed(() => {
    const map: Record<string, string> = {
      connected: t('notification.connected'),
      connecting: t('notification.connecting'),
      disconnected: t('notification.disconnected'),
      reconnecting: t('notification.reconnecting'),
    }
    return map[core.wsStatus.value] ?? t('common.unknown')
  })

  /* ─── 监听未读数变化 ─────────────────────────── */

  watch(
    () => core.unreadCount.value,
    count => {
      emit('unreadChange', count)
    }
  )

  /* ─── 事件处理 ───────────────────────────────── */

  const popoverTheme = useElementOverlayTheme(
    () => componentTheme.value,
    () => core.popoverVisible.value
  )
  const center = useTemplateRef('center')
  const panel = useTemplateRef('panel')

  watch(core.popoverVisible, (visible, _previous, onCleanup) => {
    if (!visible || typeof document === 'undefined') return
    const dismissOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (
        center.value?.contains(event.target) ||
        panel.value?.contains(event.target)
      )
        return
      core.popoverVisible.value = false
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      core.popoverVisible.value = false
      center.value?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    onCleanup(() => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    })
  })

  /** 角标点击 */
  function handleBadgeClick() {
    core.popoverVisible.value = !core.popoverVisible.value
  }

  async function handleRetry() {
    try {
      if (core.retry) await core.retry()
      else await core.fetchMessages(true)
    } catch {
      /* error 由控制器呈现 */
    }
  }

  async function handleLoadMore() {
    try {
      await core.loadMore()
    } catch {
      /* 保留原列表，允许再次加载 */
    }
  }

  function handleViewAll() {
    core.popoverVisible.value = false
    emit('viewAll')
  }

  /** 点击消息 */
  function handleItemClick(message: NotificationMessage) {
    core.selectMessage(message)
    emit('itemClick', message)
  }

  /** 标记已读 */
  async function handleRead(id: string) {
    try {
      await core.markAsRead([id])
      emit('read', [id])
    } catch {
      // Core reports the error and restores optimistic state.
    }
  }

  /** 删除消息 */
  async function handleDelete(id: string) {
    try {
      await core.deleteMessages([id])
      emit('delete', [id])
    } catch {
      // Core reports the error and restores optimistic state.
    }
  }

  /** 全部已读 */
  async function handleMarkAllRead() {
    const category =
      core.activeCategory.value === 'all'
        ? undefined
        : core.activeCategory.value
    try {
      await core.markAllAsRead(category)
      emit('allRead', category)
    } catch {
      // Core reports the error and restores optimistic state.
    }
  }

  /** 清空 */
  async function handleClear() {
    const category =
      core.activeCategory.value === 'all'
        ? undefined
        : core.activeCategory.value
    try {
      await core.clearMessages(category)
    } catch {
      // Core reports the error and restores optimistic state.
    }
  }

  /** 操作链接跳转 */
  function handleAction() {
    core.popoverVisible.value = false
  }

  /** Popover 关闭后重置详情 */
  function handlePopoverClose() {
    core.clearSelection()
  }

  /* ─── Expose ──────────────────────────────────── */

  defineExpose<NotificationCenterExpose>({
    refresh: () => core.fetchMessages(true),
    connectWS: () => {
      if (props.wsConfig) core.connectWS(props.wsConfig)
    },
    disconnectWS: core.disconnectWS,
    getUnreadCount: () => core.unreadCount.value,
    getMessages: () => core.messages.value.map(message => ({ ...message })),
    markRead: (ids: string[]) => core.markAsRead(ids),
    markAllAsRead: (category?: NotificationCategory) =>
      core.markAllAsRead(category),
    requestDesktopPermission: core.requestDesktopPermission,
  })
</script>

<style scoped lang="scss">
  .c-notification-center {
    display: inline-flex;
    align-items: center;

    &__panel {
      display: flex;
      flex-direction: column;
      max-height: 560px;
    }

    &__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 16px 10px;
      border-bottom: 1px solid var(--c-border, var(--c-theme-border));
    }

    &__title {
      font-size: 15px;
      font-weight: 600;
      color: var(--c-text-1, var(--c-theme-text-1));
    }

    &__header-extra {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    &__error {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 10px 16px;
      padding: 10px;
      color: var(--c-text-1, var(--c-theme-text-1));
      background: color-mix(
        in srgb,
        var(--c-error, var(--c-theme-error)) 8%,
        transparent
      );
      border-radius: 6px;
      font-size: 12px;
    }

    &__footer {
      display: flex;
      justify-content: center;
      padding: 10px 16px;
      border-top: 1px solid var(--c-border, var(--c-theme-border));
    }

    &__ws-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      transition: background-color var(--c-transition, 0.2s ease);

      &--connected {
        background: var(--c-success, var(--c-theme-success, #52c41a));
        box-shadow: 0 0 4px
          color-mix(
            in srgb,
            var(--c-success, var(--c-theme-success)) 50%,
            transparent
          );
      }

      &--connecting,
      &--reconnecting {
        background: var(--c-warning, var(--c-theme-warning, #faad14));
        animation: status-blink 1s ease-in-out infinite;
      }

      &--disconnected {
        background: var(--c-text-4, var(--c-theme-text-4));
      }
    }
  }

  @keyframes status-blink {
    0%,
    100% {
      opacity: 1;
    }

    50% {
      opacity: 0.3;
    }
  }

  /* ─── 切换过渡 ───────────────────────────────── */

  .slide-fade-enter-active {
    transition: all 0.25s ease-out;
  }

  .slide-fade-leave-active {
    transition: all 0.2s ease-in;
  }

  .slide-fade-enter-from {
    opacity: 0;
    transform: translateY(8px);
  }

  .slide-fade-leave-to {
    opacity: 0;
    transform: translateY(-8px);
  }
</style>

<style lang="scss">
  @use './index.scss';
</style>
