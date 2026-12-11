import { ElButton, ElDialog } from 'element-plus'
import { h, render, type AppContext } from 'vue'
import type { ConfirmOptions } from '../../core/contracts'

/** 挂载独立确认框并返回仅清理本次调用的关闭函数。 */
export function openDialog(
  options: ConfirmOptions,
  labels: { confirm: string; cancel: string },
  context: AppContext,
  onResult: (accepted: boolean) => void
) {
  const container = document.createElement('div')
  document.body.append(container)
  let closed = false
  const close = (accepted = false) => {
    if (closed) return
    closed = true
    onResult(accepted)
    // 清理当前调用创建的弹窗，保留应用内其它弹窗及焦点管理。
    queueMicrotask(() => {
      render(null, container)
      container.remove()
    })
  }
  const dialog = h(
    ElDialog,
    {
      modelValue: true,
      title: options.title,
      width: 'min(440px, calc(100% - 32px))',
      alignCenter: true,
      beforeClose: () => close(),
      'onUpdate:modelValue': (open: boolean) => {
        if (!open) close()
      },
    },
    {
      default: () => options.content,
      footer: () => [
        h(ElButton, { onClick: () => close() }, () => labels.cancel),
        h(
          ElButton,
          {
            type: options.type === 'error' ? 'danger' : 'primary',
            onClick: () => close(true),
          },
          () => labels.confirm
        ),
      ],
    }
  )
  dialog.appContext = context
  try {
    render(dialog, container)
  } catch (error) {
    close()
    throw error
  }
  return () => close()
}
