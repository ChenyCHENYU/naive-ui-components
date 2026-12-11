import { getCurrentInstance, inject, toValue, type MaybeRefOrGetter } from 'vue'
import { COMPONENT_FEEDBACK_KEY } from '../../context'
import type { ComponentFeedback } from '../../core/contracts'

/** 项目反馈优先，缺省消息沿用当前 Vue 应用的 Element Plus 上下文。 */
export function useMessageFeedback(
  local?: MaybeRefOrGetter<ComponentFeedback | undefined>
) {
  const instance = getCurrentInstance()
  const global = instance ? inject(COMPONENT_FEEDBACK_KEY, {}) : {}
  const adapter = () => toValue(local) ?? global

  function notify(
    type: 'success' | 'error' | 'warning' | 'info',
    text: string,
    cause?: unknown
  ): boolean {
    const handler = adapter()[type]
    if (handler) {
      handler(text, cause)
      return true
    }
    // Element Plus 全量注册时会提供 $message。工作流入口只读取宿主能力。
    const hostMessage = instance?.appContext.config.globalProperties.$message
    if (typeof hostMessage !== 'function') return false
    hostMessage({ type, message: text }, instance?.appContext)
    return true
  }

  return { adapter, notify }
}
