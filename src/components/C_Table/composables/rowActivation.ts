import { mergeProps, type HTMLAttributes } from 'vue'

const interactive = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  'label',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="link"]',
  '[aria-haspopup]',
].join(',')

/** 活动行与勾选独立，单元格内的交互元素保留自己的操作。 */
export function withRowActivation(
  rowProps: HTMLAttributes | undefined,
  selected: boolean,
  activate: () => void
) {
  if (
    rowProps?.['aria-disabled'] === true ||
    rowProps?.['aria-disabled'] === 'true'
  )
    return rowProps

  return mergeProps(
    { ...rowProps },
    {
      'data-c-table-activatable': '',
      'aria-selected': selected,
      tabindex: rowProps?.tabindex ?? 0,
      onClick(event: MouseEvent) {
        if (event.defaultPrevented) return
        // 可聚焦的行自身也匹配 tabindex，只拦行内控件。
        const target = event.target as HTMLElement | null
        const control = target?.closest?.(interactive)
        if (!control || control === event.currentTarget) activate()
      },
      onKeydown(event: KeyboardEvent) {
        if (
          event.defaultPrevented ||
          event.target !== event.currentTarget ||
          (event.key !== 'Enter' && event.key !== ' ')
        )
          return
        event.preventDefault()
        if (!event.repeat) activate()
      },
    }
  )
}
