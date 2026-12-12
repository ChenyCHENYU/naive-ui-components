import type { DirectiveBinding } from 'vue'
import type { ContextMenuProps } from './types'

const inset = 8
const gap = 4

/** 根菜单和子菜单共用的视口留白，避免贴边或越界。 */
export function fitMenuAxis(start: number, size: number, viewport: number) {
  return Math.max(inset, Math.min(start, viewport - inset - size))
}

/** 按实际菜单尺寸保留首选方向。触到视口边缘时，选空间较大的一侧并避开底边。 */
function place(
  panel: HTMLElement,
  { value }: DirectiveBinding<ContextMenuProps['subMenuPlacement']>
) {
  const anchor = panel.parentElement
  if (!anchor) return
  const row = anchor.getBoundingClientRect()
  const { width, height } = panel.getBoundingClientRect()
  const leftSpace = row.left - inset - gap
  const rightSpace = window.innerWidth - inset - row.right - gap
  const preferLeft = value === 'left'
  const left = preferLeft
    ? leftSpace >= width || leftSpace >= rightSpace
    : rightSpace < width && leftSpace > rightSpace
  panel.dataset.side = left ? 'left' : 'right'
  const x = left ? row.left - width - gap : row.right + gap
  const y = row.top - 6
  panel.style.left = `${fitMenuAxis(x, width, window.innerWidth) - row.left}px`
  panel.style.top = `${fitMenuAxis(y, height, window.innerHeight) - row.top}px`
}

export const vPlaceSubmenu = { mounted: place, updated: place }
