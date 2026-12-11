<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-25
 * @Description: 图片裁剪组件（基于 vue-cropper）
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->
<template>
  <ControlledDialog
    v-if="props.modal"
    v-model:show="modalVisible"
    :title="props.modalTitle || '图片裁剪'"
    :style="dialogTheme"
    width="min(860px, calc(100vw - 24px))"
    :mask-closable="false"
    :closable="true"
  >
    <div class="c-image-cropper__body">
      <CropperToolbar
        v-if="props.showToolbar"
        :current-ratio="currentRatio"
        :ratio-presets="ratioPresets"
        :disabled="props.disabled || transforming || exporting || !ready"
        @ratio="handleRatio"
        @rotate="rotate"
        @flip-x="flipX"
        @flip-y="flipY"
        @zoom="zoom"
        @reset="handleReset"
      />
      <div class="c-image-cropper__workspace">
        <div
          class="c-image-cropper__canvas"
          :style="{ height: containerHeight }"
        >
          <VueCropper
            v-if="imgSrc"
            ref="modalCropperRef"
            :img="imgSrc"
            :output-size="props.outputQuality"
            :output-type="vueCropperOutputType"
            :can-scale="false"
            :auto-crop="true"
            :auto-crop-width="autoCropSize.width"
            :auto-crop-height="autoCropSize.height"
            :fixed="isFixed"
            :fixed-number="fixedNumber"
            :center-box="true"
            :info="true"
            :info-true="true"
            :can-move="!props.disabled && !exporting && !transforming"
            :can-move-box="!props.disabled && !exporting && !transforming"
            :fixed-box="props.disabled || exporting || transforming"
            :original="false"
            :high="true"
            :full="false"
            :mode="'contain'"
            @real-time="handleRealTimePreview"
            @img-load="onImgLoad"
          />
          <div
            v-else
            class="c-image-cropper__placeholder"
          >
            <C_Icon
              name="mdi:image-plus-outline"
              style="font-size: 48px; opacity: 0.3"
            />
            <span>请选择图片</span>
          </div>
        </div>
        <div
          v-if="props.showPreview && imgSrc"
          class="c-image-cropper__preview-panel"
        >
          <CropperPreview
            :preview-data="previewData"
            :circular="props.circular"
          />
        </div>
      </div>
    </div>
    <template #footer>
      <ElSpace style="justify-content: end">
        <ElButton
          :disabled="exporting"
          @click="handleCancel"
          >取消</ElButton
        >
        <ElButton
          type="primary"
          :loading="exporting"
          :disabled="props.disabled || transforming || !ready"
          @click="handleConfirm"
          >确认裁剪</ElButton
        >
      </ElSpace>
    </template>
  </ControlledDialog>

  <div
    v-else
    class="c-image-cropper"
    :style="themeStyle"
  >
    <div class="c-image-cropper__body">
      <CropperToolbar
        v-if="props.showToolbar"
        :current-ratio="currentRatio"
        :ratio-presets="ratioPresets"
        :disabled="props.disabled || transforming || exporting || !ready"
        @ratio="handleRatio"
        @rotate="rotate"
        @flip-x="flipX"
        @flip-y="flipY"
        @zoom="zoom"
        @reset="handleReset"
      />
      <div class="c-image-cropper__workspace">
        <div
          class="c-image-cropper__canvas"
          :style="{ height: containerHeight }"
        >
          <VueCropper
            v-if="imgSrc"
            ref="inlineCropperRef"
            :img="imgSrc"
            :output-size="props.outputQuality"
            :output-type="vueCropperOutputType"
            :can-scale="false"
            :auto-crop="true"
            :auto-crop-width="autoCropSize.width"
            :auto-crop-height="autoCropSize.height"
            :fixed="isFixed"
            :fixed-number="fixedNumber"
            :center-box="true"
            :info="true"
            :info-true="true"
            :can-move="!props.disabled && !exporting && !transforming"
            :can-move-box="!props.disabled && !exporting && !transforming"
            :fixed-box="props.disabled || exporting || transforming"
            :original="false"
            :high="true"
            :full="false"
            :mode="'contain'"
            @real-time="handleRealTimePreview"
            @img-load="onImgLoad"
          />
          <div
            v-else
            class="c-image-cropper__placeholder"
          >
            <C_Icon
              name="mdi:image-plus-outline"
              style="font-size: 48px; opacity: 0.3"
            />
            <span>请选择图片</span>
          </div>
        </div>
        <div
          v-if="props.showPreview && imgSrc"
          class="c-image-cropper__preview-panel"
        >
          <CropperPreview
            :preview-data="previewData"
            :circular="props.circular"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElSpace } from 'element-plus'
  import ControlledDialog from '../../adapters/element-plus/ControlledDialog.vue'

  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import {
    ref,
    shallowRef,
    computed,
    watch,
    onBeforeUnmount,
    onDeactivated,
  } from 'vue'

  import { VueCropper } from 'vue-cropper'
  import C_Icon from '../C_Icon/index.vue'
  import type {
    AspectRatioPreset,
    CropperPreviewData,
    CropResult,
    ImageCropperEmits,
    ImageCropperExpose,
    ImageCropperProps,
  } from './types'
  import {
    useCropperCore,
    type CropperInstance,
  } from './composables/useCropperCore'
  import CropperToolbar from './components/CropperToolbar.vue'
  import CropperPreview from './components/CropperPreview.vue'
  import { flipImageSource, type FlipAxis } from './flipImageSource'

  defineOptions({ name: 'C_ImageCropper' })

  const themeStyle = useComponentTheme()

  const props = withDefaults(defineProps<ImageCropperProps>(), {
    src: '',
    aspectRatio: 0,
    outputFormat: 'png',
    outputQuality: 0.92,
    maxOutputWidth: 0,
    maxOutputHeight: 0,
    showPreview: true,
    showToolbar: true,
    circular: false,
    disabled: false,
    height: '400px',
    modal: false,
    modalTitle: '图片裁剪',
  })

  const emit = defineEmits<ImageCropperEmits>()

  const imgSrc = ref(props.src)
  const currentRatio = ref(props.aspectRatio)
  const modalVisible = ref(false)
  const dialogTheme = useElementOverlayTheme(
    () => themeStyle.value,
    () => modalVisible.value
  )
  const exporting = ref(false)
  const transforming = ref(false)
  const ready = ref(false)
  const previewData = shallowRef<CropperPreviewData | null>(null)
  let session = 0
  let disposed = false
  let activeReader: FileReader | null = null

  function cancelFileRead() {
    const reader = activeReader
    activeReader = null
    if (!reader) return
    reader.onload = null
    reader.onerror = null
    if (reader.readyState === FileReader.LOADING) reader.abort()
  }

  onBeforeUnmount(() => {
    disposed = true
    cancelFileRead()
  })

  const inlineCropperRef = shallowRef<CropperInstance | null>(null)
  const modalCropperRef = shallowRef<CropperInstance | null>(null)

  const activeCropperRef = computed(() =>
    props.modal ? modalCropperRef.value : inlineCropperRef.value
  )

  const containerHeight = computed(() =>
    typeof props.height === 'number' ? `${props.height}px` : props.height
  )

  const isFixed = computed(() => currentRatio.value > 0)

  const fixedNumber = computed(() => {
    if (currentRatio.value <= 0) return [1, 1]
    if (currentRatio.value === 1) return [1, 1]
    if (Math.abs(currentRatio.value - 16 / 9) < 0.01) return [16, 9]
    if (Math.abs(currentRatio.value - 4 / 3) < 0.01) return [4, 3]
    if (Math.abs(currentRatio.value - 3 / 2) < 0.01) return [3, 2]
    return [Math.round(currentRatio.value * 100), 100]
  })

  const autoCropSize = computed(() => ({
    width: 300,
    height: currentRatio.value > 0 ? 300 / currentRatio.value : 200,
  }))

  const ratioPresets: AspectRatioPreset[] = [
    { label: '自由', value: 0 },
    { label: '1:1', value: 1 },
    { label: '16:9', value: 16 / 9 },
    { label: '4:3', value: 4 / 3 },
    { label: '3:2', value: 3 / 2 },
  ]

  const vueCropperOutputType = computed(() => props.outputFormat)
  const qualityRef = computed(() => props.outputQuality)
  const maxWRef = computed(() => props.maxOutputWidth)
  const maxHRef = computed(() => props.maxOutputHeight)

  const core = useCropperCore({
    format: vueCropperOutputType,
    quality: qualityRef,
    maxWidth: maxWRef,
    maxHeight: maxHRef,
  })

  watch(activeCropperRef, v => {
    core.cropperRef.value = v
  })

  // 同一张图关闭后重开也属于新会话，旧导出和翻转不能释放新会话的锁。
  function invalidateSession() {
    session++
    exporting.value = false
    transforming.value = false
    core.cancelExports()
  }

  const canEdit = () =>
    !disposed && !props.disabled && !transforming.value && !exporting.value

  function handleRealTimePreview(data: CropperPreviewData) {
    previewData.value = data
  }
  function onImgLoad(status: string | Error) {
    ready.value = status === 'success'
    if (ready.value) emit('ready')
    else
      reportError(
        status instanceof Error
          ? status
          : new Error('Image could not be loaded')
      )
  }
  function rotate(angle: number) {
    if (canEdit()) core.rotate(angle)
  }
  function zoom(scale: number) {
    if (canEdit()) core.zoom(scale)
  }
  function handleRatio(v: number) {
    if (canEdit()) currentRatio.value = v
  }
  function handleReset() {
    if (!canEdit()) return
    ready.value = false
    core.reset()
  }

  function reportError(error: unknown) {
    if (disposed) return
    emit('error', error instanceof Error ? error : new Error(String(error)))
  }

  async function flip(axis: FlipAxis) {
    if (!canEdit() || !imgSrc.value) return
    transforming.value = true
    const currentSession = session
    try {
      const flipped = await flipImageSource(imgSrc.value, axis)
      if (!disposed && currentSession === session) imgSrc.value = flipped
    } catch (error) {
      if (currentSession === session) reportError(error)
    } finally {
      if (currentSession === session) transforming.value = false
    }
  }

  function flipX() {
    void flip('horizontal')
  }

  function flipY() {
    void flip('vertical')
  }

  async function getCropResult(): Promise<CropResult> {
    if (disposed || !ready.value || transforming.value)
      throw new Error('Image cropper is not ready')
    const currentSession = session
    const result = await core.getCropResult()
    if (disposed || currentSession !== session || !ready.value)
      throw new Error('Image changed during crop export')
    return result
  }

  async function handleConfirm() {
    if (!canEdit() || !ready.value) return
    const currentSession = session
    exporting.value = true
    try {
      const result = await getCropResult()
      if (currentSession !== session || !modalVisible.value) return
      emit('confirm', result)
      emit('crop', result)
      if (currentSession === session) modalVisible.value = false
    } catch (error) {
      if (currentSession === session) reportError(error)
    } finally {
      if (currentSession === session) exporting.value = false
    }
  }

  function handleCancel() {
    modalVisible.value = false
    emit('cancel')
  }

  function loadFile(file: File) {
    if (disposed) return
    if (!file.type.startsWith('image/')) {
      reportError(new Error('Please select an image file'))
      return
    }
    cancelFileRead()
    const reader = new FileReader()
    activeReader = reader
    reader.onerror = () => {
      if (disposed || activeReader !== reader) return
      activeReader = null
      reportError(new Error('Image file could not be read'))
    }
    reader.onload = e => {
      if (disposed || activeReader !== reader) return
      activeReader = null
      if (typeof e.target?.result === 'string') imgSrc.value = e.target.result
    }
    try {
      reader.readAsDataURL(file)
    } catch (error) {
      activeReader = null
      reportError(error)
    }
  }

  watch(
    [imgSrc, () => props.modal],
    () => {
      invalidateSession()
      ready.value = false
      previewData.value = null
    },
    { flush: 'sync' }
  )
  watch(
    modalVisible,
    isOpen => {
      if (!props.modal || isOpen) return
      cancelFileRead()
      invalidateSession()
    },
    { flush: 'sync' }
  )
  onDeactivated(() => {
    cancelFileRead()
    invalidateSession()
  })
  watch(
    () => props.src,
    v => {
      cancelFileRead()
      imgSrc.value = v
    }
  )
  watch(
    () => props.aspectRatio,
    v => {
      currentRatio.value = v
    }
  )

  defineExpose<ImageCropperExpose>({
    getCropResult,
    rotate,
    zoom,
    flipX,
    flipY,
    reset: handleReset,
    setAspectRatio: handleRatio,
    loadFile,
    open: (src?: string) => {
      if (src) {
        cancelFileRead()
        imgSrc.value = src
      }
      modalVisible.value = true
    },
    close: () => {
      modalVisible.value = false
    },
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
