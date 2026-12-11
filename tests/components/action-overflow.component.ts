import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { ElDropdown } from 'element-plus'
import { expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import ActionMenu from '../../src/components/C_ActionBar/ActionMenu.vue'
import C_ActionBar from '../../src/components/C_ActionBar/index.vue'
import type { ActionItem } from '../../src/components/C_ActionBar/types'

test('button directives preserve their optional value, argument and modifiers', () => {
  const binding = vi.fn()
  const wrapper = mount(C_ActionBar, {
    props: {
      actions: [
        {
          label: 'Review',
          directives: [
            [
              {
                mounted(_, directive) {
                  binding(directive.value, directive.arg, directive.modifiers)
                },
              },
              'review',
              'permission',
              { quiet: true },
            ],
          ],
        },
      ],
    },
  })
  try {
    expect(binding).toHaveBeenCalledExactlyOnceWith('review', 'permission', {
      quiet: true,
    })
  } finally {
    wrapper.unmount()
  }
})

test('the Element dropdown opens with the keyboard and runs a visible menu item', async () => {
  const onClick = vi.fn()
  const wrapper = mount(C_ActionBar, {
    attachTo: document.body,
    props: {
      actions: [
        {
          key: 'more',
          dropdown: [
            { key: 'export', label: 'Export', onClick },
            { key: 'blocked', label: 'Blocked', disabled: true },
            { key: 'hidden', label: 'Hidden', show: false },
          ],
        },
      ],
    },
  })
  try {
    const trigger = wrapper.get('button')
    const body = new DOMWrapper(document.body)
    trigger.element.focus()
    await trigger.trigger('keydown', { code: 'ArrowDown', key: 'ArrowDown' })
    await vi.waitFor(() => {
      expect(trigger.attributes('aria-expanded')).toBe('true')
      expect(body.findAll('[role="menuitem"]')).toHaveLength(2)
    })
    const [visible, disabled] = body.findAll('[role="menuitem"]')
    expect(visible.text()).toBe('Export')
    expect(disabled.attributes('aria-disabled')).toBe('true')
    await visible.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()
    expect(wrapper.emitted('dropdown-click')).toHaveLength(1)
  } finally {
    wrapper.unmount()
  }
})

test('only marked simple actions move into the overflow menu and keep their original execution lock', async () => {
  const callbacks = new Set<() => void>()
  class ControlledObserver {
    constructor(private readonly callback: () => void) {}
    observe() {
      callbacks.add(this.callback)
    }
    disconnect() {
      callbacks.delete(this.callback)
    }
  }
  vi.stubGlobal('ResizeObserver', ControlledObserver)
  const rect = HTMLElement.prototype.getBoundingClientRect
  let width = 750
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.classList.contains('c-action-bar'))
        return new DOMRect(0, 0, width, 40)
      return rect.call(this)
    }
  )

  let finish: (() => void) | undefined
  const onExport = vi.fn(
    () =>
      new Promise<void>(resolve => {
        finish = resolve
      })
  )
  const actions: ActionItem[] = [
    { key: 'save' },
    { key: 'export', group: 'right', overflow: true, onClick: onExport },
    { key: 'print', overflow: true, tooltip: 'Print the current page' },
  ]
  const wrapper = mount(C_ActionBar, {
    props: { actions, config: { overflowAt: 460 } },
  })
  const resize = async (value: number) => {
    width = value
    callbacks.forEach(callback => callback())
    await nextTick()
  }

  try {
    await vi.waitFor(() => expect(callbacks.size).toBe(1))
    expect(wrapper.find('.actions-overflow').exists()).toBe(false)
    expect(wrapper.text()).toContain('导出')
    await resize(310)
    expect(wrapper.text()).toContain('打印')
    expect(wrapper.text()).not.toContain('导出')
    const dropdown = wrapper.getComponent(ElDropdown)
    const [entry] = wrapper.getComponent(ActionMenu).props('options') ?? []
    expect(entry?.label).toBe('导出')
    dropdown.vm.$emit('command', entry?.key, entry)
    dropdown.vm.$emit('command', entry?.key, entry)
    await nextTick()
    expect(onExport).toHaveBeenCalledTimes(1)
    await resize(750)
    expect(wrapper.find('.actions-overflow').exists()).toBe(false)
    const exportButton = wrapper
      .findAll('button')
      .find(button => button.text() === '导出')
    expect(exportButton?.attributes('disabled')).toBeDefined()
    finish?.()
    await flushPromises()
    expect(exportButton?.attributes('disabled')).toBeUndefined()
    await wrapper.setProps({ config: {} })
    expect(callbacks.size).toBe(0)
    expect(wrapper.text()).toContain('导出')
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
  expect(callbacks.size).toBe(0)
})
