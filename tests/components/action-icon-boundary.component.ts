import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import C_ActionBar from '../../src/components/C_ActionBar/index.vue'

test('built-in icons render immediately and a custom icon preserves the focus and size on its button', async () => {
  const save = vi.fn()
  const wrapper = mount(C_ActionBar, {
    attachTo: document.body,
    props: {
      actions: [
        { key: 'save', onClick: save },
        { key: 'home', label: 'Home', icon: 'mdi:home-outline' },
      ],
    },
  })
  const [preset, custom] = wrapper.findAll('button')
  expect(preset.get('svg').attributes('aria-hidden')).toBe('true')
  expect(preset.find('.c-icon').exists()).toBe(false)
  expect(custom.get('svg').attributes('width')).toBe('14')
  const trigger = custom.element
  trigger.focus()
  await preset.trigger('click')
  expect(save).toHaveBeenCalledOnce()

  await vi.dynamicImportSettled()
  await flushPromises()
  const icon = custom.get('.c-icon')
  expect(icon.attributes('aria-label')).toBe('mdi:home-outline')
  expect(icon.attributes('aria-hidden')).toBe('true')
  expect(icon.element.getAttribute('style')).toContain('width: 14px')
  expect(wrapper.findAll('button')[1].element).toBe(trigger)
  expect(document.activeElement).toBe(trigger)
})
