<template>
  <ElDialog
    :model-value="show"
    :show-close="closable"
    :aria-label="ariaLabel"
    :close-on-click-modal="maskClosable"
    :fullscreen="fullscreen"
    :before-close="beforeClose"
    append-to-body
    align-center
    destroy-on-close
    @update:model-value="emit('update:show', $event)"
  >
    <slot />
    <template
      v-if="$slots.footer || negativeText || positiveText"
      #footer
    >
      <slot name="footer">
        <ElButton
          v-if="negativeText"
          @click="run(negativeClick)"
        >
          {{ negativeText }}
        </ElButton>
        <ElButton
          v-if="positiveText"
          type="primary"
          :loading="loading || busy"
          v-bind="positiveButtonProps"
          @click="run(positiveClick)"
        >
          {{ positiveText }}
        </ElButton>
      </slot>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { ref } from 'vue'
  import { ElButton, ElDialog, type ButtonProps } from 'element-plus'

  const props = withDefaults(
    defineProps<{
      show: boolean
      ariaLabel?: string
      closable?: boolean
      maskClosable?: boolean
      fullscreen?: boolean
      positiveText?: string
      negativeText?: string
      positiveButtonProps?: Partial<ButtonProps>
      loading?: boolean
      positiveClick?: () => unknown
      negativeClick?: () => unknown
    }>(),
    { closable: true, maskClosable: true }
  )
  const emit = defineEmits<{ 'update:show': [visible: boolean] }>()
  const busy = ref(false)
  const beforeClose = (finish: () => void) => {
    if (!busy.value && !props.loading) finish()
  }
  async function run(action?: () => unknown) {
    if (busy.value || props.loading) return
    busy.value = true
    try {
      if ((await action?.()) !== false) emit('update:show', false)
    } finally {
      busy.value = false
    }
  }
</script>
