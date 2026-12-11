<template>
  <TransitionGroup
    name="file-list"
    tag="div"
    class="file-list"
  >
    <div
      v-for="file in fileList"
      :key="file.uid"
      class="file-list__item"
      :class="`file-list__item--${file.status}`"
    >
      <!-- 缩略图 / 图标 -->
      <div class="file-list__thumb">
        <img
          v-if="showThumbnail && file.thumbUrl"
          :src="file.thumbUrl"
          :alt="file.name"
          class="file-list__thumb-img"
        />
        <C_Icon
          v-else
          :name="getFileIcon(file.type)"
          class="file-list__thumb-icon"
        />
      </div>

      <!-- 文件信息 -->
      <div class="file-list__info">
        <div class="file-list__name">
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
        <div class="file-list__meta">
          <span class="file-list__size">{{ formatFileSize(file.size) }}</span>
          <ElTag
            :type="elementTag(STATUS_TYPE[file.status] || 'default')"
            size="small"
          >
            {{ statusLabel(file.status) }}
          </ElTag>
          <span
            v-if="file.status === 'instant'"
            class="file-list__instant"
          >
            ⚡
          </span>
        </div>

        <!-- 进度条 -->
        <ElProgress
          v-if="file.status === 'uploading' || file.status === 'hashing'"
          :percentage="file.percent"
          :show-text="false"
          :status="
            elementProgress(file.status === 'hashing' ? 'info' : 'success')
          "
        />

        <!-- 分片进度描述 -->
        <div
          v-if="file.chunkProgress && file.status === 'uploading'"
          class="file-list__chunk-info"
        >
          {{
            t('upload.chunkProgress', {
              uploaded: file.chunkProgress.uploadedChunks,
              total: file.chunkProgress.totalChunks,
            })
          }}
        </div>

        <!-- 错误信息 -->
        <div
          v-if="file.status === 'error' && file.error"
          class="file-list__error"
        >
          {{ file.error }}
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="file-list__actions">
        <ElButton
          v-if="file.status === 'error'"
          text
          type="warning"
          size="small"
          :disabled="disabled"
          :aria-label="t('upload.retry')"
          @click="emit('retry', file.uid)"
        >
          <template #icon>
            <C_Icon name="mdi:refresh" />
          </template>
        </ElButton>
        <ElButton
          text
          type="danger"
          size="small"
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
  </TransitionGroup>
</template>

<script setup lang="ts">
  import { ElButton, ElProgress, ElTag } from 'element-plus'
  import {
    elementProgress,
    elementTag,
  } from '../../../adapters/element-plus/controls'

  import C_Icon from '../../C_Icon/index.vue'
  import { useUploadLocale } from '../locale'
  import type { UploadFileItem, UploadFileStatus } from '../types'
  import {
    STATUS_TEXT,
    STATUS_TYPE,
    getFileIcon,
    formatFileSize,
  } from '../constants'

  defineProps<{
    /** 文件列表 */
    fileList: UploadFileItem[]
    /** 是否显示缩略图 */
    showThumbnail?: boolean
    disabled?: boolean
  }>()

  const emit = defineEmits<{
    remove: [uid: string]
    retry: [uid: string]
  }>()
  const { t } = useUploadLocale()
  const statusLabel = (status: UploadFileStatus): string =>
    Object.prototype.hasOwnProperty.call(STATUS_TEXT, status)
      ? t(`upload.status.${status}`)
      : status
</script>

<style scoped lang="scss">
  .file-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;

    &__item {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--c-border, var(--c-theme-border));
      background: var(--c-bg-card, var(--c-theme-bg-card));
      transition: all 0.25s ease;

      &:hover {
        border-color: color-mix(
          in srgb,
          var(--c-primary, var(--c-theme-primary)) 40%,
          var(--c-border, var(--c-theme-border))
        );
        box-shadow: 0 1px 6px rgba(0, 0, 0, 0.04);
      }

      &--error {
        border-color: var(--c-error, var(--c-theme-error));
        background: color-mix(
          in srgb,
          var(--c-error, var(--c-theme-error)) 4%,
          var(--c-bg-card, var(--c-theme-bg-card))
        );
      }

      &--success,
      &--instant {
        border-color: color-mix(
          in srgb,
          var(--c-success, var(--c-theme-success)) 30%,
          var(--c-border, var(--c-theme-border))
        );
      }
    }

    &__thumb {
      flex-shrink: 0;
      width: 40px;
      height: 40px;
      border-radius: 6px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--c-bg-body, var(--c-theme-bg-body));
    }

    &__thumb-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    &__thumb-icon {
      font-size: 22px;
      color: var(--c-text-3, var(--c-theme-text-3));
    }

    &__info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    &__name {
      font-size: 13px;
      font-weight: 500;
      color: var(--c-text-1, var(--c-theme-text-1));
    }

    &__meta {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 12px;
    }

    &__size {
      color: var(--c-text-3, var(--c-theme-text-3));
    }

    &__instant {
      font-size: 14px;
    }

    &__chunk-info {
      font-size: 11px;
      color: var(--c-text-4, var(--c-theme-text-4));
    }

    &__error {
      font-size: 12px;
      color: var(--c-error, var(--c-theme-error));
    }

    &__actions {
      flex-shrink: 0;
      display: flex;
      gap: 4px;
      align-items: center;
    }
  }

  /* ─── 过渡动画 ─────────────────────────────── */

  .file-list-enter-active,
  .file-list-leave-active {
    transition: all 0.3s ease;
  }

  .file-list-enter-from {
    opacity: 0;
    transform: translateX(-20px);
  }

  .file-list-leave-to {
    opacity: 0;
    transform: translateX(20px);
  }

  .file-list-move {
    transition: transform 0.3s ease;
  }
</style>
