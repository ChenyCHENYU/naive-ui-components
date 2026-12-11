<template>
  <ElDialog
    v-if="active"
    :model-value="modalVisible"
    :title="modalTitle"
    :width="modalStyles.shell.width"
    :style="modalShellStyle"
    append-to-body
    align-center
    destroy-on-close
    header-class="c-form-modal__header"
    body-class="c-form-modal__body"
    footer-class="c-form-modal__footer"
    :close-on-click-modal="maskClosable && !busy"
    :close-on-press-escape="closeOnEsc && !busy"
    :show-close="closable && !busy"
    :before-close="handleDialogClose"
    class="c-form-modal"
    :class="`c-form-modal--${density}`"
  >
    <C_Form
      v-if="modalVisible && editor.model.value"
      :key="session"
      ref="formRef"
      v-model="formModel"
      :options="options"
      :config="resolvedFormConfig"
      :renderers="renderers"
      :inert="saving || discardPending"
    >
      <template
        v-for="slotName in getFormSlotNames()"
        #[slotName]="slotProps"
      >
        <slot
          :name="slotName"
          v-bind="slotProps"
        />
      </template>
    </C_Form>

    <div
      v-if="modalVisible && editor.model.value && $slots['after-form']"
      :key="`after-form-${session}`"
      class="c-form-modal__after-form"
      :inert="busy"
    >
      <slot
        name="after-form"
        :model="afterFormModel"
        :disabled="afterFormDisabled"
        :update="updateAfterForm"
      />
    </div>

    <template #footer>
      <p
        v-if="draftChanged"
        role="status"
        style="margin: 0 0 8px"
      >
        {{ t('form.draftChanged') }}
      </p>
      <C_ActionBar
        :key="session"
        :actions="modalActions"
        :config="footerConfig"
      />
    </template>
  </ElDialog>
</template>

