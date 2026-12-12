<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-25
 * @Description: 电子签名组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-signature"
    :style="themeStyle"
  >
    <div
      v-if="showToolbar"
      class="signature-toolbar"
    >
      <div class="toolbar-section">
        <ElButtonGroup>
          <ElButton
            :type="elementButton(currentMode === 'pen' ? 'primary' : 'default')"
            size="small"
            :disabled="interactionDisabled"
            @click="currentMode = 'pen'"
          >
            <template #icon>
              <C_Icon
                name="mdi:draw"
                :size="16"
                color="currentColor"
              />
            </template>
            画笔
          </ElButton>
          <ElButton
            :type="
              elementButton(currentMode === 'eraser' ? 'primary' : 'default')
            "
            size="small"
            :disabled="interactionDisabled"
            @click="currentMode = 'eraser'"
          >
            <template #icon>
              <C_Icon
                name="mdi:eraser"
                :size="16"
                color="currentColor"
              />
            </template>
            橡皮擦
          </ElButton>
        </ElButtonGroup>
      </div>

      <div class="toolbar-section divider" />

      <div
        v-if="currentMode === 'pen'"
        class="toolbar-section"
      >
        <span class="section-label">颜色</span>
        <ElColorPicker
          v-model="currentPenConfig.color"
          aria-label="笔迹颜色"
          :show-alpha="false"
          :disabled="interactionDisabled"
          size="small"
          :predefine="PRESET_COLORS"
        />
      </div>

      <div
        v-if="currentMode === 'pen'"
        class="toolbar-section"
      >
        <span class="section-label">粗细</span>
        <ElInputNumber
          :value-on-clear="null"
          v-model="currentPenConfig.width"
          aria-label="笔迹粗细"
          :min="1"
          :max="20"
          :disabled="interactionDisabled"
          size="small"
          style="width: 80px"
        />
      </div>

      <div class="toolbar-section divider" />

      <div class="toolbar-section">
        <ElButton
          size="small"
          :disabled="interactionDisabled || !canUndo"
          @click="handleUndo"
        >
          <template #icon>
            <C_Icon
              name="mdi:undo"
              :size="16"
              color="currentColor"
            />
          </template>
          撤销
        </ElButton>
        <ElButton
          size="small"
          :disabled="interactionDisabled || !canRedo"
          @click="handleRedo"
        >
          <template #icon>
            <C_Icon
              name="mdi:redo"
              :size="16"
              color="currentColor"
            />
          </template>
          重做
        </ElButton>
      </div>

      <div class="toolbar-section divider" />

      <div class="toolbar-section">
        <ElButton
          size="small"
          type="danger"
          :disabled="interactionDisabled || isEmpty"
          @click="handleClear"
        >
          <template #icon>
            <C_Icon
              name="mdi:delete-outline"
              :size="16"
              color="currentColor"
            />
          </template>
          清空
        </ElButton>
      </div>
    </div>

    <div
      ref="canvasWrapperRef"
      class="signature-canvas-wrapper"
      :class="{ disabled, readonly }"
      :style="{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        backgroundColor: backgroundColor || 'transparent',
      }"
    >
      <canvas
        ref="canvasRef"
        class="signature-canvas"
        :class="{ disabled, readonly }"
      />
      <div
        v-if="isEmpty && !disabled && !readonly"
        class="canvas-placeholder"
      >
        请在此处签名
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import {
    ElButton,
    ElButtonGroup,
    ElColorPicker,
    ElInputNumber,
  } from 'element-plus'
  import { elementButton } from '../../adapters/element-plus/controls'

  import { useComponentTheme } from '../../composables/useComponentTheme'
  import {
    ref,
    shallowRef,
    reactive,
    toRef,
    computed,
    watch,
    onMounted,
    onUnmounted,
  } from 'vue'

  import C_Icon from '../C_Icon/index.vue'
  import { useSignatureCanvas } from './composables/useSignatureCanvas'
  import { useSignatureHistory } from './composables/useSignatureHistory'
  import { useSignatureExport } from './composables/useSignatureExport'
  import {
    DEFAULT_PEN_CONFIG,
    DEFAULT_WATERMARK_CONFIG,
    PRESET_COLORS,
  } from './data'
  import type {
    ExportOptions,
    PenConfig,
    PenMode,
    SignatureEmits,
    SignatureExpose,
    SignaturePoint,
    SignatureProps,
    SignatureStroke,
    WatermarkConfig,
  } from './types'

  defineOptions({ name: 'C_Signature' })
  const themeStyle = useComponentTheme()

  const props = withDefaults(defineProps<SignatureProps>(), {
    width: '100%',
    height: 300,
    disabled: false,
    readonly: false,
    showToolbar: true,
    maxHistory: 50,
  })

  const emit = defineEmits<SignatureEmits>()

  const canvasRef = ref<HTMLCanvasElement | null>(null)
  const canvasWrapperRef = ref<HTMLElement | null>(null)
  const backgroundImage = shallowRef<HTMLImageElement | null>(null)
  const importedImage = shallowRef<HTMLImageElement | null>(null)
  const interactionDisabled = computed(() => props.disabled || props.readonly)
  let importedImageVersion = 0
  let disposed = false
  const currentMode = ref<PenMode>('pen')
  const currentPenConfig = reactive<PenConfig>({
    ...DEFAULT_PEN_CONFIG,
    ...props.penConfig,
  })
  const currentWatermark = reactive<WatermarkConfig>({
    ...DEFAULT_WATERMARK_CONFIG,
    ...props.watermark,
  })

  const {
    strokes,
    canUndo,
    canRedo,
    isEmpty: historyEmpty,
    addStroke,
    undo,
    redo,
    clear,
    loadData,
  } = useSignatureHistory({
    maxHistory: props.maxHistory,
    onChange: data => {
      canvasInstance.redrawStrokes(data)
      emit('change', data)
    },
  })

  const isEmpty = computed(() => historyEmpty.value && !importedImage.value)

  const canvasInstance = useSignatureCanvas({
    canvasRef,
    penConfig: toRef(currentPenConfig),
    eraserConfig: toRef(props, 'eraserConfig'),
    mode: currentMode,
    disabled: interactionDisabled,
    backgroundImage,
    importedImage,
    onStrokeComplete: (stroke: SignatureStroke) => {
      addStroke(stroke)
      emit('end-draw', stroke)
    },
    onDrawStart: () => emit('start-draw'),
    onDrawing: (point: SignaturePoint) => emit('drawing', point),
  })

  watch(
    interactionDisabled,
    disabled => {
      // 权限改变时还原已确认笔画，松手后的悬停不能继续这次手势。
      if (disabled && canvasInstance.cancelDrawing())
        canvasInstance.redrawStrokes(strokes.value)
    },
    { flush: 'sync' }
  )

  const exportInstance = useSignatureExport({
    canvasRef,
    watermark: toRef(currentWatermark),
  })

  const handleUndo = (): boolean => {
    const result = undo()
    if (result) emit('undo')
    return result
  }

  const handleRedo = (): boolean => {
    const result = redo()
    if (result) emit('redo')
    return result
  }

  const handleClear = () => {
    canvasInstance.cancelDrawing()
    importedImageVersion++
    importedImage.value = null
    clear()
    emit('clear')
  }

  const exportSignature = async (
    options?: ExportOptions
  ): Promise<string | Blob> => {
    return exportInstance.exportSignature(options)
  }

  const download = async (
    filename?: string,
    options?: ExportOptions
  ): Promise<void> => {
    return exportInstance.download(filename, options)
  }

  function readImage(imageUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image()
      image.crossOrigin = 'anonymous'
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('签名图片加载失败'))
      image.src = imageUrl
    })
  }

  let backgroundVersion = 0
  async function setBackgroundImage(imageUrl?: string) {
    const version = ++backgroundVersion
    if (!imageUrl) {
      backgroundImage.value = null
      canvasInstance.redrawStrokes(strokes.value)
      return
    }
    try {
      const image = await readImage(imageUrl)
      if (disposed || version !== backgroundVersion) return
      backgroundImage.value = image
      canvasInstance.redrawStrokes(strokes.value)
    } catch (error) {
      if (!disposed && version === backgroundVersion) throw error
    }
  }

  const loadImage = async (imageUrl: string): Promise<void> => {
    if (disposed) return
    const version = ++importedImageVersion
    const image = await readImage(imageUrl)
    if (disposed || version !== importedImageVersion) return
    canvasInstance.cancelDrawing()
    importedImage.value = image
    clear()
  }

  const getSignatureData = (): SignatureStroke[] =>
    strokes.value.map(stroke => ({
      ...stroke,
      points: stroke.points.map(point => ({ ...point })),
    }))
  const loadSignatureData = (data: SignatureStroke[]): void => {
    canvasInstance.cancelDrawing()
    importedImageVersion++
    importedImage.value = null
    loadData(data)
  }
  const isSignatureEmpty = (): boolean => isEmpty.value

  onMounted(() => {
    canvasInstance.initCanvas()
    canvasInstance.bindEvents()
    if (typeof ResizeObserver !== 'undefined' && canvasWrapperRef.value) {
      resizeObserver = new ResizeObserver(() => {
        canvasInstance.initCanvas()
        canvasInstance.redrawStrokes(strokes.value)
      })
      resizeObserver.observe(canvasWrapperRef.value)
    }
    void setBackgroundImage(props.backgroundImage).catch(reportBackgroundError)
  })

  let resizeObserver: ResizeObserver | null = null
  function reportBackgroundError(error: unknown) {
    emit('error', error instanceof Error ? error : new Error(String(error)))
  }
  watch(
    () => props.backgroundImage,
    imageUrl => {
      void setBackgroundImage(imageUrl).catch(reportBackgroundError)
    }
  )

  onUnmounted(() => {
    disposed = true
    importedImageVersion++
    backgroundVersion++
    resizeObserver?.disconnect()
    canvasInstance.unbindEvents()
  })

  defineExpose<SignatureExpose>({
    clear: handleClear,
    undo: handleUndo,
    redo: handleRedo,
    export: exportSignature,
    download,
    loadImage,
    getSignatureData,
    loadSignatureData,
    isEmpty: isSignatureEmpty,
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
