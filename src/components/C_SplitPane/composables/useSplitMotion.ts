import { onBeforeUnmount, onDeactivated, type Ref } from 'vue'

const paneMotion = { duration: 170, easing: 'cubic-bezier(.2, 0, .2, 1)' }

function prefersReducedMotion(element: HTMLElement) {
  return element.ownerDocument.defaultView?.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  ).matches
}

/** 管理可打断的折叠过渡，以及控件回到视口的滚动。 */
export function useSplitMotion(
  firstPanel: Ref<HTMLElement | null>,
  secondPanel: Ref<HTMLElement | null>,
  controls: Ref<HTMLElement | null>
) {
  let active: { first: Animation; second: Animation } | undefined

  function revealControls() {
    const element = controls.value
    if (!element?.parentElement?.contains(element.ownerDocument.activeElement))
      return
    element.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
      behavior: prefersReducedMotion(element) ? 'instant' : 'smooth',
    })
  }

  function stopMotion() {
    const animation = active
    active = undefined
    if (!animation) return
    for (const pane of [animation.first, animation.second]) {
      // 动画被新操作接管时，浏览器会拒绝旧动画的完成 Promise。
      void pane.finished.catch(() => undefined)
      pane.cancel()
    }
  }

  function interruptMotion() {
    const first = firstPanel.value
    if (!active || !first) return
    const view = first.ownerDocument.defaultView
    const visibleSize = Number(view?.getComputedStyle(first).flexGrow)
    stopMotion()
    if (Number.isFinite(visibleSize)) return visibleSize
  }

  // 反向操作接着当前画面过渡。尺寸、事件和受控值仍由分栏状态管理。
  function animatePanes(previous: number, next: number) {
    const first = firstPanel.value
    const second = secondPanel.value
    const from = interruptMotion() ?? previous
    if (!first?.animate || !second?.animate || prefersReducedMotion(first))
      return false

    const animation = {
      first: first.animate({ flexGrow: [from, next] }, paneMotion),
      second: second.animate(
        { flexGrow: [100 - from, 100 - next] },
        paneMotion
      ),
    }
    active = animation
    animation.first.onfinish = () => {
      if (active !== animation) return
      active = undefined
      revealControls()
    }
    return true
  }

  onDeactivated(stopMotion)
  onBeforeUnmount(stopMotion)

  return { animatePanes, interruptMotion, revealControls, stopMotion }
}
