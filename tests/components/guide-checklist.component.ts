import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import C_Guide from '../../src/components/C_Guide/index.vue'
import type { GuideStep } from '../../src/components/C_Guide/types'

const steps: GuideStep[] = [
  {
    id: 'open',
    popover: { title: 'Open the plan', description: 'Find the plan' },
  },
  {
    id: 'find',
    action: 'found',
    popover: { title: 'Find a record', description: 'Run the query' },
  },
  {
    id: 'save',
    action: 'saved',
    popover: { title: 'Save changes', description: 'Save the record' },
  },
]

test('the checklist resumes a named step and only the matching business operation advances it', async () => {
  const wrapper = mount(C_Guide, {
    props: { steps, animate: false, checklist: { completedIds: ['open'] } },
    attachTo: document.body,
  })
  const driverTitle = () =>
    document.querySelector('.driver-popover-title')?.textContent
  const nextButton = () =>
    document.querySelector<HTMLButtonElement>('.driver-popover-next-btn')
  const [open, find] = wrapper.findAll('li button')
  expect(open?.text()).toContain('已完成')
  expect(wrapper.get('[role="status"]').text()).toBe('已完成 1 / 3 项')
  await find?.trigger('click')
  await vi.waitFor(() => expect(driverTitle()).toBe('Find a record'))
  expect(nextButton()?.disabled).toBe(true)
  nextButton()?.click()
  expect(driverTitle()).toBe('Find a record')
  expect(wrapper.vm.completeAction('saved')).toBe(false)
  expect(wrapper.vm.completeAction('found')).toBe(true)
  await flushPromises()
  expect(driverTitle()).toBe('Save changes')
  expect(wrapper.vm.completeAction('found')).toBe(false)
  expect(wrapper.vm.completeAction('saved')).toBe(true)
  await flushPromises()
  expect(wrapper.emitted('complete')).toHaveLength(1)
  expect(wrapper.vm.completeAction('saved')).toBe(false)
  await wrapper.setProps({
    checklist: { completedIds: ['open', 'find', 'save'] },
  })
  expect(wrapper.get('[role="status"]').text()).toBe('已完成 3 / 3 项')
})

test('changing the persistence scope disarms the previous guide', async () => {
  const wrapper = mount(C_Guide, {
    props: {
      steps,
      animate: false,
      persistence: { enabled: true, keyPrefix: 'guide-old' },
    },
    attachTo: document.body,
  })
  try {
    await wrapper.vm.startGuide(true, 'save')
    await vi.waitFor(() =>
      expect(document.querySelector('.driver-popover-title')?.textContent).toBe(
        'Save changes'
      )
    )
    await wrapper.setProps({
      persistence: { enabled: true, keyPrefix: 'guide-new' },
    })
    expect(wrapper.vm.completeAction('saved')).toBe(false)
    expect(wrapper.emitted('complete')).toBeUndefined()
    expect(localStorage.getItem('guide-new_completed')).toBeNull()
    expect(document.querySelector('.driver-popover')).toBeNull()
  } finally {
    wrapper.unmount()
    localStorage.removeItem('guide-old_completed')
    localStorage.removeItem('guide-new_completed')
  }
})

test('a second guide keeps the document state after the previous instance stops', async () => {
  const openGuide = (title: string) =>
    mount(C_Guide, {
      props: {
        steps: [{ popover: { title, description: title } }],
        animate: false,
      },
      attachTo: document.body,
    })
  const first = openGuide('First')
  const second = openGuide('Second')
  try {
    await first.vm.startGuide(true)
    await second.vm.startGuide(true)
    await vi.waitFor(() =>
      expect(document.querySelector('.driver-popover-title')?.textContent).toBe(
        'Second'
      )
    )
    first.vm.stopGuide()
    expect(document.querySelectorAll('.driver-popover')).toHaveLength(1)
    expect(document.body.classList.contains('driver-active')).toBe(true)
    second.vm.stopGuide()
    expect(document.body.classList.contains('driver-active')).toBe(false)
  } finally {
    first.unmount()
    second.unmount()
  }
})
