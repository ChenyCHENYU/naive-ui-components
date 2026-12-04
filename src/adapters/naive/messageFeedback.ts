import { getCurrentInstance, inject, toValue, type MaybeRefOrGetter } from 'vue'
import { useMessage } from 'naive-ui'
import { COMPONENT_FEEDBACK_KEY } from '../../context'
import type { ComponentFeedback } from '../../core/contracts'

/** Resolve notification feedback without loading the dialog or its icons. */
export function useMessageFeedback(
  local?: MaybeRefOrGetter<ComponentFeedback | undefined>
) {
  const instance = getCurrentInstance()
  const global = instance ? inject(COMPONENT_FEEDBACK_KEY, {}) : {}
  let message: ReturnType<typeof useMessage> | null = null

  if (instance) {
    try {
      message = useMessage()
    } catch {
      message = null
    }
  }

  const adapter = () => toValue(local) ?? global
  const notify = (
    type: 'success' | 'error' | 'warning' | 'info',
    text: string,
    cause?: unknown
  ) => {
    const handler = adapter()[type]
    if (handler) handler(text, cause)
    else message?.[type](text)
  }

  return { adapter, notify }
}
