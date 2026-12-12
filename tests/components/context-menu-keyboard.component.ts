import { DOMWrapper, mount } from '@vue/test-utils'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import ContextMenu from '../../src/components/C_ContextMenu/index.vue'
import type { ContextMenuItem } from '../../src/components/C_ContextMenu/types'

const body = () => new DOMWrapper(document.body)
function item(label: string) {
  const result = body()
    .findAll('[role="menuitem"]')
    .find(node => node.find('.c-context-menu__label').text() === label)
  if (!result) throw new Error(`Missing menu item: ${label}`)
  return result
}
const focusedLabel = () =>
  document.activeElement?.querySelector('.c-context-menu__label')?.textContent

async function open(items: ContextMenuItem[]) {
  document.elementsFromPoint = () => []
  const wrapper = mount(ContextMenu, {
    attachTo: document.body,
    props: { items },
  })
  wrapper.vm.open(10, 10)
  await nextTick()
  return wrapper
}

const nestedItems: ContextMenuItem[] = [
  {
    key: 'parent',
    label: 'Parent',
    children: [
      { key: 'first', label: 'First' },
      { key: 'disabled', label: 'Disabled', disabled: true },
      { key: 'hidden', label: 'Hidden', hidden: true },
      { key: 'last', label: 'Last' },
    ],
  },
  { key: 'peer', label: 'Peer' },
]

test('closing a reopened menu restores the new trigger', async () => {
  const first = document.createElement('button')
  const second = document.createElement('button')
  document.body.append(first, second)
  first.focus()
  const wrapper = await open([{ key: 'open', label: 'Open' }])
  try {
    wrapper.vm.close()
    second.focus()
    wrapper.vm.open(30, 30)
    await nextTick()
    expect(focusedLabel()).toBe('Open')
    wrapper.vm.close()
    await nextTick()
    expect(document.activeElement).toBe(second)
  } finally {
    wrapper.unmount()
    first.remove()
    second.remove()
  }
})

test('a cached page leaves no teleported menu or overlay behind', async () => {
  document.elementsFromPoint = () => []
  const active = ref(true)
  const OtherPage = defineComponent(() => () => h('div', 'Other page'))
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(KeepAlive, null, () =>
          active.value
            ? h(ContextMenu, { items: [{ key: 'one', label: 'One' }] })
            : h(OtherPage)
        )
    ),
    { attachTo: document.body }
  )
  try {
    const menu = wrapper.getComponent(ContextMenu)
    menu.vm.open(10, 10)
    await nextTick()
    expect(document.querySelector('.c-context-menu-overlay')).not.toBeNull()
    active.value = false
    await nextTick()
    expect(document.querySelector('.c-context-menu-overlay')).toBeNull()
    menu.vm.open(10, 10)
    await nextTick()
    expect(document.querySelector('.c-context-menu-overlay')).toBeNull()
    active.value = true
    await nextTick()
    menu.vm.open(10, 10)
    await nextTick()
    expect(document.querySelector('.c-context-menu-overlay')).not.toBeNull()
  } finally {
    wrapper.unmount()
  }
})

test('leaving a cached page invalidates focus scheduled by a recent close', async () => {
  document.elementsFromPoint = () => []
  const active = ref(true)
  const opener = document.createElement('button')
  const destination = document.createElement('button')
  document.body.append(opener, destination)
  const OtherPage = defineComponent(() => () => h('div', 'Other page'))
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(KeepAlive, null, () =>
          active.value
            ? h(ContextMenu, { items: [{ key: 'one', label: 'One' }] })
            : h(OtherPage)
        )
    ),
    { attachTo: document.body }
  )
  try {
    opener.focus()
    const menu = wrapper.getComponent(ContextMenu)
    menu.vm.open(10, 10)
    await nextTick()
    menu.vm.close()
    active.value = false
    destination.focus()
    await nextTick()
    expect(document.activeElement).toBe(destination)
  } finally {
    wrapper.unmount()
    opener.remove()
    destination.remove()
  }
})

test('nested menu vertical keys stay in the current level and skip unavailable items', async () => {
  const wrapper = await open(nestedItems)
  await item('Parent').trigger('keydown', { key: 'ArrowRight' })
  expect(focusedLabel()).toBe('First')
  await item('First').trigger('keydown', { key: 'ArrowDown' })
  expect(focusedLabel()).toBe('Last')
  await item('Last').trigger('keydown', { key: 'ArrowDown' })
  expect(focusedLabel()).toBe('First')
  await item('First').trigger('keydown', { key: 'ArrowUp' })
  expect(focusedLabel()).toBe('Last')
  await item('Last').trigger('keydown', { key: 'Home' })
  expect(focusedLabel()).toBe('First')
  await item('First').trigger('keydown', { key: 'End' })
  expect(focusedLabel()).toBe('Last')
  expect(wrapper.emitted('select')).toBeUndefined()
})

