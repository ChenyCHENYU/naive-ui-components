import { flushPromises, mount } from '@vue/test-utils'
import { ElDropdown } from 'element-plus'
import { expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import ActionMenu from '../../src/components/C_ActionBar/ActionMenu.vue'
import C_ActionBar from '../../src/components/C_ActionBar/index.vue'

function controlClock() {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  return (milliseconds: number) => {
    now += milliseconds
  }
}

function click(button: HTMLButtonElement) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  button.dispatchEvent(event)
  return event
}

test.each(['save', 'submit', 'confirm', 'delete', 'remove'])(
  'the first %s click runs immediately and ignores repeats until 300 ms',
  async key => {
    const advance = controlClock()
    const onClick = vi.fn()
    const observer = vi.fn()
    const wrapper = mount(C_ActionBar, {
      props: {
        actions: [{ key, onClick, buttonProps: { onClick: observer } }],
      },
    })
    const { element: button } = wrapper.get('button')
    const first = click(button)
    expect(onClick).toHaveBeenCalledOnce()
    expect(observer).toHaveBeenCalledExactlyOnceWith(first)
    expect(first.defaultPrevented).toBe(false)
    await flushPromises()

    advance(299)
    expect(click(button).defaultPrevented).toBe(true)
    expect(onClick).toHaveBeenCalledOnce()
    expect(observer).toHaveBeenCalledOnce()
    expect(wrapper.emitted('action-click')).toHaveLength(1)

    advance(1)
    const next = click(button)
    expect(next.defaultPrevented).toBe(false)
    expect(onClick).toHaveBeenCalledTimes(2)
    expect(observer).toHaveBeenLastCalledWith(next)
  }
)

test.each(['view', 'refresh', 'navigation', 'autosave', 'Save'])(
  '%s keeps consecutive settled clicks when no duration is configured',
  async key => {
    controlClock()
    const onClick = vi.fn()
    const wrapper = mount(C_ActionBar, {
      props: { actions: [{ key, onClick }] },
    })
    const { element: button } = wrapper.get('button')
    click(button)
    await flushPromises()
    expect(click(button).defaultPrevented).toBe(false)
    expect(onClick).toHaveBeenCalledTimes(2)
  }
)

test.each([0, -10, NaN, Infinity])(
  'duration %s bypasses the default window and keeps the pending lock',
  async cooldownMs => {
    controlClock()
    let finish: (() => void) | undefined
    const onClick = vi.fn(
      () =>
        new Promise<void>(resolve => {
          finish = resolve
        })
    )
    const wrapper = mount(C_ActionBar, {
      props: { actions: [{ key: 'save', cooldownMs, onClick }] },
    })
    const { element: button } = wrapper.get('button')
    click(button)
    click(button)
    expect(onClick).toHaveBeenCalledOnce()
    finish?.()
    await flushPromises()

    click(button)
    expect(onClick).toHaveBeenCalledTimes(2)
    finish?.()
    await flushPromises()
  }
)

