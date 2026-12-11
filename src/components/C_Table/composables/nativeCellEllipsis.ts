import {
  cloneVNode,
  defineComponent,
  h,
  isVNode,
  ref,
  type PropType,
  type VNode,
  type VNodeChild,
} from 'vue'
import { ElTooltip } from 'element-plus'

const OverflowHint = defineComponent({
  name: 'TableOverflowHint',
  props: {
    cell: { type: Object as PropType<VNode>, required: true },
    text: { type: String, required: true },
  },
  setup(props) {
    const visible = ref(false)
    let hovered = false
    let focused = false
    const update = (event: Event) => {
      const element = event.currentTarget as HTMLElement
      visible.value =
        (hovered || focused) && element.scrollWidth > element.clientWidth
    }
    const triggerEvents = {
      onMouseenterCapture: (event: Event) => {
        hovered = true
        update(event)
      },
      onMouseleaveCapture: (event: Event) => {
        hovered = false
        update(event)
      },
      onFocusCapture: (event: Event) => {
        focused = true
        update(event)
      },
      onBlurCapture: (event: Event) => {
        focused = false
        update(event)
      },
    }
    return () =>
      h(
        ElTooltip,
        { visible: visible.value, content: props.text, persistent: false },
        {
          default: () => cloneVNode(props.cell, triggerEvents, true),
        }
      )
  },
})

/** Tooltip only measures interactive native content on hover or focus. */
export function nativeCellEllipsis(cell: VNodeChild): VNodeChild {
  if (
    !isVNode(cell) ||
    (cell.type !== 'button' && cell.type !== 'a') ||
    typeof cell.children !== 'string' ||
    !cell.children
  )
    return cell
  return h(OverflowHint, { cell, text: cell.children })
}
