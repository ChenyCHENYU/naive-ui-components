import { nextTick } from 'vue'

interface HistoryActions {
  handleFocus: (prop: string) => void
  closeAllPanels: () => void
  selectHistoryItem: (value: string, prop: string) => void
  deleteHistoryItem: (prop: string, index: number) => void
  clearAllHistory: (prop: string) => void
}

/** 输入框和历史按钮共用一个焦点范围，普通搜索键仍交给表单。 */
export function useSearchHistoryNavigation(history: HistoryActions) {
  let restoringFocus = false

  function fieldOf(event: Event) {
    return (event.currentTarget as HTMLElement).closest(
      '.form-search-input-control'
    )
  }

  function restoreFocus(event: Event) {
    const input = fieldOf(event)?.querySelector<
      HTMLInputElement | HTMLTextAreaElement
    >('input, textarea')
    restoringFocus = true
    try {
      input?.focus({ preventScroll: true })
    } finally {
      restoringFocus = false
    }
  }

  function navigate(input: HTMLInputElement, prop: string, previous: boolean) {
    const field = input.closest('.form-search-input-control')
    const focusOption = () => {
      if (input.ownerDocument.activeElement !== input) return
      const options =
        field?.querySelectorAll<HTMLButtonElement>('.history-text')
      options?.[previous ? options.length - 1 : 0]?.focus()
    }
    if (field?.querySelector('.input-history')) focusOption()
    else {
      history.handleFocus(prop)
      void nextTick(focusOption)
    }
  }

  return {
    focus(prop: string) {
      if (!restoringFocus) history.handleFocus(prop)
    },
    focusout(event: FocusEvent) {
      if (
        !(event.relatedTarget instanceof Node) ||
        !fieldOf(event)?.contains(event.relatedTarget)
      )
        history.closeAllPanels()
    },
    keydown(event: KeyboardEvent, prop: string, hasHistory: boolean) {
      if (event.defaultPrevented || event.isComposing) return

      if (event.key === 'Escape') {
        if (!fieldOf(event)?.querySelector('.input-history')) return
        event.preventDefault()
        event.stopPropagation()
        restoreFocus(event)
        history.closeAllPanels()
      } else if (
        hasHistory &&
        event.target instanceof HTMLInputElement &&
        (event.key === 'ArrowDown' || event.key === 'ArrowUp')
      ) {
        event.preventDefault()
        event.stopPropagation()
        navigate(event.target, prop, event.key === 'ArrowUp')
      }
    },
    select(event: MouseEvent, value: string, prop: string) {
      restoreFocus(event)
      history.selectHistoryItem(value, prop)
    },
    remove(event: MouseEvent, prop: string, index: number) {
      const options =
        fieldOf(event)?.querySelectorAll<HTMLButtonElement>('.history-text')
      const next = options?.[index + 1] ?? options?.[index - 1]
      if (next) next.focus({ preventScroll: true })
      else restoreFocus(event)
      history.deleteHistoryItem(prop, index)
    },
    clear(event: MouseEvent, prop: string) {
      restoreFocus(event)
      history.clearAllHistory(prop)
    },
  }
}
