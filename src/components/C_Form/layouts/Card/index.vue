<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 表单组件 - 卡片组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->

<template>
  <div class="c-form-card">
    <!-- 布局配置面板 -->
    <LayoutCard
      v-if="hasGroups && showLayoutConfig"
      class="layout-config-panel"
      :bordered="false"
    >
      <template #header>
        <div class="flex items-center gap-2">
          <C_Icon
            :name="'mdi:cog'"
            :size="18"
          />
          <span>布局配置</span>
        </div>
      </template>

      <div class="config-controls">
        <div class="config-item">
          <span>卡片间距</span>
          <div class="flex items-center gap-2">
            <ElSlider
              v-model="cardGap"
              :min="12"
              :max="32"
              :step="4"
              class="w-24"
            />
            <span class="text-xs min-w-12">{{ cardGap }}px</span>
          </div>
        </div>

        <div class="config-item">
          <span>显示图标</span>
          <ElSwitch
            v-model="showIcons"
            :size="nativeSize(controlSize) ?? 'small'"
          />
        </div>

        <div class="config-item">
          <span>可折叠</span>
          <ElSwitch
            v-model="collapsible"
            :size="nativeSize(controlSize) ?? 'small'"
          />
        </div>

        <div class="config-item">
          <span>布局方向</span>
          <ElRadioGroup
            v-model="currentDirection"
            :size="nativeSize(controlSize) ?? 'small'"
          >
            <ElRadio value="vertical">垂直</ElRadio>
            <ElRadio value="horizontal">水平</ElRadio>
          </ElRadioGroup>
        </div>
      </div>
    </LayoutCard>

    <!-- 表单内容区域 -->
    <div
      class="form-content"
      :class="layoutClass"
      :style="{ gap: `${cardGap}px` }"
    >
      <!-- 无分组时的单卡片模式 -->
      <LayoutCard
        v-if="!hasGroups"
        class="single-card"
        :bordered="layoutConfig.card?.bordered"
        hoverable
      >
        <template #header>
          <div class="flex items-center gap-3">
            <C_Icon
              v-if="showIcons"
              :name="'mdi:form-select'"
              :size="18"
              class="single-card-icon"
            />
            <span>表单信息</span>
          </div>
        </template>

        <template
          v-for="(item, index) in formItems"
          :key="fieldNodeKey(item, `card-item-${index}`)"
        >
          <component :is="item" />
        </template>
      </LayoutCard>

      <!-- 有分组时的多卡片模式 -->
      <template v-else>
        <LayoutCard
          v-for="group in groupsWithItems"
          :key="group.config.key"
          class="group-card"
          :bordered="layoutConfig.card?.bordered"
          :class="[
            `${group.config.key}-card`,
            { collapsed: collapsible && collapsedGroups[group.config.key] },
          ]"
          hoverable
        >
          <template #header>
            <div class="card-header">
              <div class="header-info">
                <C_Icon
                  v-if="showIcons && group.config.icon"
                  :name="group.config.icon"
                  :size="20"
                  class="card-icon"
                />
                <C_Icon
                  v-else-if="showIcons"
                  :name="getDefaultIcon(group.config.key)"
                  :size="20"
                  class="card-icon"
                />

                <div class="header-text">
                  <h3>{{ group.config.title }}</h3>
                  <p v-if="group.config.description">
                    {{ group.config.description }}
                  </p>
                </div>
              </div>

              <div class="header-actions">
                <!-- 统计信息 -->
                <div class="field-stats">
                  <ElBadge
                    :value="group.items.length"
                    type="info"
                    show-zero
                  />
                  <ElBadge
                    :value="`${getFilledCount(group)}/${group.items.length}`"
                    :type="
                      getFilledCount(group) === group.items.length
                        ? 'success'
                        : 'warning'
                    "
                  />
                </div>

                <!-- 折叠按钮 -->
                <ElButton
                  v-if="collapsible"
                  text
                  circle
                  :size="nativeSize(controlSize) ?? 'small'"
                  @click="toggleGroup(group.config.key)"
                >
                  <template #icon>
                    <C_Icon
                      :name="
                        collapsedGroups[group.config.key]
                          ? 'mdi:chevron-down'
                          : 'mdi:chevron-up'
                      "
                      :size="18"
                    />
                  </template>
                </ElButton>
              </div>
            </div>
          </template>

          <div
            v-show="!collapsedGroups[group.config.key]"
            class="card-content"
          >
            <!-- 进度指示器 -->
            <div
              v-if="showProgress"
              class="progress-section"
            >
              <ElProgress
                :percentage="getGroupProgress(group)"
                :color="
                  getGroupProgress(group) === 100
                    ? 'var(--el-color-success)'
                    : 'var(--el-color-primary)'
                "
                :show-text="false"
                class="mb-4"
              />
            </div>

            <!-- 表单项 -->
            <template
              v-for="(item, index) in group.items"
              :key="fieldNodeKey(item, `card-item-${index}`)"
            >
              <component :is="item" />
            </template>
          </div>
        </LayoutCard>
      </template>
    </div>

    <!-- 统一操作面板 -->
    <LayoutCard
      v-if="hasGroups && showActionPanel"
      class="action-panel"
      :bordered="false"
    >
      <div class="action-content">
        <div class="status-summary">
          <div class="status-item">
            <span class="label">完成进度:</span>
            <div class="progress-display">
              <ElProgress
                :percentage="totalProgress"
                :show-text="false"
                :color="
                  totalProgress === 100
                    ? 'var(--el-color-success)'
                    : 'var(--el-color-primary)'
                "
                class="flex-1"
              />
              <span class="text-sm min-w-12">{{ totalProgress }}%</span>
            </div>
          </div>
        </div>

        <div class="action-buttons">
          <ElButton
            v-if="collapsible"
            :size="nativeSize(controlSize)"
            @click="toggleAllGroups"
          >
            <template #icon>
              <C_Icon
                :name="
                  allCollapsed
                    ? 'mdi:unfold-more-horizontal'
                    : 'mdi:unfold-less-horizontal'
                "
                :size="18"
              />
            </template>
            {{ allCollapsed ? '展开全部' : '折叠全部' }}
          </ElButton>
        </div>
      </div>
    </LayoutCard>
  </div>
