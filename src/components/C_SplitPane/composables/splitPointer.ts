import type { SplitDirection } from '../types'

interface SplitPointerOptions {
  direction: SplitDirection
  onStart: () => void
  onDelta: (delta: number) => void
  onEnd: (dragged: boolean) => void
}

const activeGestures = new WeakMap<Document, () => void>()
const DRAG_THRESHOLD = 3

function captureBodyStyles(document: Document, direction: SplitDirection) {
  const { style } = document.body
  const cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize'
  const entries = ['cursor', 'user-select'].map(name => ({
    name,
    value: style.getPropertyValue(name),
    priority: style.getPropertyPriority(name),
    owned: name === 'cursor' ? cursor : 'none',
  }))
  for (const entry of entries) style.setProperty(entry.name, entry.owned)
  return () => {
    for (const entry of entries) {
      // 宿主在拖动期间写入的样式由宿主管理。
      if (style.getPropertyValue(entry.name) !== entry.owned) continue
      if (entry.value)
        style.setProperty(entry.name, entry.value, entry.priority)
      else style.removeProperty(entry.name)
    }
  }
}

/** 按下只聚焦，跨过阈值后开始拖动，每帧最多应用一次尺寸。 */
export function startSplitPointer(
  event: PointerEvent,
  options: SplitPointerOptions
) {
  const target = event.currentTarget as HTMLElement
  const document = target.ownerDocument
  const ownerWindow = document.defaultView
  if (!ownerWindow) return
  const view = ownerWindow

  const coordinate = options.direction === 'horizontal' ? 'clientX' : 'clientY'
  const start = event[coordinate]
  const id = event.pointerId
  let active = true
  let dragged = false
  let delta = 0
  let paintedDelta: number | undefined
  let frame: number | undefined
  let restore: (() => void) | undefined
  activeGestures.get(document)?.()
  event.preventDefault()
  event.stopPropagation()
  target.focus({ preventScroll: true })

  function track(next: PointerEvent) {
    delta = next[coordinate] - start
    if (!dragged && Math.abs(delta) >= DRAG_THRESHOLD) {
      dragged = true
      restore = captureBodyStyles(document, options.direction)
      options.onStart()
    }
  }

  function move(next: PointerEvent) {
    if (next.pointerId !== id) return
    track(next)
    if (!dragged || !active) return
    if (next.cancelable) next.preventDefault()
    if (frame !== undefined) return
    frame = view.requestAnimationFrame(() => {
      frame = undefined
      paintedDelta = delta
      options.onDelta(delta)
    })
  }

  function finish(released: boolean) {
    if (!active) return
    active = false
    if (frame !== undefined) view.cancelAnimationFrame(frame)
    restore?.()
    document.removeEventListener('pointermove', move, true)
    document.removeEventListener('pointerup', end, true)
    document.removeEventListener('pointercancel', end, true)
    document.removeEventListener('visibilitychange', onVisibility)
    view.removeEventListener('blur', cancel)
    if (activeGestures.get(document) === cancel) activeGestures.delete(document)
    if (released && dragged && delta !== paintedDelta) options.onDelta(delta)
    options.onEnd(dragged)
  }

  function end(next: PointerEvent) {
    if (!active || next.pointerId !== id) return
    const released = next.type === 'pointerup'
    if (released) track(next)
    finish(released)
  }

  const cancel = () => finish(false)
  const onVisibility = () => {
    if (document.hidden) cancel()
  }
  // 捕获阶段确保表格或编辑器阻止冒泡时仍能完成拖动。
  document.addEventListener('pointermove', move, {
    capture: true,
    passive: false,
  })
  document.addEventListener('pointerup', end, true)
  document.addEventListener('pointercancel', end, true)
  document.addEventListener('visibilitychange', onVisibility)
  view.addEventListener('blur', cancel)
  activeGestures.set(document, cancel)
  return cancel
}
