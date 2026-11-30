import { flushPromises, mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import Draggable from '../../src/components/C_Draggable/index.vue'

function press(
  element: Element,
  key: string,
  modifiers: KeyboardEventInit = { altKey: true }
) {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key,
    ...modifiers,
  })
  element.dispatchEvent(event)
  return event
}

test.each([true, false])(
  'keyboard moves retain focus and report the accepted position with stable keys=%s',
  async keyed => {
    const rows = ref(
      ['甲', '乙', '丙'].map(title => ({
        title,
        id: keyed ? title : undefined,
      }))
    )
    const wrapper = mount(
      defineComponent(
        () => () =>
          h(Draggable<(typeof rows.value)[number]>, {
            modelValue: rows.value,
            'onUpdate:modelValue': value => (rows.value = value),
          })
      ),
      { attachTo: document.body }
    )
    const draggable = wrapper.getComponent(Draggable)
    const list = wrapper.get('[role="list"]')
    const items = () => list.findAll<HTMLElement>('[role="listitem"]')
    const first = items()[0]
    const description = first.attributes('aria-describedby') ?? ''
    expect(document.getElementById(description)?.textContent).toContain('Alt')
    expect(first.attributes('aria-keyshortcuts')).toBe(
      'Alt+ArrowUp Alt+ArrowDown'
    )
    first.element.focus()
    press(first.element, 'ArrowUp')
    expect(draggable.emitted('update:modelValue')).toBeUndefined()

    expect(press(first.element, 'ArrowDown').defaultPrevented).toBe(true)
    await flushPromises()
    expect(rows.value.map(row => row.title)).toEqual(['乙', '甲', '丙'])
    expect(document.activeElement).toBe(items()[1].element)
    expect(wrapper.get('[role="status"]').text()).toContain('第 2 项')
    expect(draggable.emitted('list-change')).toEqual([[rows.value]])
    expect(draggable.emitted('drag-start')).toBeUndefined()
    expect(draggable.emitted('drag-end')).toBeUndefined()

    press(items()[1].element, 'ArrowDown')
    await flushPromises()
    expect(rows.value.map(row => row.title)).toEqual(['乙', '丙', '甲'])
    expect(document.activeElement).toBe(items()[2].element)
    press(items()[2].element, 'ArrowDown')
    await flushPromises()
    expect(draggable.emitted('update:modelValue')).toHaveLength(2)
  }
)

test.each([{ disabled: true }, { sort: false }])(
  'locked lists expose no keyboard shortcut and ignore simulated moves (%j)',
  async state => {
    const wrapper = mount(Draggable, {
      props: { modelValue: [{ id: 1 }, { id: 2 }], ...state },
    })
    const first = wrapper.get('[role="listitem"]')
    expect(first.attributes('tabindex')).toBeUndefined()
    expect(first.attributes('aria-keyshortcuts')).toBeUndefined()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(press(first.element, 'ArrowDown').defaultPrevented).toBe(false)
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  }
)

test('custom-slot inputs keep their own keys and a rejected move leaves focus in place', async () => {
  const rows = [
    { id: 1, title: 'A' },
    { id: 2, title: 'B' },
  ]
  const wrapper = mount(Draggable, {
    props: { modelValue: rows },
    slots: { default: () => h('input', { 'aria-label': 'Edit label' }) },
    attachTo: document.body,
  })
  const first = wrapper.get<HTMLElement>('[role="listitem"]')
  const input = first.get('input').element
  input.focus()
  expect(press(input, 'ArrowDown').defaultPrevented).toBe(false)
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()

  first.element.focus()
  expect(
    press(first.element, 'ArrowDown', { altKey: false }).defaultPrevented
  ).toBe(false)
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  press(first.element, 'ArrowDown')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([[[rows[1], rows[0]]]])
  expect(document.activeElement).toBe(first.element)
  expect(wrapper.get('[role="status"]').text()).toBe('')
})
