import {
  getCurrentInstance,
  getCurrentScope,
  onScopeDispose,
  type MaybeRefOrGetter,
} from 'vue'
import { useComponentLocale } from '../../composables/useComponentLocale'
import type { ComponentFeedback, ConfirmOptions } from '../../core/contracts'
import { useMessageFeedback } from './messageFeedback'

/** 反馈归属于调用方作用域。离开页面会取消等待和清理当前弹窗。 */
export function useComponentFeedback(
  local?: MaybeRefOrGetter<ComponentFeedback | undefined>
): Required<ComponentFeedback> {
  const context = getCurrentInstance()?.appContext
  const scope = getCurrentScope()
  const { t } = useComponentLocale()
  const { adapter, notify } = useMessageFeedback(local)
  const showMessage = (
    type: 'success' | 'error' | 'warning' | 'info',
    text: string,
    cause?: unknown
  ) => {
    if (
      notify(type, text, cause) ||
      !context ||
      typeof document === 'undefined'
    )
      return
    void import('element-plus/es/components/message/index.mjs').then(
      ({ ElMessage }) => {
        if (isActive()) ElMessage({ type, message: text }, context)
      },
      () => undefined
    )
  }
  const pending = new Set<() => void>()
  const isActive = () => scope?.active !== false
  if (scope) onScopeDispose(() => pending.forEach(cancel => cancel()))

  async function confirm(options: ConfirmOptions): Promise<boolean> {
    if (!isActive()) return false
    const custom = adapter().confirm
    if (!custom && (!context || typeof document === 'undefined'))
      return typeof window !== 'undefined' &&
        typeof window.confirm === 'function'
        ? window.confirm(`${options.title}\n${options.content}`)
        : false

    let dismiss: (() => void) | undefined
    let finish!: (value: boolean) => void
    const result = new Promise<boolean>(resolve => {
      finish = resolve
    })
    const cancel = () => {
      finish(false)
      dismiss?.()
    }
    pending.add(cancel)
    try {
      if (custom)
        return (
          (await Promise.race([result, custom(options)])) !== false &&
          isActive()
        )
      const { openDialog } = await import('./confirmDialog')
      if (!isActive()) return false
      dismiss = openDialog(
        options,
        {
          confirm: options.positiveText ?? t('common.confirm'),
          cancel: options.negativeText ?? t('common.cancel'),
        },
        context!,
        finish
      )
      return (await result) && isActive()
    } finally {
      pending.delete(cancel)
    }
  }

  return {
    success: text => showMessage('success', text),
    error: (text, cause) => showMessage('error', text, cause),
    warning: text => showMessage('warning', text),
    info: text => showMessage('info', text),
    confirm,
  }
}
