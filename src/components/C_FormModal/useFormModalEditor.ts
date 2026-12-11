import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import { useMessageFeedback } from '../../adapters/element-plus/messageFeedback'
import { useActionTask } from '../../composables/useActionTask'
import { useComponentLocale } from '../../composables/useComponentLocale'
import { notifyObserver } from '../../core/observer'
import { cloneData } from '../../utils/data'
import type { FormModalEditor, FormModalMode } from './types'

/** 保存回调返回 false 或抛出错误时保留当前草稿。 */
export function useFormModalEditor<T extends object>(
  save: (
    draft: T,
    mode: FormModalMode
  ) => void | boolean | Promise<void | boolean>
) {
  const { notify } = useMessageFeedback()
  const { t } = useComponentLocale()
  const tasks = useActionTask<number>()
  const session = ref(0)
  const visible = ref(false)
  const model = shallowRef<T | null>(null) as FormModalEditor<T>['model']
  const mode = ref<FormModalMode>('edit')
  const title = ref('')
  const loading = computed(() => tasks.isRunning(session.value))

  function setModel(draft: T) {
    model.value = cloneData(draft)
  }

  function close() {
    visible.value = false
    model.value = null
  }

  /** 即使弹窗当前可见，打开另一条记录也会开始新会话。 */
  function open(draft: T, heading: string, nextMode: FormModalMode = 'edit') {
    setModel(draft)
    title.value = heading
    mode.value = nextMode
    session.value++
    visible.value = true
  }

  async function submit(draft = model.value ?? undefined): Promise<boolean> {
    if (!visible.value || !draft) return false
    const key = session.value
    const current = () => visible.value && session.value === key
    const result = await tasks.run(key, async () => {
      try {
        if ((await save(cloneData(draft), mode.value)) === false || !current())
          return false
        close()
        return true
      } catch (error) {
        if (current()) {
          const message =
            error instanceof Error ? error.message : t('formModal.saveFailed')
          notifyObserver(() => notify('warning', message))
        }
        return false
      }
    })
    return result.executed && result.value
  }

  if (getCurrentScope()) onScopeDispose(close)
  const editor: FormModalEditor<T> = {
    visible,
    model,
    mode,
    title,
    loading,
    sessionKey: computed(() => session.value),
    setModel,
    close,
    submit,
  }
  return { editor, open }
}
