import { ElMenuItem, ElMenuItemGroup, ElSubMenu } from 'element-plus'
import { Icon } from '@iconify/vue'
import { h, type HTMLAttributes, type VNodeChild, type VNode } from 'vue'
import type { MenuDropdownOptions, MenuKey, MenuOption } from './types'

/** Encode native menu indices without merging numeric and string keys. */
export function menuIndex(key: MenuKey) {
  return JSON.stringify(key)
}

function content(
  value: MenuOption['label'] | MenuOption['extra'],
  item: MenuOption
) {
  return typeof value === 'function' ? value(item) : value
}

interface MenuNodesOptions {
  options: MenuOption[]
  iconSize: number
  dropdown?: MenuDropdownOptions
  getNodeProps: (
    item: MenuOption
  ) => Pick<HTMLAttributes, 'onPointerenter' | 'onFocusin'>
}

/** Build native menu nodes directly so Element can measure each menu item. */
export function renderMenuNodes(props: MenuNodesOptions) {
  function title(item: MenuOption): VNodeChild[] {
    const { icon } = item
    return [
      icon &&
        h(
          'span',
          {
            class: 'c-menu-icon',
            style: { fontSize: `${props.iconSize}px` },
            'aria-hidden': 'true',
          },
          [typeof icon === 'string' ? h(Icon, { icon }) : icon()]
        ),
      h('span', { class: 'c-menu-label' }, [content(item.label, item)]),
      item.extra &&
        h('span', { class: 'c-menu-extra' }, [content(item.extra, item)]),
    ]
  }

  function render(items: MenuOption[], parent = '', locked = false): VNode[] {
    return items.flatMap((item, position) => {
      if (item.show === false) return []
      const key =
        item.key === undefined ? `${parent}#${position}` : menuIndex(item.key)
      if (item.type === 'divider')
        return [h('li', { key, class: 'c-menu-divider', role: 'separator' })]
      const disabled = locked || item.disabled
      const { onClick, ...itemAttrs } = item.props ?? {}
      const attrs = { ...itemAttrs, key, disabled, 'data-c-menu-node': key }
      if (item.type === 'group')
        return [
          h(ElMenuItemGroup, attrs, {
            title: () => title(item),
            default: () => render(item.children ?? [], key, disabled),
          }),
        ]
      if (item.children?.length)
        return [
          h(
            ElSubMenu,
            {
              ...attrs,
              index: key,
              teleported: props.dropdown?.teleported,
              popperClass: props.dropdown?.popperClass,
              popperOffset: props.dropdown?.popperOffset,
              showTimeout: props.dropdown?.showDelay,
              hideTimeout: props.dropdown?.hideDelay,
            },
            {
              title: () => title(item),
              default: () => render(item.children ?? [], key, disabled),
            }
          ),
        ]
      return [
        h(
          ElMenuItem,
          {
            ...attrs,
            ...(disabled ? {} : props.getNodeProps(item)),
            index: key,
          },
          {
            default: () =>
              onClick
                ? h('span', { class: 'c-menu-content', onClick }, title(item))
                : title(item),
          }
        ),
      ]
    })
  }
  return render(props.options)
}