test('ArrowLeft closes only its owning submenu and returns focus to its parent', async () => {
  await open([
    {
      key: 'parent',
      label: 'Parent',
      children: [
        {
          key: 'branch',
          label: 'Branch',
          children: [{ key: 'leaf', label: 'Leaf' }],
        },
      ],
    },
  ])
  await item('Parent').trigger('keydown', { key: 'ArrowRight' })
  await item('Branch').trigger('keydown', { key: 'ArrowRight' })
  expect(focusedLabel()).toBe('Leaf')
  await item('Leaf').trigger('keydown', { key: 'ArrowLeft' })
  expect(focusedLabel()).toBe('Branch')
  expect(item('Branch').attributes('aria-expanded')).toBe('false')
  expect(item('Parent').attributes('aria-expanded')).toBe('true')
  expect(body().findAll('.c-context-menu__submenu')).toHaveLength(1)
  await item('Branch').trigger('keydown', { key: 'ArrowLeft' })
  expect(focusedLabel()).toBe('Parent')
  expect(item('Parent').attributes('aria-expanded')).toBe('false')
  expect(body().find('.c-context-menu__submenu').exists()).toBe(false)
})

test('root navigation ignores expanded descendants and reopening starts at the root', async () => {
  const wrapper = await open(nestedItems)
  await item('Parent').trigger('keydown', { key: 'ArrowRight' })
  // Repositioning an open menu must not start inside the previous submenu.
  wrapper.vm.open(20, 20)
  await nextTick()
  expect(focusedLabel()).toBe('Parent')
  expect(item('Parent').attributes('aria-expanded')).toBe('false')
  await item('Parent').trigger('keydown', { key: 'ArrowDown' })
  expect(focusedLabel()).toBe('Peer')
  await item('Peer').trigger('keydown', { key: 'Home' })
  expect(focusedLabel()).toBe('Parent')
  await item('Parent').trigger('keydown', { key: 'End' })
  expect(focusedLabel()).toBe('Peer')
})

test('tapping a branch opens it immediately and selecting a leaf fires once', async () => {
  const wrapper = await open(nestedItems)
  await item('Parent').trigger('click')
  expect(item('Parent').attributes('aria-expanded')).toBe('true')
  await item('Last').trigger('click')
  expect(wrapper.emitted('select')).toEqual([[nestedItems[0].children![3]]])
  expect(wrapper.vm.visible).toBe(false)
})

test('Tab dismisses the menu from its opener and leaves native traversal enabled', async () => {
  const opener = document.createElement('button')
  document.body.append(opener)
  opener.focus()
  const wrapper = await open(nestedItems)
  await item('Parent').trigger('keydown', { key: 'ArrowRight' })
  const event = new KeyboardEvent('keydown', {
    key: 'Tab',
    bubbles: true,
    cancelable: true,
  })
  document.activeElement!.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
  expect(document.activeElement).toBe(opener)
  expect(wrapper.vm.visible).toBe(false)
})

test('a menu containing only disabled items still takes focus and can be dismissed', async () => {
  const wrapper = await open([
    { key: 'locked', label: 'Locked', disabled: true },
  ])
  expect(document.activeElement).toBe(body().get('[role="menu"]').element)
  await body().get('[role="menu"]').trigger('keydown', { key: 'Escape' })
  expect(wrapper.vm.visible).toBe(false)
})

test.each(['left', 'right'] as const)(
  'a submenu near the %s screen edge flips inward and clears the bottom edge',
  async side => {
    const left = side === 'right' ? window.innerWidth - 190 : 10
    const top = window.innerHeight - 45
    const original = HTMLElement.prototype.getBoundingClientRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        if (this.classList.contains('c-context-menu__submenu'))
          return new DOMRect(0, 0, 180, 120)
        if (this.getAttribute('role') === 'menuitem')
          return new DOMRect(left, top, 180, 32)
        return original.call(this)
      }
    )
    const wrapper = await open(nestedItems)
    await wrapper.setProps({ subMenuPlacement: side })
    await item('Parent').trigger('click')
    const panel = body().get<HTMLElement>('.c-context-menu__submenu').element
    const x = left + parseFloat(panel.style.left)
    const y = top + parseFloat(panel.style.top)
    expect(panel.dataset.side).toBe(side === 'left' ? 'right' : 'left')
    expect(x).toBeGreaterThanOrEqual(8)
    expect(x + 180).toBeLessThanOrEqual(window.innerWidth - 8)
    expect(y + 120).toBe(window.innerHeight - 8)
  }
)

test('opening from a pointer restores its button when the browser left focus on the document', async () => {
  const trigger = document.createElement('button')
  const icon = document.createElement('span')
  trigger.append(icon)
  document.body.append(trigger)
  const wrapper = mount(ContextMenu, {
    props: { items: nestedItems },
    attachTo: document.body,
  })
  vi.spyOn(document, 'elementsFromPoint').mockReturnValue([icon, trigger])
  expect(document.activeElement).toBe(document.body)
  wrapper.vm.open(20, 20)
  await nextTick()
  await item('Parent').trigger('keydown', { key: 'Escape' })
  expect(document.activeElement).toBe(trigger)
})
