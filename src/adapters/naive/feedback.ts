import {
  getCurrentInstance,
  getCurrentScope,
  nextTick,
  onScopeDispose,
  type MaybeRefOrGetter,
} from 'vue'
import { useDialog, useThemeVars } from 'naive-ui'
import { renderActionIcon } from '../../components/C_ActionBar/actionIcon'
import { useComponentLocale } from '../../composables/useComponentLocale'
import type { ComponentFeedback, ConfirmOptions } from '../../core/contracts'
import { resolvePrimaryActionColors } from '../../core/theme'
import { useMessageFeedback } from './messageFeedback'

/** Reuse Naive providers when present and safely degrade to injected/no-op feedback. */
export function useComponentFeedback(
  local?: MaybeRefOrGetter<ComponentFeedback | undefined>
): Required<ComponentFeedback> {
  const instance = getCurrentInstance()
  const theme = instance ? useThemeVars() : undefined
  const { t } = useComponentLocale()
  const { adapter, notify } = useMessageFeedback(local)
  let dialog: ReturnType<typeof useDialog> | null = null

  if (instance) {
    try {
      dialog = useDialog()
    } catch {
      dialog = null
    }
  }

  const scope = getCurrentScope()
  const pending = new Set<() => void>()
  if (scope) {
    onScopeDispose(() => {
      for (const cancel of pending) cancel()
    })
  }

  const confirm = async (options: ConfirmOptions): Promise<boolean> => {
    if (scope?.active === false) return false
    const customConfirm = adapter().confirm
    if (customConfirm) {
      if (!scope) return (await customConfirm(options)) !== false
      let cancel!: () => void
      const cancelled = new Promise<boolean>(resolve => {
        cancel = () => resolve(false)
      })
      pending.add(cancel)
      try {
        // 调用方卸载即取消等待，弹窗的关闭仍由宿主适配器管理。
        const result = await Promise.race([cancelled, customConfirm(options)])
        return scope.active && result !== false
      } finally {
        pending.delete(cancel)
      }
    }
    if (!dialog) {
      return typeof window !== 'undefined' &&
        typeof window.confirm === 'function'
        ? window.confirm(`${options.title}\n${options.content}`)
        : false
    }

    return new Promise(resolve => {
      let settled = false
      const finish = (value: boolean) => {
        if (settled) return
        settled = true
        pending.delete(cancel)
        resolve(value)
      }
      const cancel = () => {
        finish(false)
        // 当确认框和调用方同一轮卸载时，等待 Provider 注册实例再关闭。
        void nextTick(() => handle.destroy())
      }
      const method = options.type ?? 'warning'
      const colors = theme?.value
      const handle = dialog[method]({
        title: options.title,
        content: options.content,
        positiveText: options.positiveText ?? t('common.confirm'),
        negativeText: options.negativeText ?? t('common.cancel'),
        positiveButtonProps: {
          type: method === 'error' ? 'error' : 'primary',
          ...(method !== 'error' && resolvePrimaryActionColors(colors)),
          renderIcon: () => renderActionIcon('mdi:check', 14),
        },
        negativeButtonProps: {
          ghost: false,
          renderIcon: () => renderActionIcon('mdi:close', 14),
          ...(colors && {
            themeOverrides: {
              textColor: colors.textColor2,
              textColorHover: colors.textColor2,
              textColorPressed: colors.textColor2,
              textColorFocus: colors.textColor2,
              border: `1px solid ${colors.borderColor}`,
              borderHover: `1px solid ${colors.borderColor}`,
            },
          }),
        },
        onPositiveClick: () => finish(true),
        onNegativeClick: () => finish(false),
        onClose: () => finish(false),
        onEsc: () => finish(false),
        onMaskClick: () => finish(false),
        onAfterLeave: () => finish(false),
      })
      pending.add(cancel)
    })
  }

  return {
    success: text => notify('success', text),
    error: (text, cause) => notify('error', text, cause),
    warning: text => notify('warning', text),
    info: text => notify('info', text),
    confirm,
  }
}
