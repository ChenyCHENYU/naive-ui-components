<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-19
 * @Description: 全局代码高亮组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-code-wrapper"
    :style="themeStyle"
  >
    <!-- 代码标题栏 -->
    <div
      v-if="showHeader"
      class="c-code-header"
    >
      <div class="c-code-title">
        <C_Icon
          v-if="languageIcon"
          :name="languageIcon"
          :size="16"
          class="mr-2"
        />
        <span>{{ title || languageTitle }}</span>
      </div>
      <div class="c-code-actions">
        <ElTooltip trigger="hover">
          <template #default>
            <ElButton
              size="small"
              text
              aria-label="复制代码"
              @click="copyCode"
              :loading="copying"
            >
              <template #icon>
                <C_Icon
                  :name="copying ? 'mdi:loading' : 'mdi:content-copy'"
                  :loading="copying"
                />
              </template>
            </ElButton> </template
          ><template #content> 复制代码 </template></ElTooltip
        >

        <ElTooltip
          v-if="showFullscreen"
          trigger="hover"
        >
          <template #default>
            <ElButton
              size="small"
              text
              :aria-label="isFullscreen ? '退出全屏' : '全屏查看'"
              @click="toggleFullscreen"
            >
              <template #icon>
                <C_Icon
                  :name="
                    isFullscreen ? 'mdi:fullscreen-exit' : 'mdi:fullscreen'
                  "
                />
              </template>
            </ElButton> </template
          ><template #content>
            {{ isFullscreen ? '退出全屏' : '全屏查看' }}</template
          >
        </ElTooltip>
      </div>
    </div>

    <!-- 代码内容区域 -->
    <div class="c-code-content">
      <div class="code-wrapper">
        <CodeContent
          :code="code"
          :language="language"
          :hljs="hljs"
          :show-line-numbers="showLineNumbers"
          :word-wrap="wordWrap"
          :trim="trim"
          :style="codeStyle"
          @click="emit('click', $event)"
        />

        <!-- 悬浮复制按钮 -->
        <div
          v-if="!showHeader"
          class="floating-copy-btn"
        >
          <ElTooltip trigger="hover">
            <template #default>
              <ElButton
                size="small"
                text
                aria-label="复制代码"
                @click="copyCode"
                :loading="copying"
                class="copy-floating"
              >
                <template #icon>
                  <C_Icon
                    :name="copying ? 'mdi:loading' : 'mdi:content-copy'"
                    :loading="copying"
                  />
                </template>
              </ElButton> </template
            ><template #content> 复制代码 </template></ElTooltip
          >
        </div>
      </div>

      <!-- 语言加载状态 -->
      <div
        v-if="languageLoading"
        class="c-code-loading"
      >
        <LoadingGlyph :size="18" />
        <span class="ml-2">正在加载 {{ language }} 语言包...</span>
      </div>
    </div>

    <!-- 全屏模态框 -->
    <ControlledDialog
      :show="isFullscreen"
      @update:show="setFullscreen"
      :mask-closable="false"
      style="width: 100vw; height: 100vh; margin: 0; padding: 0"
      fullscreen
      :closable="false"
    >
      <div
        class="fullscreen-content"
        :style="fullscreenTheme"
      >
        <div class="fullscreen-header">
          <div class="fullscreen-title">
            <C_Icon
              v-if="languageIcon"
              :name="languageIcon"
              :size="16"
              class="mr-2"
            />
            <span>{{ title || languageTitle }}</span>
          </div>
          <ElButton
            size="small"
            text
            aria-label="退出全屏"
            @click="toggleFullscreen"
          >
            <template #icon>
              <C_Icon name="mdi:close" />
            </template>
          </ElButton>
        </div>
        <div class="fullscreen-body">
          <CodeContent
            :code="code"
            :language="language"
            :hljs="hljs"
            :show-line-numbers="showLineNumbers"
            :word-wrap="wordWrap"
            :trim="trim"
          />
        </div>
      </div>
    </ControlledDialog>
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElTooltip } from 'element-plus'
  import ControlledDialog from '../../adapters/element-plus/ControlledDialog.vue'
  import LoadingGlyph from '../C_Loading/index.vue'

  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import {
    ref,
    shallowRef,
    computed,
    watch,
    inject,
    onBeforeUnmount,
  } from 'vue'
  import type { HLJSApi } from 'highlight.js'
  import CodeContent from './CodeContent.vue'
  import C_Icon from '../C_Icon/index.vue'

  // 注入能力保持可选；仅引入类型，不额外加载高亮运行时。
  interface HighlightManager {
    getHljs?: () => HLJSApi
    loadLanguage?: (language: string) => Promise<unknown>
    getLoadedLanguages?: () => string[]
  }

  // 组件名称定义
  defineOptions({
    name: 'CCode',
  })

  import type { CodeProps } from './types'
  import { languagePresentation } from './languagePresentation'

  const themeStyle = useComponentTheme()

  const props = withDefaults(defineProps<CodeProps>(), {
    code: '',
    language: 'text',
    showHeader: true,
    showLineNumbers: true,
    wordWrap: false,
    trim: true,
    showFullscreen: false,
    autoLoadLanguage: true,
  })

  const emit = defineEmits<{
    copy: [code: string]
    click: [event: MouseEvent]
    fullscreen: [isFullscreen: boolean]
  }>()

  // 尝试获取 highlight 实例（如果用户安装了插件）
  const highlightManager = inject<HighlightManager | null>(
    'highlightManager',
    null
  )

  const copying = ref(false)
  const isFullscreen = ref(false)
  const languageLoading = ref(false)

  let disposed = false
  // 语言注册完成后刷新高亮引擎引用，无需重建编辑视图。
  const hljs = shallowRef<Pick<HLJSApi, 'highlight' | 'getLanguage'>>()
  function refreshHighlighter() {
    try {
      const engine = highlightManager?.getHljs?.()
      hljs.value = engine
        ? {
            highlight: engine.highlight.bind(engine),
            getLanguage: engine.getLanguage.bind(engine),
          }
        : undefined
    } catch (error) {
      console.warn('Highlight.js not available:', error)
      hljs.value = undefined
    }
  }
  refreshHighlighter()

  const activeLanguage = computed(
    () => languagePresentation[props.language.toLowerCase()]
  )
  const languageIcon = computed(
    () => activeLanguage.value?.icon ?? 'mdi:code-braces'
  )
  const languageTitle = computed(
    () => activeLanguage.value?.title ?? props.language.toUpperCase()
  )

  // 代码样式
  const codeStyle = computed(() => {
    if (!props.maxHeight) return {}
    return {
      maxHeight:
        typeof props.maxHeight === 'number'
          ? `${props.maxHeight}px`
          : props.maxHeight,
    }
  })

  function resolveLanguageLoader(language: string, enabled: boolean) {
    if (!enabled || language.toLowerCase() === 'text') return
    const manager = highlightManager
    if (!manager?.loadLanguage) return
    return {
      load: manager.loadLanguage.bind(manager),
      loaded: manager.getLoadedLanguages?.bind(manager),
    }
  }

  // 失效只取消组件状态提交；共享语言模块仍由 HighlightManager 去重与缓存。
  watch(
    [() => props.language, () => props.autoLoadLanguage],
    async ([newLanguage, enabled], _previous, onCleanup) => {
      let active = true
      const isCurrent = () => active && !disposed
      onCleanup(() => {
        active = false
      })
      languageLoading.value = false
      const loader = resolveLanguageLoader(newLanguage, enabled)
      if (!loader) return

      try {
        const loadedLanguages = loader.loaded?.() ?? []
        if (loadedLanguages.includes(newLanguage.toLowerCase())) {
          refreshHighlighter()
          return
        }
        languageLoading.value = true
        await loader.load(newLanguage)
        if (isCurrent()) refreshHighlighter()
      } catch (error) {
        if (isCurrent())
          console.warn(`Failed to load language: ${newLanguage}`, error)
      } finally {
        if (isCurrent()) languageLoading.value = false
      }
    },
    { immediate: true }
  )

  /** 复制发起时的内容；文本随后变化不会改变已写入剪贴板的事件快照。 */
  async function copyCode() {
    if (copying.value || disposed) return
    const { code } = props
    copying.value = true
    try {
      await navigator.clipboard.writeText(code)
      if (!disposed) emit('copy', code)
    } catch (error) {
      if (!disposed) console.error('Copy failed:', error)
    } finally {
      if (!disposed) copying.value = false
    }
  }

  onBeforeUnmount(() => {
    disposed = true
    copying.value = false
    languageLoading.value = false
  })

  /**
   * 切换全屏显示状态
   */
  function toggleFullscreen() {
    setFullscreen(!isFullscreen.value)
  }

  function setFullscreen(value: boolean) {
    if (value === isFullscreen.value) return
    isFullscreen.value = value
    emit('fullscreen', value)
  }

  const fullscreenTheme = useElementOverlayTheme(
    () => themeStyle.value,
    () => isFullscreen.value
  )

  defineExpose({
    copyCode,
    toggleFullscreen,
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';

  .mr-2 {
    margin-right: 0.5rem;
  }

  .ml-2 {
    margin-left: 0.5rem;
  }
</style>
