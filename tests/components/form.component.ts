/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-10-08
 * @FilePath: \naive-ui-components\tests\components\form.component.ts
 * @Description: 表单验证、重复提交、失败重试和卸载取消
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
 */
import { expect, test, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import C_Form from '../../src/components/C_Form/index.vue'
import type {
  FormRecord,
  SubmitEventPayload,
  FormSubmitContext,
  FormActionSlotProps,
} from '../../src/components/C_Form/types'

const fields = [
  { type: 'input' as const, prop: 'name', label: '姓名', required: true },
]
const button = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll('button').find(item => item.text() === text)!

test('联动必填规则同时控制必填标记和提交校验', async () => {
  const save = vi.fn()
  const wrapper = mount(C_Form<FormRecord>, {
    props: {
      options: [
        { type: 'switch', prop: 'needsReason' },
        {
          type: 'input',
          prop: 'reason',
          label: '原因',
          rulesWhen: model =>
            model.needsReason
              ? [{ required: true, message: '请填写原因' }]
              : [],
        },
      ],
      modelValue: { needsReason: true, reason: '' },
      config: { onSubmit: save, validateOnChange: false, labelWidth: 80 },
    },
  })
  await wrapper.vm.submit()
  expect(save).not.toHaveBeenCalled()
  const reason = wrapper.findAll('.c-form-field')[1]
  expect(reason.classes()).toContain('is-required')
  await vi.waitFor(() => expect(reason.text()).toContain('请填写原因'))
  await wrapper.vm.setFieldValue('needsReason', false)
  await wrapper.vm.submit()
  expect(save).toHaveBeenCalledOnce()
  expect(reason.classes()).not.toContain('is-required')
})

test('空值阻止提交，填写后重复点击只保存一次，结束后通知提交', async () => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => {
    finish = resolve
  })
  const save = vi.fn(() => pending)
  const wrapper = mount(C_Form<FormRecord>, {
    props: {
      options: fields,
      modelValue: { name: '' },
      config: { submitText: '保存', onSubmit: save },
    },
  })
  await button(wrapper, '保存').trigger('click')
  await flushPromises()
  expect(save).not.toHaveBeenCalled()
  await wrapper.get('input').setValue('Alice')
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  await button(wrapper, '保存').trigger('click')
  await flushPromises()
  expect(save).toHaveBeenCalledTimes(1)
  expect(wrapper.emitted('submit')).toBeUndefined()
  finish()
  await flushPromises()
  expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
    model: { name: 'Alice' },
  })
})

test('保存失败不发成功事件，修复后可重试', async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error('保存失败'))
    .mockResolvedValueOnce(undefined)
  const wrapper = mount(C_Form<FormRecord>, {
    props: {
      options: fields,
      modelValue: { name: 'Alice' },
      config: { submitText: '保存', onSubmit: save },
    },
  })
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  await flushPromises()
  expect(wrapper.emitted('submit')).toBeUndefined()
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2))
  await flushPromises()
  expect(wrapper.emitted('submit')).toHaveLength(1)
})

test('卸载终止保存上下文，迟到保存不能发提交通知', async () => {
  let finish!: () => void
  let signal: AbortSignal | undefined
  const save = vi.fn(
    (_data: SubmitEventPayload<FormRecord>, context?: FormSubmitContext) => {
      signal = context?.signal
      return new Promise<void>(resolve => {
        finish = resolve
      })
    }
  )
  const wrapper = mount(C_Form<FormRecord>, {
    props: {
      options: fields,
      modelValue: { name: 'Alice' },
      config: { submitText: '保存', onSubmit: save },
    },
  })
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  expect(signal?.aborted).toBe(false)
  wrapper.unmount()
  expect(signal?.aborted).toBe(true)
  finish()
  await flushPromises()
  expect(wrapper.emitted('submit')).toBeUndefined()
})

test.each(['action', 'action-extra'] as const)(
  '%s receives the complete reactive model, including a business value field',
  async slotName => {
    const wrapper = mount(C_Form<FormRecord>, {
      props: {
        options: fields,
        modelValue: { name: 'Ada', value: 'business value' },
      },
      slots: {
        [slotName]: ({ model }: FormActionSlotProps<FormRecord>) =>
          h(
            'output',
            { class: 'action-model' },
            `${model.name}:${model.value}`
          ),
      },
    })
    expect(wrapper.get('.action-model').text()).toBe('Ada:business value')
    await wrapper.get('input').setValue('Grace')
    expect(wrapper.get('.action-model').text()).toBe('Grace:business value')
    await wrapper.setProps({
      modelValue: { name: 'External', value: 'updated' },
    })
    expect(wrapper.get('.action-model').text()).toBe('External:updated')
  }
)
