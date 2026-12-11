<!--
 * @Description: 时间线组件 — 支持垂直/水平布局、自定义节点、可折叠详情
-->
<template>
  <div
    :class="rootClasses"
    :style="themeStyle"
    role="list"
  >
    <div
      v-for="(item, idx) in displayItems"
      :key="item.id"
      class="c-timeline__item"
      role="listitem"
    >
      <!-- 轨道区：圆点 + 连接线 -->
      <div class="c-timeline__track">
        <span
          :class="['c-timeline__dot', item.icon ? 'is-icon' : 'is-dot']"
          :style="dotStyle(item)"
        >
          <slot
            name="dot"
            :item="item"
            :index="idx"
          >
            <C_Icon
              v-if="item.icon"
              :name="item.icon"
            />
          </slot>
        </span>
        <!-- 连接线：最后一项不渲染 -->
        <span
          v-if="idx < displayItems.length - 1"
          class="c-timeline__line"
        />
      </div>

      <!-- 内容区 -->
      <div class="c-timeline__body">
        <button
          type="button"
          class="c-timeline__header"
          @click="emit('item-click', item, idx)"
        >
          <slot
            name="title"
            :item="item"
            :index="idx"
          >
            <span class="c-timeline__title">{{ item.title }}</span>
          </slot>
          <span
            v-if="props.showTime && item.time"
            class="c-timeline__time"
            >{{ item.time }}</span
          >
        </button>

        <div
          v-if="item.tags?.length"
          class="c-timeline__tags"
        >
          <span
            v-for="tag in item.tags"
            :key="tag.text"
            class="c-timeline__tag"
            :style="tagStyle(tag.type)"
            >{{ tag.text }}</span
          >
        </div>

        <div
          v-if="item.content && (!item.collapsible || expandedMap.get(item.id))"
          :class="[
            'c-timeline__detail',
            item.collapsible
              ? expandedMap.get(item.id)
                ? 'is-expanded'
                : 'is-collapsed'
              : 'is-expanded',
          ]"
        >
          <div
            class="c-timeline__content"
            v-html="sanitizedContent(item)"
          />
        </div>

        <button
          v-if="item.collapsible"
          type="button"
          :class="[
            'c-timeline__collapse-trigger',
            { 'is-expanded': expandedMap.get(item.id) },
          ]"
          :aria-expanded="Boolean(expandedMap.get(item.id))"
          @click="toggleExpand(item)"
        >
          {{
            expandedMap.get(item.id) ? t('common.collapse') : t('common.expand')
          }}
          <C_Icon
            name="mdi:chevron-down"
            class="collapse-arrow"
          />
        </button>
      </div>
    </div>

    <!-- Pending 加载指示 -->
    <div
      v-if="props.pending"
      class="c-timeline__pending"
    >
      <span class="pending-dot" />
      <span>{{ props.pendingText ?? t('timeline.loading') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { computed, reactive, watch } from 'vue'
  import C_Icon from '../C_Icon/index.vue'
  import { sanitizeRichHtml } from '../../utils/html'
  import {
    DEFAULT_TIMELINE_PROPS,
    type TimelineProps,
    type TimelineItem,
  } from './types'

  defineOptions({ name: 'C_Timeline' })
  const themeStyle = useElementComponentTheme()

  const { t } = useComponentLocale()
  const props = withDefaults(defineProps<TimelineProps>(), {
    items: () => [],
    mode: DEFAULT_TIMELINE_PROPS.mode,
    labelPlacement: DEFAULT_TIMELINE_PROPS.labelPlacement,
    pending: DEFAULT_TIMELINE_PROPS.pending,
    reverse: DEFAULT_TIMELINE_PROPS.reverse,
    size: DEFAULT_TIMELINE_PROPS.size,
    lineType: DEFAULT_TIMELINE_PROPS.lineType,
    showTime: DEFAULT_TIMELINE_PROPS.showTime,
  })

  const emit = defineEmits<{
    (e: 'item-click', item: TimelineItem, index: number): void
    (e: 'expand', item: TimelineItem, expanded: boolean): void
  }>()

  // 净化按节点内容惰性执行；无关渲染复用结果，移除节点后缓存可随身份回收。
  const contentCache = new WeakMap<
    TimelineItem,
    { source: string; html: string }
  >()
  const sanitizedContent = (item: TimelineItem) => {
    const source = item.content ?? ''
    const cached = contentCache.get(item)
    if (cached?.source === source) return cached.html
    const html = sanitizeRichHtml(source)
    contentCache.set(item, { source, html })
    return html
  }

  // ===== 展开状态 =====
  const expandedMap = reactive(new Map<string | number, boolean>())

  // 展开状态只依赖条目身份和默认配置，正文更新无需深度遍历整条记录。
  watch(
    () =>
      props.items.map(({ id, collapsible, defaultExpanded }) => ({
        id,
        collapsible,
        defaultExpanded,
      })),
    items => {
      const present = new Set(items.map(item => item.id))
      for (const id of expandedMap.keys()) {
        if (!present.has(id)) expandedMap.delete(id)
      }
      items.forEach(item => {
        if (item.collapsible && !expandedMap.has(item.id)) {
          expandedMap.set(item.id, item.defaultExpanded ?? false)
        }
      })
    },
    { immediate: true }
  )

  const toggleExpand = (item: TimelineItem) => {
    const next = !expandedMap.get(item.id)
    expandedMap.set(item.id, next)
    emit('expand', item, next)
  }

  // ===== 排列顺序 =====
  const displayItems = computed(() =>
    props.reverse ? [...props.items].reverse() : props.items
  )

  // ===== 根类 =====
  const rootClasses = computed(() => [
    'c-timeline',
    `is-${props.mode}`,
    `is-${props.size}`,
    `is-line-${props.lineType}`,
    `is-label-${props.labelPlacement}`,
  ])

  // 语义状态跟随当前主题；调用方明确传入的节点颜色始终优先。
  const statusColors = {
    default: '',
    success: 'var(--c-success, var(--c-theme-success))',
    warning: 'var(--c-warning, var(--c-theme-warning))',
    error: 'var(--c-error, var(--c-theme-error))',
    info: 'var(--c-info, var(--c-theme-info))',
  }

  const tagColors = new Map([
    ['default', 'var(--tl-text-secondary)'],
    ['success', statusColors.success],
    ['warning', statusColors.warning],
    ['error', statusColors.error],
    ['info', statusColors.info],
  ])
  // 未指定或历史自定义 type 继续使用默认主色，不把业务字符串当成 CSS。
  const tagStyle = (type?: string) => ({
    '--tl-tag-color': type ? tagColors.get(type) : undefined,
  })

  // ===== 节点颜色 =====
  const dotStyle = (item: TimelineItem) => {
    const color =
      item.color || statusColors[item.status || 'default'] || undefined
    if (item.icon) {
      return { color, borderColor: color || undefined }
    }
    return {
      background: color || undefined,
      boxShadow: color ? `0 0 0 2px ${color}` : undefined,
    }
  }

  // ===== 暴露 =====
  defineExpose({
    /** 展开全部可折叠项。批量更新不会发出单条 expand 事件。 */
    expandAll: () => {
      props.items.forEach(item => {
        if (item.collapsible) expandedMap.set(item.id, true)
      })
    },
    /** 折叠全部可折叠项。批量更新不会发出单条 expand 事件。 */
    collapseAll: () => {
      props.items.forEach(item => {
        if (item.collapsible) expandedMap.set(item.id, false)
      })
    },
  })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
