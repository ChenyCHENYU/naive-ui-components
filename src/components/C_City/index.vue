<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-05-30
 * @Description: 城市选择器组件
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <ElPopover
    :visible="visible"
    role="dialog"
    :disabled="locked"
    placement="bottom-start"
    :popper-style="{
      ...themeStyle,
      width: 'min(430px, calc(100vw - 24px))',
      boxSizing: 'border-box',
    }"
    trigger="click"
    :show-arrow="false"
    :persistent="false"
    @update:visible="updateVisible"
  >
    <template #reference>
      <slot
        name="trigger"
        :value="modelValue"
        :visible="visible"
        :disabled="locked"
      >
        <button
          type="button"
          class="city-selector-trigger"
          :style="themeStyle"
          :aria-expanded="visible"
          :disabled="locked"
          :aria-label="t('city.choose')"
        >
          <span class="city-selector-trigger__text">{{
            modelValue || (placeholder ?? t('city.placeholder'))
          }}</span>
        </button>
      </slot>
    </template>

    <div
      ref="contentRef"
      class="city-selector-content"
      :style="themeStyle"
    >
      <div class="city-selector-header">
        <ElRadioGroup
          v-model="radioValue"
          :size="elementSize ?? 'small'"
        >
          <ElRadioButton value="city">{{ t('city.byCity') }}</ElRadioButton>
          <ElRadioButton value="province">{{
            t('city.byProvince')
          }}</ElRadioButton>
        </ElRadioGroup>
        <ElSelectV2
          :model-value="null"
          class="city-selector-search"
          :options="searchOptions"
          :size="elementSize"
          filterable
          clearable
          :teleported="false"
          :placeholder="t('city.search')"
          @update:model-value="handleSearchSelect"
        />
      </div>

      <div
        v-if="showLetters"
        class="city-selector-letters"
      >
        <button
          v-for="letter in letters"
          :key="letter"
          type="button"
          class="city-selector-letter"
          @click="scrollToLetter(letter)"
        >
          {{ letter }}
        </button>
      </div>

      <ElScrollbar class="city-selector-body">
        <div
          v-if="radioValue === 'city' && !cityData"
          role="status"
          class="city-selector-status"
        >
          {{ cityLoadError ? t('city.failed') : t('city.loading') }}
        </div>
        <div
          v-else-if="radioValue === 'city'"
          class="city-list"
        >
          <div
            v-for="(cities, letter) in cityDataByLetter"
            :key="letter"
            :data-letter="letter"
            class="city-group"
          >
            <div class="city-group__letter">{{ letter }}:</div>
            <div class="city-group__cities">
              <button
                v-for="(city, index) in cities"
                :key="`${letter}-${index}`"
                type="button"
                class="city-item"
                :class="{ 'is-active': modelValue === city.name }"
                @click="handleCitySelect(city.name)"
              >
                {{ city.name }}
              </button>
            </div>
          </div>
        </div>

        <div
          v-else
          class="province-list"
        >
          <div
            v-for="province in allProvinces"
            :key="province.id"
            :data-letter="province.id"
            class="province-group"
          >
            <div class="province-group__name">{{ province.name }}:</div>
            <div class="province-group__cities">
              <button
                v-for="(city, index) in province.data"
                :key="`${province.id}-${index}`"
                type="button"
                class="city-item"
                :class="{ 'is-active': modelValue === city }"
                @click="handleCitySelect(city)"
              >
                {{ city }}
              </button>
            </div>
          </div>
        </div>
      </ElScrollbar>
    </div>
  </ElPopover>
</template>

