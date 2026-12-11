<template>
  <div
    v-if="imageFiles.length > 0"
    class="image-preview"
  >
    <div
      v-for="file in imageFiles"
      :key="file.uid"
      class="image-preview__item"
      :class="`image-preview__item--${file.status}`"
    >
      <img
        v-if="file.thumbUrl"
        :src="file.thumbUrl"
        :alt="file.name"
        class="image-preview__img"
      />

      <!-- 遮罩层 -->
      <div class="image-preview__overlay">
        <!-- 上传中进度 -->
        <div
          v-if="file.status === 'uploading' || file.status === 'hashing'"
          class="image-preview__progress"
        >
          <ElProgress
            type="circle"
            color="#fff"
            :percentage="file.percent"
            :stroke-width="3"
            style="width: 40px"
          />
        </div>

        <!-- 状态图标 -->
        <C_Icon
          v-else-if="file.status === 'success' || file.status === 'instant'"
          name="mdi:check-circle"
          class="image-preview__status-icon image-preview__status-icon--success"
        />
        <C_Icon
          v-else-if="file.status === 'error'"
          name="mdi:alert-circle"
          class="image-preview__status-icon image-preview__status-icon--error"
        />

        <!-- 操作 -->
        <div class="image-preview__actions">
          <ElButton
            v-if="file.status === 'error'"
            circle
            size="small"
            type="warning"
            :disabled="disabled"
            :aria-label="t('upload.retry')"
            @click="emit('retry', file.uid)"
          >
            <template #icon>
              <C_Icon name="mdi:refresh" />
            </template>
          </ElButton>
          <ElButton
            circle
            size="small"
            type="danger"
            :disabled="disabled"
            :aria-label="t('upload.remove')"
            @click="emit('remove', file.uid)"
          >
            <template #icon>
              <C_Icon name="mdi:close" />
            </template>
          </ElButton>
        </div>
      </div>

      <!-- 文件名 -->
      <div class="image-preview__name">
        <span
          :style="{
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: 1,
            overflow: 'hidden',
          }"
        >
          {{ file.name }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElButton, ElProgress } from 'element-plus'

  import { computed } from 'vue'

  import C_Icon from '../../C_Icon/index.vue'
  import { useUploadLocale } from '../locale'
  import type { UploadFileItem } from '../types'

  const props = defineProps<{
    /** 文件列表 */
    fileList: UploadFileItem[]
    disabled?: boolean
  }>()

  const emit = defineEmits<{
    remove: [uid: string]
    retry: [uid: string]
  }>()
  const { t } = useUploadLocale()

  /** 过滤出图片文件 */
  const imageFiles = computed(() =>
    props.fileList.filter(f => f.type?.startsWith('image/'))
  )
</script>

<style scoped lang="scss">
  .image-preview {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
    gap: 10px;
    margin-top: 12px;

    &__item {
      position: relative;
      aspect-ratio: 1;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid var(--c-border, var(--c-theme-border));
      background: var(--c-bg-body, var(--c-theme-bg-body));

      &--error {
        border-color: var(--c-error, var(--c-theme-error));
      }

      &--success,
      &--instant {
        border-color: color-mix(
          in srgb,
          var(--c-success, var(--c-theme-success)) 30%,
          var(--c-border, var(--c-theme-border))
        );
      }

      &:hover .image-preview__overlay {
        opacity: 1;
      }

      &:focus-within .image-preview__overlay {
        opacity: 1;
      }
    }

    &__img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    &__overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: rgba(0, 0, 0, 0.45);
      opacity: 0;
      transition: opacity 0.2s ease;
    }

    /* 上传中始终显示遮罩 */
    &__item--uploading .image-preview__overlay,
    &__item--hashing .image-preview__overlay,
    &__item--error .image-preview__overlay {
      opacity: 1;
    }

    &__status-icon {
      font-size: 28px;

      &--success {
        color: var(--c-success, var(--c-theme-success));
      }

      &--error {
        color: var(--c-error, var(--c-theme-error));
      }
    }

    &__actions {
      display: flex;
      gap: 6px;
    }

    &__name {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 2px 6px;
      font-size: 11px;
      color: #fff;
      background: linear-gradient(transparent, rgba(0, 0, 0, 0.6));
      text-align: center;
    }
  }
</style>
