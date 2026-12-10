import { mount } from '@vue/test-utils'
import { NDialogProvider, useDialog } from 'naive-ui'
import { defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { useComponentFeedback } from '../../src/adapters/naive/feedback'

test('确认框外部关闭或调用方卸载都会结束等待，并只清理自身弹窗', async () => {
  const showCaller = ref(true)
  const onConfirmed = vi.fn()
  const Caller = defineComponent({
    setup() {
      const { confirm } = useComponentFeedback()
      return () =>
        h(
          'button',
          {
            onClick: async () => {
              onConfirmed(
                await confirm({ title: '删除记录', content: '确定操作？' })
              )
            },
          },
          '打开确认'
        )
    },
  })
  const Host = defineComponent({
    setup() {
      const dialog = useDialog()
      return () => [
        h('button', { onClick: () => dialog.destroyAll() }, '外部关闭'),
        h(
          'button',
          { onClick: () => dialog.info({ title: '独立弹窗' }) },
          '打开独立弹窗'
        ),
        showCaller.value ? h(Caller) : null,
      ]
    },
  })
  const wrapper = mount(NDialogProvider, {
    slots: { default: () => h(Host) },
    attachTo: document.body,
    global: { stubs: { transition: false } },
  })
  const [closeAll, openNeighbor, openConfirm] = wrapper.findAll('button')
  await openConfirm.trigger('click')
  expect(document.body.textContent).toContain('删除记录')
  const positive = [...document.body.querySelectorAll('button')].find(
    button => button.textContent?.trim() === '确定'
  )
  expect(positive).toBeDefined()
  positive?.click()
  await vi.waitFor(() => {
    expect(onConfirmed.mock.calls).toEqual([[true]])
    expect(document.body.textContent).not.toContain('删除记录')
  })

  await openConfirm.trigger('click')
  await closeAll.trigger('click')
  await vi.waitFor(() =>
    expect(onConfirmed.mock.calls).toEqual([[true], [false]])
  )

  await openNeighbor.trigger('click')
  await openConfirm.trigger('click')
  showCaller.value = false
  await nextTick()
  await vi.waitFor(() => {
    expect(onConfirmed.mock.calls).toEqual([[true], [false], [false]])
    expect(document.body.textContent).not.toContain('删除记录')
  })
  expect(document.body.textContent).toContain('独立弹窗')
})

test('调用方卸载会结束自定义确认等待并忽略之后的确认结果', async () => {
  let settle!: (confirmed: boolean) => void
  const hostConfirm = vi.fn(
    () => new Promise<boolean>(resolve => (settle = resolve))
  )
  const scope = effectScope()
  const { confirm } = scope.run(() =>
    useComponentFeedback({ confirm: hostConfirm })
  )!
  const options = { title: '删除记录', content: '确定操作？' }

  const confirmed = confirm(options)
  settle(true)
  await expect(confirmed).resolves.toBe(true)

  const onConfirmed = vi.fn()
  const pending = Promise.resolve(confirm(options)).then(value => {
    if (value) onConfirmed()
    return value
  })
  scope.stop()
  await expect(pending).resolves.toBe(false)
  settle(true)
  await nextTick()
  expect(onConfirmed).not.toHaveBeenCalled()
  await expect(confirm(options)).resolves.toBe(false)
  expect(hostConfirm).toHaveBeenCalledTimes(2)
})