<script setup lang="ts">
  import { ref, computed, watch } from 'vue'
  import {
    ElPopover,
    ElRadioGroup,
    ElRadioButton,
    ElSelectV2,
    ElScrollbar,
  } from 'element-plus'
  import provinceData from './province.json'
  import { useCityLocale } from './locale'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import {
    resolveComponentDensity,
    type ComponentDensity,
  } from '../../core/density'

  defineOptions({ name: 'C_City' })
  const { t } = useCityLocale()

  interface CityItem {
    id: number
    spell: string
    name: string
  }

  // 仅首次打开时加载；未使用的选择器不下载城市数据。
  const cityData = ref<{ cities: Record<string, CityItem[]> } | null>(null)
  const cityLoadError = ref(false)
  let cityLoadPromise: Promise<void> | null = null

  interface ProvinceItem {
    id?: string
    name: string
    data: string[]
  }

  interface Props {
    modelValue?: string
    placeholder?: string
    showLetters?: boolean
    disabled?: boolean
    readonly?: boolean
    size?: 'small' | 'medium' | 'large'
    density?: ComponentDensity
  }

  interface Emits {
    (e: 'update:modelValue', value: string): void
    (e: 'change', value: string): void
  }

  const props = withDefaults(defineProps<Props>(), {
    showLetters: true,
  })

  const emit = defineEmits<Emits>()
  const componentTheme = useElementComponentTheme()
  const density = useComponentDensity(() => props.density)
  const resolvedSize = computed(
    () =>
      props.size ??
      (density.value ? resolveComponentDensity(density.value).size : undefined)
  )
  const elementSize = computed(() =>
    resolvedSize.value === 'medium' ? 'default' : resolvedSize.value
  )
  const themeStyle = computed(() => ({
    ...componentTheme.value,
    '--c-city-height': `var(--c-control-height-${resolvedSize.value ?? 'medium'}, var(--c-theme-control-height-${resolvedSize.value ?? 'medium'}, 34px))`,
  }))

  const visible = ref(false)
  const locked = computed(() => props.disabled || props.readonly)
  const contentRef = ref<HTMLElement | null>(null)
  const radioValue = ref<'city' | 'province'>('city')

  function updateVisible(open: boolean) {
    visible.value = open && !locked.value
  }

  watch(locked, value => {
    if (value) updateVisible(false)
  })

  watch(visible, open => {
    if (!open || cityData.value || cityLoadPromise) return
    cityLoadError.value = false
    cityLoadPromise = import('./city.json')
      .then(mod => {
        cityData.value = mod.default ?? mod
      })
      .catch(() => {
        cityLoadError.value = true
      })
      .finally(() => {
        cityLoadPromise = null
      })
  })

  const allProvinces = computed(() => {
    const provinces: ProvinceItem[] = []
    Object.values(provinceData).forEach(group => {
      provinces.push(...(group as ProvinceItem[]))
    })
    return provinces
  })

  const cityDataByLetter = computed(() => {
    return cityData.value?.cities ?? {}
  })

  const letters = computed(() => {
    if (radioValue.value === 'city') {
      return Object.keys(cityDataByLetter.value).sort()
    } else {
      const provinceLetters = new Set<string>()
      Object.keys(provinceData).forEach(key => {
        if (key !== '直辖市' && key !== '港澳') {
          provinceLetters.add(key)
        }
      })
      const result = Array.from(provinceLetters).sort()
      result.push('直辖市', '港澳')
      return result
    }
  })

  // 搜索键用于区分同名地区，公开模型和列表点击仍返回原有名称。
  const searchOptions = computed(() =>
    radioValue.value === 'city'
      ? Object.values(cityDataByLetter.value).flatMap(cities =>
          cities.map(city => ({
            label: city.name,
            value: city.id,
            name: city.name,
          }))
        )
      : allProvinces.value.flatMap(province =>
          province.data.map((city, index) => ({
            label: `${city} (${province.name})`,
            value: `${province.name}:${index}`,
            name: city,
          }))
        )
  )

  const handleCitySelect = (cityName: string): void => {
    if (locked.value) return
    emit('update:modelValue', cityName)
    emit('change', cityName)
    updateVisible(false)
  }

  const handleSearchSelect = (value: unknown): void => {
    const option = searchOptions.value.find(
      candidate => candidate.value === value
    )
    if (option) handleCitySelect(option.name)
  }

  const scrollToLetter = (letter: string): void => {
    const element = Array.from(
      contentRef.value?.querySelectorAll<HTMLElement>('[data-letter]') ?? []
    ).find(item => item.dataset.letter === letter)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