</template>

<script setup lang="ts">
  import {
    ElBadge,
    ElButton,
    ElProgress,
    ElRadio,
    ElRadioGroup,
    ElSlider,
    ElSwitch,
  } from 'element-plus'
  import LayoutCard from '../LayoutCard.vue'
  import { nativeSize } from '../../../../adapters/element-plus/fieldProps'
  import { ref, computed, onMounted, watch, type VNode } from 'vue'
  import type { CardLayoutConfig, FormOption, GroupConfig } from '../../types'
  import { getDataPath } from '../../../../utils/data'
  import C_Icon from '../../../C_Icon/index.vue'
  import { fieldNodeKey } from '../fieldNode'

  /**
   * 分组配置接口
   */
  /**
   * 分组数据接口
   */
  interface GroupWithItems {
    config: GroupConfig
    items: VNode[]
  }

  /**
   * 组件属性接口
   */
  interface Props {
    controlSize?: 'small' | 'medium' | 'large'
    formItems: VNode[]
    layoutConfig?: {
      card?: CardLayoutConfig
    }
    options?: FormOption[]
    formData?: Record<string, unknown>
  }

  const props = withDefaults(defineProps<Props>(), {
    layoutConfig: () => ({}),
    options: () => [],
    formData: () => ({}),
  })

  /* ================= 响应式状态 ================= */
  const cardGap = ref(20)
  const showIcons = ref(true)
  const collapsible = ref(true)
  const showProgress = ref(true)
  const currentDirection = ref<'vertical' | 'horizontal'>('vertical')
  const collapsedGroups = ref<Record<string, boolean>>({})
  // 密度切换只更新外部间距，不重置用户的分组折叠状态。
  watch(
    () => props.layoutConfig?.card?.spacing,
    spacing => {
      cardGap.value = spacing ?? 20
    },
    { immediate: true }
  )

  /* ================= 计算属性 ================= */
  const groups = computed((): GroupConfig[] => {
    return props.layoutConfig?.card?.groups || []
  })

  const hasGroups = computed((): boolean => {
    return groups.value.length > 0
  })

  const showLayoutConfig = computed((): boolean => {
    return props.layoutConfig?.card?.showLayoutConfig ?? true
  })

  const showActionPanel = computed((): boolean => {
    return props.layoutConfig?.card?.showActionPanel ?? true
  })

  const layoutClass = computed((): string => {
    if (!hasGroups.value) return 'layout-single'
    return `layout-${currentDirection.value}`
  })

  const groupsWithItems = computed((): GroupWithItems[] => {
    if (!hasGroups.value) return []

    const groupMap = new Map<string, VNode[]>()

    /* 初始化分组映射 */
    groups.value.forEach(group => {
      groupMap.set(group.key, [])
    })

    /* 将表单项分配到对应分组 */
    props.formItems.forEach((item, index) => {
      const option = props.options?.[index]
      const groupKey =
        option?.layout?.group || groups.value[0]?.key || 'default'

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, [])
      }
      groupMap.get(groupKey)!.push(item)
    })

    /* 只返回有表单项的分组 */
    return groups.value
      .map(groupConfig => ({
        config: groupConfig,
        items: groupMap.get(groupConfig.key) || [],
      }))
      .filter(group => group.items.length > 0)
  })

  const allCollapsed = computed(() => {
    const groupKeys = Object.keys(collapsedGroups.value)
    return (
      groupKeys.length > 0 && groupKeys.every(key => collapsedGroups.value[key])
    )
  })

  const totalProgress = computed(() => {
    if (!props.options || props.options.length === 0) return 0

    const filledCount = props.options.filter(option => {
      const value = getDataPath(props.formData, option.prop)
      return isFieldFilled(value)
    }).length

    return Math.round((filledCount / props.options.length) * 100)
  })

  /* ================= 工具函数 ================= */
  const isFieldFilled = (value: unknown): boolean => {
    if (value === null || value === undefined) return false
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'string') return value.trim() !== ''
    return true
  }

  const getFilledCount = (group: GroupWithItems): number => {
    if (!props.options) return 0

    const groupFields = props.options.filter(
      option => option.layout?.group === group.config.key
    )

    return groupFields.filter(option => {
      const value = getDataPath(props.formData, option.prop)
      return isFieldFilled(value)
    }).length
  }

  const getGroupProgress = (group: GroupWithItems): number => {
    if (group.items.length === 0) return 0
    const filledCount = getFilledCount(group)
    return Math.round((filledCount / group.items.length) * 100)
  }

  const getDefaultIcon = (groupKey: string): string => {
    const iconMap: Record<string, string> = {
      basic: 'mdi:account',
      contact: 'mdi:phone',
      preferences: 'mdi:cog',
      settings: 'mdi:cog',
      info: 'mdi:information',
      default: 'mdi:form-select',
    }
    return iconMap[groupKey] || iconMap.default
  }

  /* ================= 操作方法 ================= */
  const toggleGroup = (groupKey: string): void => {
    collapsedGroups.value[groupKey] = !collapsedGroups.value[groupKey]
  }

  const toggleAllGroups = (): void => {
    const shouldCollapse = !allCollapsed.value
    groups.value.forEach(group => {
      collapsedGroups.value[group.key] = shouldCollapse
    })
  }

  /* ================= 生命周期 ================= */
  onMounted(() => {
    /* 初始化配置 */
    const config = props.layoutConfig?.card
    if (config?.spacing !== undefined) cardGap.value = config.spacing
    if (config?.direction) {
      currentDirection.value = config.direction
    }

    if (config?.showProgress !== undefined) {
      showProgress.value = config.showProgress
    }

    /* 初始化折叠状态 */
    groups.value.forEach(group => {
      collapsedGroups.value[group.key] =
        group.collapsed ?? group.defaultExpanded === false
    })
  })

  /** 错误定位只展开目标组，不改业务字段、验证状态或其余折叠偏好。 */
  const revealField = (field: string, isCurrent = () => true): boolean => {
    if (!isCurrent()) return false
    if (!hasGroups.value) return true
    const option = props.options.find(item => item.prop === field)
    const key = option?.layout?.group || groups.value[0]?.key
    if (!key || !groupsWithItems.value.some(group => group.config.key === key))
      return false
    collapsedGroups.value[key] = false
    return true
  }

  defineExpose({ revealField })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
