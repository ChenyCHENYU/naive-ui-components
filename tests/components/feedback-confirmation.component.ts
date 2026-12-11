import { mount } from '@vue/test-utils'
import { ElDialog } from 'element-plus'
import { defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { useComponentFeedback } from '../../src/adapters/element-plus/feedback'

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
  const neighbor = ref(false)
  const Host = defineComponent({
    setup: () => () => [
      h(
        'button',
        {
          onClick: () => {
            neighbor.value = true
          },
        },
        '打开独立弹窗'
      ),
      h(ElDialog, {
        modelValue: neighbor.value,
        title: '独立弹窗',
        'onUpdate:modelValue': open => {
          neighbor.value = open
        },
      }),
      showCaller.value ? h(Caller) : null,
    ],
  })
  const wrapper = mount(Host, { attachTo: document.body })
  const openNeighbor = wrapper.get('button:first-child')
  const openConfirm = wrapper
    .findAll('button')
    .find(button => button.text() === '打开确认')!
  const ownedDialog = () =>
    [...document.body.querySelectorAll('.el-dialog')].find(dialog =>
      dialog.textContent?.includes('删除记录')
    )
  await openConfirm.trigger('click')
  await vi.waitFor(() => expect(ownedDialog()).toBeDefined())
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
  await vi.waitFor(() => expect(ownedDialog()).toBeDefined())
  ownedDialog()
    ?.querySelector<HTMLButtonElement>('.el-dialog__headerbtn')
    ?.click()
  await vi.waitFor(() =>
    expect(onConfirmed.mock.calls).toEqual([[true], [false]])
  )

  await openNeighbor.trigger('click')
  await openConfirm.trigger('click')
  await vi.waitFor(() => expect(ownedDialog()).toBeDefined())
  showCaller.value = false
  await nextTick()
  await vi.waitFor(() => {
    expect(onConfirmed.mock.calls).toEqual([[true], [false], [false]])
    expect(document.body.textContent).not.toContain('删除记录')
  })
  expect(document.body.textContent).toContain('独立弹窗')
  wrapper.unmount()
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