test('an explicit duration follows the stable key across groups within one toolbar', async () => {
  const advance = controlClock()
  const onClick = vi.fn()
  const action = { key: 'print', cooldownMs: 75, onClick }
  const wrapper = mount(C_ActionBar, { props: { actions: [action] } })
  click(wrapper.get('button').element)
  await flushPromises()

  const independent = vi.fn()
  const other = mount(C_ActionBar, {
    props: { actions: [{ ...action, onClick: independent }] },
  })
  click(other.get('button').element)
  expect(independent).toHaveBeenCalledOnce()

  await wrapper.setProps({
    actions: [{ ...action, group: 'right', cooldownMs: 0 }],
  })
  const movedButton = wrapper.get('.actions-right').get('button').element
  advance(74)
  expect(click(movedButton).defaultPrevented).toBe(true)
  expect(onClick).toHaveBeenCalledOnce()
  advance(1)
  click(movedButton)
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('moving an action into overflow preserves its current window', async () => {
  const advance = controlClock()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 320, 40)
  )
  const onClick = vi.fn()
  const wrapper = mount(C_ActionBar, {
    props: { actions: [{ key: 'save', overflow: true, onClick }] },
  })
  click(wrapper.get('button').element)
  await flushPromises()

  await wrapper.setProps({ config: { overflowAt: 460 } })
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(wrapper.find('.actions-overflow').exists()).toBe(true)
  const dropdown = wrapper.getComponent(ElDropdown)
  const option = wrapper.getComponent(ActionMenu).props('options')?.[0]
  expect(option?.label).toBe('保存')
  dropdown.vm.$emit('command', option?.key, option)
  expect(onClick).toHaveBeenCalledOnce()
  advance(300)
  dropdown.vm.$emit('command', option?.key, option)
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('dropdown options have independent windows and share the pending lock', async () => {
  const advance = controlClock()
  const save = vi.fn()
  let finish: (() => void) | undefined
  const confirm = vi.fn(
    () =>
      new Promise<void>(resolve => {
        finish = resolve
      })
  )
  const remove = vi.fn()
  const wrapper = mount(C_ActionBar, {
    props: {
      actions: [
        {
          key: 'more',
          dropdown: [
            { key: 'save', label: 'Save', onClick: save },
            {
              key: 'confirm',
              label: 'Confirm',
              cooldownMs: 10,
              onClick: confirm,
            },
            { key: 'remove', label: 'Remove', onClick: remove },
          ],
        },
      ],
    },
  })
  const dropdown = wrapper.getComponent(ElDropdown)
  dropdown.vm.$emit('command', 'save')
  await flushPromises()
  click(wrapper.get('button').element)
  await nextTick()
  await vi.waitFor(() =>
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('true')
  )
  dropdown.vm.$emit('command', 'save')
  dropdown.vm.$emit('command', 'confirm')
  expect(save).toHaveBeenCalledOnce()
  expect(confirm).toHaveBeenCalledOnce()

  advance(300)
  dropdown.vm.$emit('command', 'remove')
  expect(remove).not.toHaveBeenCalled()
  finish?.()
  await flushPromises()
  dropdown.vm.$emit('command', 'remove')
  expect(remove).toHaveBeenCalledOnce()
})

test.each(['throw', 'reject'] as const)(
  'a fast %s releases the window for an immediate retry',
  async failure => {
    controlClock()
    const error = new Error('save failed')
    const onClick = vi.fn().mockImplementationOnce(() => {
      if (failure === 'throw') throw error
      return Promise.reject(error)
    })
    const handleError = vi.fn()
    const wrapper = mount(C_ActionBar, {
      global: { config: { errorHandler: handleError } },
      props: { actions: [{ key: 'save', onClick }] },
    })
    const { element: button } = wrapper.get('button')
    click(button)
    await flushPromises()
    expect(wrapper.emitted('action-error')?.[0][0]).toBe(error)
    expect(handleError).toHaveBeenCalledOnce()
    expect(click(button).defaultPrevented).toBe(false)
    expect(onClick).toHaveBeenCalledTimes(2)
  }
)

test('a late rejection cannot clear the cooldown of a newly admitted retry', async () => {
  const advance = controlClock()
  let rejectFirst!: (error: Error) => void
  const first = new Promise<void>((_, reject) => {
    rejectFirst = reject
  })
  const onClick = vi.fn().mockReturnValueOnce(first)
  const wrapper = mount(C_ActionBar, {
    global: { config: { errorHandler: vi.fn() } },
    props: {
      actions: [
        {
          key: 'more',
          dropdown: [{ key: 'save', label: 'Save', onClick }],
        },
      ],
    },
  })
  const dropdown = wrapper.getComponent(ElDropdown)
  dropdown.vm.$emit('command', 'save')
  advance(301)
  rejectFirst(new Error('previous save failed'))
  // 等旧命令释放执行锁，赶在旧回调清理冷却之前开始新命令。
  await Promise.resolve()
  await Promise.resolve()
  expect(wrapper.emitted('action-error')).toBeUndefined()
  dropdown.vm.$emit('command', 'save')
  expect(onClick).toHaveBeenCalledTimes(2)
  await flushPromises()

  dropdown.vm.$emit('command', 'save')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('an action hidden before the DOM updates cannot consume its first activation', async () => {
  controlClock()
  const show = ref(true)
  const onClick = vi.fn()
  const wrapper = mount(C_ActionBar, {
    props: { actions: [{ key: 'save', show, onClick }] },
  })
  const { element: staleButton } = wrapper.get('button')
  show.value = false
  expect(click(staleButton).defaultPrevented).toBe(true)
  expect(onClick).not.toHaveBeenCalled()
  await nextTick()
  show.value = true
  await nextTick()
  expect(click(wrapper.get('button').element).defaultPrevented).toBe(false)
  expect(onClick).toHaveBeenCalledOnce()
})
