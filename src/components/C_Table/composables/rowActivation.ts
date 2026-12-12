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

/** 嵌套编辑器拥有自身点击；弹窗等行外可聚焦祖先不影响行操作。 */
export function isRowClick(event: MouseEvent) {
  if (event.defaultPrevented) return false
  const row = event.currentTarget as HTMLElement
  const target = event.target as Element | null
  const control = target?.closest?.(interactive)
  return !control || control === row || !row.contains(control)
}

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
        if (isRowClick(event)) activate()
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