<script setup lang="ts" generic="T extends object = FormRecord">
  import {
    computed,
    onActivated,
    onDeactivated,
    onScopeDispose,
    readonly,
    ref,
    shallowRef,
    watch,
  } from 'vue'
  import { ElDialog } from 'element-plus'
  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import C_ActionBar from '../C_ActionBar/index.vue'
  import { defineActions } from '../C_ActionBar/presets'
  import {
    C_Form,
    type FieldPath,
    type FormConfig,
    type FormInstance,
    type FormRecord,
    mergeFormConfig,
    useFormGlobalConfig,
  } from '../C_Form'
  import { useActionTask } from '../../composables/useActionTask'
  import {
    useComponentFeedback,
    useComponentLocale,
  } from '../../component-config'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { resolveComponentDensity } from '../../core/density'
  import { notifyObserver } from '../../core/observer'
  import { cloneData, isDataEqual } from '../../utils/data'
  import { resolveFormModalStyles } from '../shared/formModal'
  import type { ActionBarConfig } from '../C_ActionBar/types'
  import type {
    FormModalEmits,
    FormModalInstance,
    FormModalProps,
    FormModalSlots,
  } from './types'

  defineOptions({ name: 'C_FormModal' })
  const componentTheme = useComponentTheme()

  const props = withDefaults(defineProps<FormModalProps<T>>(), {
    config: () => ({}),
    width: 'min(620px, calc(100vw - 24px))',
    closable: true,
    maskClosable: true,
    closeOnEsc: true,
  })
  const emit = defineEmits<FormModalEmits<T>>()
  const slots = defineSlots<FormModalSlots<T>>()
  const getFormSlotNames = () =>
    Object.keys(slots).filter(name => name !== 'after-form')
  const formRef = ref<FormInstance<T> | null>(null)
  const globalFormConfig = useFormGlobalConfig()
  const effectiveFormConfig = computed(() =>
    mergeFormConfig(props.config as FormConfig, globalFormConfig)
  )
  const feedback = useComponentFeedback(
    () => effectiveFormConfig.value.feedback
  )
  const { t } = useComponentLocale(() => effectiveFormConfig.value.locale)
  const density = computed(
    () => props.config?.density ?? globalFormConfig.density ?? 'compact'
  )

  const active = ref(true)
  const modalVisible = computed(
    () => active.value && props.editor.visible.value
  )
  const modalTitle = computed(() => props.editor.title.value)
  const session = ref(0)
  const afterFormFields = new Set<FieldPath<T>>()
  const draftChanged = ref(false)
  const suspendedDirty = ref(false)
  const saveTasks = useActionTask<number>()
  const saving = computed(() => saveTasks.isRunning(session.value))
  const editingBusy = computed(
    () =>
      saving.value ||
      props.editor.loading.value ||
      !!formRef.value?.isSubmitting
  )
  const discardAttempt = shallowRef<AbortController>()
  const discardPending = computed(() => discardAttempt.value !== undefined)
  const busy = computed(() => editingBusy.value || discardPending.value)
  let disposed = false

  function hasDirtyDraft() {
    const form = formRef.value
    if (!form) return false
    if (form.isDirty) return true
    // C_Form 默认只统计配置字段，扩展区写入的字段使用同一份初始快照比较。
    return [...afterFormFields].some(field => form.isFieldDirty(field))
  }

  function cancelDiscard() {
    const previous = discardAttempt.value
    discardAttempt.value = undefined
    previous?.abort()
  }

  // 重新打开或更换编辑器时隔离表单与页脚任务。保存成功的自行关闭仍属于当前会话。
  watch(
    [
      () => props.editor,
      () => props.editor.visible.value,
      () => props.sessionKey ?? props.editor.sessionKey?.value,
    ],
    ([editor, visible, key], [previousEditor, , previousKey]) => {
      if (visible || editor !== previousEditor || key !== previousKey) {
        session.value++
        afterFormFields.clear()
        draftChanged.value = false
        suspendedDirty.value = false
      }
      cancelDiscard()
    },
    { flush: 'sync' }
  )
  onScopeDispose(() => {
    disposed = true
    session.value++
    cancelDiscard()
  })
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    // 缓存页面仍持有编辑器草稿，但 Teleport 和旧确认属于已离开的页面。
    suspendedDirty.value ||= hasDirtyDraft()
    active.value = false
    session.value++
    cancelDiscard()
  })
  const modalStyles = computed(() =>
    resolveFormModalStyles(props.width, density.value)
  )
  const modalShellStyle = useElementOverlayTheme(
    () => {
      const { shell, header, content, footer } = modalStyles.value
      return {
        ...componentTheme.value,
        ...shell,
        '--c-form-modal-header-height': header.minHeight,
        '--c-form-modal-header-padding': header.padding,
        '--c-form-modal-body-padding': content.padding,
        '--c-form-modal-footer-padding': footer.padding,
      }
    },
    () => modalVisible.value
  )

  const formModel = computed<T>({
    // 打开新会话前编辑器可暂时没有草稿；真实字段初值由 C_Form 配置补齐。
    get: () => props.editor.model.value ?? ({} as T),
    set: value => {
      if (active.value && !saving.value) props.editor.setModel(value)
    },
  })
  const afterFormModel = computed(
    () => readonly(formRef.value?.formModel ?? formModel.value) as Readonly<T>
  )
  const afterFormDisabled = computed(
    () =>
      busy.value ||
      !formRef.value ||
      !!effectiveFormConfig.value.disabled ||
      !!effectiveFormConfig.value.readonly
  )
  const updateAfterForm = computed(() => {
    const slotSession = session.value
    return (patch: Partial<T>) => {
      const form = formRef.value
      if (
        !form ||
        !modalVisible.value ||
        slotSession !== session.value ||
        afterFormDisabled.value
      )
        return
      form.setFields(patch)
      for (const field of Object.keys(patch) as FieldPath<T>[]) {
        afterFormFields.add(field)
      }
    }
  })

  const canSaveDraft = (validatedDraft: T | undefined): boolean => {
    if (validatedDraft === undefined) return true
    if (isDataEqual(validatedDraft, formRef.value?.getModel())) return true
    draftChanged.value = true
    return false
  }

  const resolvedFormConfig = computed<FormConfig<T>>(() => ({
    ...props.config,
    // 持久化阶段使用字段原生禁用态，根节点 inert 同时覆盖自定义插槽。
    ...(saving.value ? { disabled: true } : {}),
    density: density.value,
    mode: props.editor.mode.value,
    // v-model 已提供初始快照；重复订阅整个 model 会让每次输入都重建配置及所有字段。
    showActions: false,
    // 弹窗只在 editor 确认保存后提示成功，表单校验完成不代表保存完成。
    submitSuccessText: '',
    onSubmit: async (payload, context) => {
      const { editor, config } = props
      const submittedSession = session.value
      draftChanged.value = false
      const isFormActive = () =>
        active.value &&
        submittedSession === session.value &&
        !context?.signal.aborted &&
        editor.visible.value
      let validatedDraft: T | undefined
      if (config?.onSubmit) {
        // 前置钩子可转换提交数据，比较时保留转换前的校验快照。
        validatedDraft = cloneData(payload.model)
        await config.onSubmit(payload, context)
      }
      const result = await saveTasks.run(
        submittedSession,
        () => editor.submit(payload.model),
        () => isFormActive() && canSaveDraft(validatedDraft)
      )
      if (!result.executed) return
      const saved = result.value
      // editor 可先关闭弹窗再返回成功，子表单卸载后的取消信号不影响这个结果。
      if (submittedSession !== session.value || (!saved && !isFormActive()))
        return
      emit('submit', payload, saved)
      const text = effectiveFormConfig.value.submitSuccessText
      if (saved && text) notifyObserver(() => feedback.success(text))
    },
  }))

  function discardDecision(
    beforeClose: NonNullable<FormModalProps<T>['beforeClose']>,
    signal: AbortSignal
  ): Promise<boolean> {
    return new Promise(resolve => {
      const settle = (allowed: boolean) => {
        signal.removeEventListener('abort', abort)
        resolve(allowed === true)
      }
      const abort = () => settle(false)
      signal.addEventListener('abort', abort, { once: true })
      void Promise.resolve()
        .then(() => !signal.aborted && beforeClose({ signal }))
        .then(settle, abort)
    })
  }

  async function confirmDiscard(
    beforeClose: NonNullable<FormModalProps<T>['beforeClose']>,
    action: () => void
  ): Promise<boolean> {
    const controller = new AbortController()
    const { signal } = controller
    const stop = watch(
      [() => props.editor.model.value, editingBusy],
      cancelDiscard,
      {
        deep: true,
        flush: 'sync',
      }
    )
    signal.addEventListener('abort', stop, { once: true })
    discardAttempt.value = controller
    try {
      const allowed = await discardDecision(beforeClose, signal)
      // 即使回调忽略取消，旧确认也不能操作随后打开的草稿。
      if (!allowed || discardAttempt.value !== controller) return false
      stop()
      discardAttempt.value = undefined
      action()
      return true
    } finally {
      stop()
      signal.removeEventListener('abort', stop)
      if (discardAttempt.value === controller) discardAttempt.value = undefined
    }
  }

  async function requestDiscard(action: () => void): Promise<boolean> {
    if (disposed || busy.value || !modalVisible.value) return false
    const { beforeClose } = props
    if (beforeClose && (suspendedDirty.value || hasDirtyDraft()))
      return confirmDiscard(beforeClose, action)
    action()
    return true
  }

  function close() {
    return requestDiscard(() => {
      props.editor.close()
      emit('close')
    })
  }

  function handleDialogClose() {
    // 弹窗的关闭请求统一交给编辑会话，草稿确认后才变更可见状态。
    void close()
  }

  defineExpose<FormModalInstance>({ requestDiscard })

  const footerConfig = computed<ActionBarConfig>(() => {
    const tokens = resolveComponentDensity(density.value)
    return {
      align: 'right',
      // 紧凑页脚采用 22px；业务明确指定的字段尺寸仍同步到页脚。
      size:
        effectiveFormConfig.value.size ??
        (density.value === 'compact' ? 'tiny' : tokens.size),
      gap: tokens.gap,
      compact: density.value === 'compact',
    }
  })

  const modalActions = computed(() =>
    defineActions([
      {
        key: 'cancel',
        label: props.cancelText || t('common.cancel'),
        disabled: busy,
        autoLoading: false,
        onClick: close,
      },
      {
        key: props.editor.mode.value === 'create' ? 'create' : 'save',
        // 空文案沿用动作预设，但仍在本弹窗的语言范围内解析。
        label:
          props.editor.mode.value === 'create'
            ? props.createText === undefined
              ? t('common.create')
              : props.createText || t('common.add')
            : props.saveText || t('common.save'),
        disabled: discardPending,
        loading: editingBusy,
        // 表单提交会话已有互斥保护，校验或草稿检查中止后允许立即重试。
        cooldownMs: 0,
        onClick: async () => {
          await formRef.value?.submit()
        },
      },
    ])
  )
</script>

<style>
  .c-form-modal.el-dialog {
    --el-dialog-padding-primary: 0px;
    display: flex;
    flex-direction: column;
  }

  .c-form-modal > .c-form-modal__header {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    min-height: var(--c-form-modal-header-height);
    padding: var(--c-form-modal-header-padding);
    padding-inline-end: 40px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    flex-shrink: 0;
  }

  .c-form-modal .el-dialog__title {
    font-size: 15px;
    font-weight: 600;
  }

  .c-form-modal .el-dialog__headerbtn {
    height: var(--c-form-modal-header-height);
  }

  .c-form-modal > .c-form-modal__body {
    min-height: 0;
    padding: var(--c-form-modal-body-padding);
    overflow: auto;
  }

  .c-form-modal > .c-form-modal__footer {
    padding: var(--c-form-modal-footer-padding);
    border-top: 1px solid var(--el-border-color-lighter);
    background: var(--el-fill-color-lighter);
    flex-shrink: 0;
  }
</style>
