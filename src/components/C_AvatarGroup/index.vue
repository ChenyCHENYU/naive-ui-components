<!--
 * @Description: 头像组组件
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
-->
<template>
  <div
    class="c-avatar-group"
    :style="themeStyle"
    :class="{ 'is-rtl': props.direction === 'rtl' }"
  >
    <NTooltip
      v-for="(item, idx) in visibleItems"
      :key="item.id"
      :disabled="!props.showTooltip"
      placement="top"
    >
      <template #trigger>
        <component
          :is="props.clickable ? 'button' : 'div'"
          :type="props.clickable ? 'button' : undefined"
          :aria-label="props.clickable ? item.name : undefined"
          class="c-avatar-group__item"
          :class="[`is-${props.shape}`, { 'is-clickable': props.clickable }]"
          :style="itemStyle(idx)"
          @click="props.clickable && emit('itemClick', item)"
        >
          <img
            v-if="item.src"
            :src="item.src"
            :alt="item.name"
            class="c-avatar-group__img"
          />
          <div
            v-else
            class="c-avatar-group__initials"
            :style="{
              background: nameToColor(item.name),
              fontSize: initialsFontSize,
            }"
          >
            {{ getInitials(item.name) }}
          </div>

          <span
            v-if="props.showStatus && item.status"
            class="c-avatar-group__status"
            :style="statusStyle(item.status)"
          />
        </component>
      </template>
      {{ item.tooltip ?? item.name }}
    </NTooltip>

    <!-- 溢出 +N -->
    <NTooltip
      v-if="overflowCount > 0"
      placement="top"
    >
      <template #trigger>
        <component
          :is="props.overflowClickable ? 'button' : 'div'"
          :type="props.overflowClickable ? 'button' : undefined"
          :aria-label="
            props.overflowClickable
              ? t('avatarGroup.more', { count: overflowCount })
              : undefined
          "
          class="c-avatar-group__overflow"
          :class="[
            `is-${props.shape}`,
            { 'is-clickable': props.overflowClickable },
          ]"
          :style="overflowStyle"
          @click="props.overflowClickable && emit('overflowClick', hiddenItems)"
        >
          +{{ overflowCount }}
        </component>
      </template>
      <div style="max-width: 200px">
        <div
          v-for="h in hiddenItems"
          :key="h.id"
          style="line-height: 1.6"
        >
          {{ h.name }}
        </div>
      </div>
    </NTooltip>
  </div>
</template>

<script setup lang="ts">
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { computed } from 'vue'
  import { useAvatarGroupLocale } from './locale'
  import {
    DEFAULT_AVATAR_GROUP_PROPS,
    getInitials,
    nameToColor,
    type AvatarGroupProps,
    type AvatarItem,
  } from './types'

  defineOptions({ name: 'C_AvatarGroup' })
  const themeStyle = useComponentTheme()
  const { t } = useAvatarGroupLocale()

  const props = withDefaults(
    defineProps<AvatarGroupProps>(),
    DEFAULT_AVATAR_GROUP_PROPS
  )

  const emit = defineEmits<{
    itemClick: [item: AvatarItem]
    overflowClick: [hiddenItems: AvatarItem[]]
  }>()

  const max = computed(() => Math.max(0, Math.floor(props.max)))
  const visibleItems = computed(() =>
    props.items.length > max.value
      ? props.items.slice(0, max.value)
      : props.items
  )
  const hiddenItems = computed(() =>
    props.items.length > max.value ? props.items.slice(max.value) : []
  )

  const overflowCount = computed(() => hiddenItems.value.length)

  const initialsFontSize = computed(() => `${Math.round(props.size * 0.38)}px`)

  /** 计算头像项定位样式 */
  function itemStyle(idx: number) {
    const { size, overlap } = props
    return {
      width: `${size}px`,
      height: `${size}px`,
      marginLeft: idx === 0 ? '0' : `${overlap}px`,
    }
  }

  const overflowStyle = computed(() => {
    const { size, overlap } = props
    return {
      width: `${size}px`,
      height: `${size}px`,
      marginLeft: `${overlap}px`,
      fontSize: `${Math.round(size * 0.32)}px`,
    }
  })

  const statusColors: Record<string, string> = {
    online: 'var(--c-success, var(--c-theme-success))',
    offline: 'var(--c-text-3, var(--c-theme-text-3))',
    busy: 'var(--c-error, var(--c-theme-error))',
    away: 'var(--c-warning, var(--c-theme-warning))',
  }

  /** 状态点表达语义；头像姓名色仍保持稳定，不随主题改变。 */
  function statusStyle(status: string) {
    const dotSize = Math.max(8, Math.round(props.size * 0.24))
    return {
      width: `${dotSize}px`,
      height: `${dotSize}px`,
      backgroundColor: statusColors[status] ?? statusColors.offline,
    }
  }
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
