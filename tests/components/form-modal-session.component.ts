import {
  DOMWrapper,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils'
import { ElButton, ElDialog, ElMessage } from 'element-plus'
import { expect, test, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, ref, shallowRef } from 'vue'
import C_ActionBar from '../../src/components/C_ActionBar/index.vue'
import C_FormModal from '../../src/components/C_FormModal/index.vue'
import { useFormModalEditor } from '../../src/components/C_FormModal/useFormModalEditor'
import type {
  FormModalAfterFormSlotProps,
  FormModalEditor,
  FormModalInstance,
  FormModalProps,
} from '../../src/components/C_FormModal/types'
import {
  COMPONENT_FEEDBACK_KEY,
  FORM_GLOBAL_CONFIG_KEY,
} from '../../src/context'

interface Draft {
  name: string
}

test('回调编辑器隔离旧保存，新的记录可以继续编辑及重试', async () => {
  const pending = deferred<boolean>()
  const save = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(false)
  const { editor, open } = useFormModalEditor<Draft>(save)
  open({ name: '原记录' }, '编辑原记录')
  const oldSave = editor.submit()
  expect(editor.loading.value).toBe(true)
  await expect(editor.submit()).resolves.toBe(false)

  open({ name: '新记录' }, '编辑新记录', 'create')
  pending.resolve(true)
  await expect(oldSave).resolves.toBe(false)
  expect(editor.visible.value).toBe(true)
  expect(editor.model.value).toEqual({ name: '新记录' })

  await expect(editor.submit()).resolves.toBe(false)
  expect(editor.visible.value).toBe(true)
  await expect(editor.submit({ name: '已修改' })).resolves.toBe(true)
  expect(save).toHaveBeenLastCalledWith({ name: '已修改' }, 'create')
  expect(editor.visible.value).toBe(false)
})

test.each([true, false])(
  '保存失败保留草稿并通知用户（自定义反馈 %s）',
  async customFeedback => {
    const warning = vi.fn()
    const failure = '保存失败，请重试'
    const Editor = defineComponent({
      setup() {
        const { editor, open } = useFormModalEditor<Draft>(() => {
          throw new Error(failure)
        })
        open({ name: '待重试' }, '编辑记录')
        return () =>
          h(
            'button',
            { onClick: () => editor.submit() },
            editor.model.value?.name
          )
      },
    })
    const wrapper = mount(Editor, {
      attachTo: document.body,
      global: {
        plugins: customFeedback ? [] : [ElMessage],
        provide: customFeedback
          ? { [COMPONENT_FEEDBACK_KEY]: { warning } }
          : {},
      },
    })

    try {
      await wrapper.get('button').trigger('click')
      await flushPromises()
      expect(wrapper.get('button').text()).toBe('待重试')
      if (customFeedback) {
        expect(warning).toHaveBeenCalledExactlyOnceWith(failure, undefined)
        expect(document.body.textContent).not.toContain(failure)
      } else {
        expect(document.body.textContent).toContain(failure)
      }
    } finally {
      wrapper.unmount()
    }
  }
)

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => {
    resolve = done
  })
  return { promise, resolve }
}

function createEditor() {
  const visible = ref(true)
  const model = ref<Draft | null>({ name: '待保存' })
  return {
    visible,
    model,
    mode: ref<'create' | 'edit'>('edit'),
    title: ref('编辑记录'),
    loading: ref(false),
    setModel: value => {
      model.value = value
    },
    close: vi.fn(() => {
      visible.value = false
      model.value = null
    }),
    submit: vi.fn<FormModalEditor<Draft>['submit']>(async () => true),
  } satisfies FormModalEditor<Draft>
}

const mountModal = (
  editor: FormModalEditor<Draft>,
  extra?: Partial<FormModalProps<Draft>>
) =>
  mount(C_FormModal<Draft>, {
    attachTo: document.body,
    props: { editor, options: [{ type: 'input', prop: 'name' }], ...extra },
  })

function button(wrapper: Pick<VueWrapper, 'getComponent'>, text: string) {
  const result = wrapper
    .getComponent(C_ActionBar)
    .findAllComponents(ElButton)
    .find(item => item.text() === text)
  if (!result) throw new Error(`缺少按钮 ${text}`)
  return result
}

interface SupplementalDraft extends Draft {
  note: string
}

const renderNoteSlot = (note: string) =>
  vi.fn(
    ({
      model,
      disabled,
      update,
    }: FormModalAfterFormSlotProps<SupplementalDraft>) =>
      h(
        'button',
        {
          id: 'supplemental-note',
          type: 'button',
          disabled,
          onClick: () => update({ note }),
        },
        model.note
      )
  )

test('扩展区和字段共享保存草稿，提交锁定与换会话拦截迟到写入', async () => {
  const saving = deferred<boolean>()
  const save = vi.fn(() => saving.promise)
  const { editor, open } = useFormModalEditor<SupplementalDraft>(save)
  open({ name: '原记录', note: '原备注' }, '原记录')
  const afterForm = renderNoteSlot('新备注')
  const wrapper = mount(C_FormModal<SupplementalDraft>, {
    attachTo: document.body,
    props: {
      editor,
      options: [
        { type: 'input', prop: 'name' },
        { type: 'hint', prop: 'note' },
      ],
      renderers: {
        hint: (_props, _field, _config, { slots }) =>
          slots?.['note-hint']?.()[0] ?? null,
      },
    },
    slots: {
      'note-hint': () => h('output', '字段自己的提示'),
      'after-form': afterForm,
    },
  })
  const body = new DOMWrapper(document.body)
  const note = () => body.get<HTMLButtonElement>('#supplemental-note')
  await flushPromises()
  expect(body.get('form output').text()).toBe('字段自己的提示')
  await body.get('input').setValue('新名称')
  await note().trigger('click')
  expect(note().text()).toBe('新备注')
  expect(editor.model.value).toEqual({ name: '新名称', note: '新备注' })
  const { update: updateOldDraft } = afterForm.mock.lastCall![0]

  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() =>
    expect(save).toHaveBeenCalledExactlyOnceWith(
      { name: '新名称', note: '新备注' },
      'edit'
    )
  )
  expect(note().element.disabled).toBe(true)
  expect(note().element.closest('[inert]')).not.toBeNull()
  updateOldDraft({ note: '保存期间迟到的备注' })
  expect(editor.model.value?.note).toBe('新备注')

  open({ name: '下一条', note: '下一条备注' }, '下一条记录')
  updateOldDraft({ note: '旧会话迟到的备注' })
  saving.resolve(true)
  await flushPromises()
  expect(editor.visible.value).toBe(true)
  expect(editor.model.value).toEqual({ name: '下一条', note: '下一条备注' })
  expect(note().element.disabled).toBe(false)
})

test('只修改扩展区也会触发丢弃确认，撤回确认后仍可编辑', async () => {
  const { editor, open } = useFormModalEditor<SupplementalDraft>(() => true)
  open({ name: '记录', note: '原备注' }, '编辑记录')
  const first = deferred<boolean>()
  const beforeClose = vi.fn(() => first.promise)
  const afterForm = renderNoteSlot('修改备注')
  const wrapper = mount(C_FormModal<SupplementalDraft>, {
    attachTo: document.body,
    props: { editor, options: [{ type: 'input', prop: 'name' }], beforeClose },
    slots: { 'after-form': afterForm },
  })
  const body = new DOMWrapper(document.body)
  const note = () => body.get<HTMLButtonElement>('#supplemental-note')
  await flushPromises()
  await note().trigger('click')
  await button(wrapper, '取消').trigger('click')
  await vi.waitFor(() => expect(beforeClose).toHaveBeenCalledOnce())
  expect(note().element.disabled).toBe(true)
  first.resolve(false)
  await flushPromises()

  expect(note().element.disabled).toBe(false)
  expect(editor.model.value).toEqual({ name: '记录', note: '修改备注' })
  afterForm.mock.lastCall![0].update({ note: '原备注' })
  await flushPromises()
  expect(note().text()).toBe('原备注')
  await button(wrapper, '取消').trigger('click')
  await flushPromises()
  expect(beforeClose).toHaveBeenCalledOnce()
  expect(editor.visible.value).toBe(false)
  open({ name: '记录', note: '原备注' }, '编辑记录')
  await flushPromises()
  await button(wrapper, '取消').trigger('click')
  await flushPromises()
  expect(beforeClose).toHaveBeenCalledOnce()
  expect(editor.visible.value).toBe(false)
})

test('缓存页离开时收起弹窗并中止确认，返回时恢复脏草稿', async () => {
  const editor = createEditor()
  const active = ref(true)
  const pending = deferred<boolean>()
  const beforeClose = vi
    .fn<NonNullable<FormModalProps<Draft>['beforeClose']>>()
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(true)
  const Screen = defineComponent(
    () => () =>
      h(C_FormModal<Draft>, {
        editor,
        beforeClose,
        options: [{ type: 'input', prop: 'name' }],
      })
  )
  const Other = defineComponent(() => () => h('div', '其他页面'))
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(KeepAlive, null, { default: () => h(active.value ? Screen : Other) })
    ),
    { attachTo: document.body }
  )
  const body = new DOMWrapper(document.body)
  await flushPromises()
  await body.get('input').setValue('已编辑')
  await button(wrapper, '取消').trigger('click')
  await flushPromises()
  expect(beforeClose).toHaveBeenCalledOnce()

  active.value = false
  await flushPromises()
  expect(wrapper.text()).toBe('其他页面')
  expect(body.find('.c-form-modal').exists()).toBe(false)
  expect(beforeClose.mock.calls[0][0].signal.aborted).toBe(true)
  pending.resolve(true)
  await flushPromises()
  expect(editor.close).not.toHaveBeenCalled()

  active.value = true
  await flushPromises()
  expect(body.get('input').element.value).toBe('已编辑')
  await button(wrapper, '取消').trigger('click')
  await flushPromises()
  expect(beforeClose).toHaveBeenCalledTimes(2)
  expect(editor.close).toHaveBeenCalledOnce()
})

test('异步校验与保存共用关闭保护，失败时保留草稿并允许重试', async () => {
  const editor = createEditor()
  const validation = deferred<void>()
  const validator = vi.fn(() => validation.promise)
  const preparing = deferred<void>()
  const onSubmit = vi.fn(() => preparing.promise)
  const saving = deferred<boolean>()
  const success = vi.fn()
  editor.submit.mockImplementation(async () => {
    editor.loading.value = true
    try {
      return await saving.promise
    } finally {
      editor.loading.value = false
    }
  })
  const wrapper = mountModal(editor)
  await wrapper.setProps({
    options: [{ type: 'input', prop: 'name', rules: [{ validator }] }],
    config: { onSubmit, submitSuccessText: '已保存', feedback: { success } },
  })
  const modal = wrapper.getComponent(ElDialog)
  const body = new DOMWrapper(document.body)
  const input = body.get('input')
  const verifyLocked = async () => {
    expect(modal.props()).toMatchObject({
      showClose: false,
      closeOnPressEscape: false,
      closeOnClickModal: false,
    })
    expect(body.find('.el-dialog__headerbtn').exists()).toBe(false)
    expect(button(wrapper, '取消').props('disabled')).toBe(true)
    await body.get('.el-overlay-dialog').trigger('click')
    await body.trigger('keydown', { key: 'Escape', code: 'Escape' })
    await button(wrapper, '取消').trigger('click')
    // 延迟到达的原生关闭事件也必须经过同一保护。
    modal.vm.$emit('update:modelValue', false)
    expect(editor.close).not.toHaveBeenCalled()
    expect(editor.visible.value).toBe(true)
  }

  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(validator).toHaveBeenCalledOnce())
  expect(editor.loading.value).toBe(false)
  expect(input.element.disabled).toBe(false)
  await verifyLocked()
  validation.resolve()
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(editor.submit).not.toHaveBeenCalled()
  expect(input.element.disabled).toBe(false)
  expect(body.get('form').attributes('inert')).toBeUndefined()
  preparing.resolve()
  await vi.waitFor(() => expect(editor.submit).toHaveBeenCalledOnce())
  expect(input.element.disabled).toBe(true)
  expect(body.get('form').element.hasAttribute('inert')).toBe(true)
  await verifyLocked()
  saving.resolve(false)
  await flushPromises()

  expect(wrapper.emitted('submit')).toEqual([
    [expect.objectContaining({ model: { name: '待保存' } }), false],
  ])
  expect(success).not.toHaveBeenCalled()
  expect(editor.model.value).toEqual({ name: '待保存' })
  expect(input.element.disabled).toBe(false)
  expect(body.get('form').attributes('inert')).toBeUndefined()
  await input.setValue('失败后重新编辑')
  expect(editor.model.value).toEqual({ name: '失败后重新编辑' })
  expect(modal.props()).toMatchObject({
    showClose: true,
    closeOnPressEscape: true,
    closeOnClickModal: true,
  })
  await body.get('.el-dialog__headerbtn').trigger('click')
  expect(editor.close).toHaveBeenCalledOnce()
  expect(wrapper.emitted('close')).toHaveLength(1)
})

test('提交前钩子等待期间修改草稿时保留新值，重试仍可转换提交值', async () => {
  const editor = createEditor()
  const preparing = deferred<void>()
  const onSubmit = vi.fn(async ({ model }: { model: Draft }) => {
    model.name = model.name.trim()
    await preparing.promise
  })
  editor.submit.mockImplementation(async () => {
    editor.close()
    return true
  })
  const wrapper = mountModal(editor)
  await wrapper.setProps({ config: { onSubmit } })
  const body = new DOMWrapper(document.body)

  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  const input = body.get('input')
  expect(input.element.disabled).toBe(false)
  await input.setValue(' 新草稿 ')
  preparing.resolve()
  await flushPromises()

  expect(editor.submit).not.toHaveBeenCalled()
  expect(editor.visible.value).toBe(true)
  expect(editor.model.value).toEqual({ name: ' 新草稿 ' })
  expect(wrapper.emitted('submit')).toBeUndefined()
  expect(body.get('[role="status"]').text()).toBe('表单已修改，请重新保存。')

  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await flushPromises()
  expect(editor.submit).toHaveBeenCalledExactlyOnceWith({ name: '新草稿' })
  expect(editor.visible.value).toBe(false)
  expect(wrapper.emitted('submit')).toEqual([
    [expect.objectContaining({ model: { name: '新草稿' } }), true],
  ])
})

test('编辑器保存成功并先自行关闭时，通知结果并使用全局表单反馈', async () => {
  const editor = createEditor()
  const success = vi.fn()
  editor.submit.mockImplementation(async () => {
    editor.close()
    return true
  })
  const wrapper = mount(C_FormModal<Draft>, {
    attachTo: document.body,
    props: { editor, options: [{ type: 'input', prop: 'name' }] },
    global: {
      provide: {
        [FORM_GLOBAL_CONFIG_KEY]: {
          submitSuccessText: '已保存',
          feedback: { success },
        },
      },
    },
  })
  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await flushPromises()

  expect(editor.visible.value).toBe(false)
  expect(wrapper.emitted('submit')).toEqual([
    [expect.objectContaining({ model: { name: '待保存' } }), true],
  ])
  expect(success).toHaveBeenCalledExactlyOnceWith('已保存', undefined)
  expect(wrapper.emitted('close')).toBeUndefined()
})

test('只保护脏草稿，同一次确认期间统一拦截退出与保存', async () => {
  const editor = createEditor()
  const first = deferred<boolean>()
  const beforeClose = vi
    .fn<NonNullable<FormModalProps<Draft>['beforeClose']>>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(true)
  const wrapper = mountModal(editor, { beforeClose })
  const modal = wrapper.getComponent(ElDialog)
  const body = new DOMWrapper(document.body)
  await flushPromises()
  await body.get('input').setValue('已编辑')
  await body.get('.el-dialog__headerbtn').trigger('click')
  await vi.waitFor(() => expect(beforeClose).toHaveBeenCalledOnce())
  expect(modal.props()).toMatchObject({
    showClose: false,
    closeOnPressEscape: false,
    closeOnClickModal: false,
  })
  expect(body.get('form').element.hasAttribute('inert')).toBe(true)
  expect(button(wrapper, '保存').props('disabled')).toBe(true)
  modal.vm.$emit('update:modelValue', false)
  await button(wrapper, '取消').trigger('click')
  expect(beforeClose).toHaveBeenCalledOnce()
  expect(editor.close).not.toHaveBeenCalled()

  first.resolve(false)
  await flushPromises()
  expect(body.get('input').element.value).toBe('已编辑')
  expect(body.get('form').element.hasAttribute('inert')).toBe(false)
  const mask = body.get('.el-overlay-dialog')
  await mask.trigger('mousedown')
  await mask.trigger('mouseup')
  await mask.trigger('click')
  await flushPromises()
  expect(beforeClose).toHaveBeenCalledTimes(2)
  expect(editor.close).toHaveBeenCalledOnce()
  expect(wrapper.emitted('close')).toHaveLength(1)

  editor.model.value = { name: '干净草稿' }
  editor.visible.value = true
  await flushPromises()
  await button(wrapper, '取消').trigger('click')
  expect(editor.close).toHaveBeenCalledTimes(2)
  expect(beforeClose).toHaveBeenCalledTimes(2)
})

test('确认失败保留草稿，保存成功自行关闭不进入守卫', async () => {
  const editor = createEditor()
  const beforeClose = vi.fn(async () => {
    throw new Error('确认服务不可用')
  })
  editor.submit.mockImplementation(async () => {
    editor.close()
    return true
  })
  const wrapper = mountModal(editor, { beforeClose })
  await flushPromises()
  await new DOMWrapper(document.body).get('input').setValue('将保存')
  await button(wrapper, '取消').trigger('click')
  await flushPromises()
  expect(editor.visible.value).toBe(true)
  expect(editor.model.value?.name).toBe('将保存')
  expect(wrapper.emitted('close')).toBeUndefined()
  await flushPromises()
  await button(wrapper, '保存').trigger('click')
  await flushPromises()
  expect(editor.close).toHaveBeenCalledOnce()
  expect(beforeClose).toHaveBeenCalledOnce()
  expect(wrapper.emitted('submit')).toEqual([
    [expect.objectContaining({ model: { name: '将保存' } }), true],
  ])
})

test.each([
  '替换草稿',
  '修改草稿',
  '更换会话键',
  '进入加载状态',
  '重新打开',
  '替换编辑器',
  '卸载弹窗',
])('%s 会取消旧的丢弃决定，迟到同意不执行动作', async change => {
  const editor = createEditor()
  const decision = deferred<boolean>()
  const beforeClose = vi
    .fn<NonNullable<FormModalProps<Draft>['beforeClose']>>()
    .mockReturnValue(decision.promise)
  const activeEditor = shallowRef<FormModalEditor<Draft>>(editor)
  const activeModal = shallowRef<FormModalInstance>()
  const sessionKey = ref('one')
  const host = mount(
    defineComponent(
      () => () =>
        h(C_FormModal<Draft>, {
          ref: activeModal,
          editor: activeEditor.value,
          options: [{ type: 'input', prop: 'name' }],
          beforeClose,
          sessionKey: sessionKey.value,
        })
    ),
    { attachTo: document.body }
  )
  await flushPromises()
  await new DOMWrapper(document.body).get('input').setValue('已修改')
  const replacement = vi.fn()
  const waiting = activeModal.value!.requestDiscard(replacement)
  await vi.waitFor(() => expect(beforeClose).toHaveBeenCalledOnce())
  const [{ signal }] = beforeClose.mock.calls[0]

  if (change === '替换草稿') editor.model.value = { name: '新草稿' }
  else if (change === '修改草稿') editor.model.value!.name = '新草稿'
  else if (change === '更换会话键') sessionKey.value = 'two'
  else if (change === '进入加载状态') editor.loading.value = true
  else if (change === '重新打开') {
    editor.visible.value = false
    editor.visible.value = true
  } else if (change === '替换编辑器') {
    activeEditor.value = createEditor()
  } else host.unmount()

  await nextTick()
  expect(signal.aborted).toBe(true)
  await expect(waiting).resolves.toBe(false)
  decision.resolve(true)
  await flushPromises()
  expect(replacement).not.toHaveBeenCalled()
  expect(editor.close).not.toHaveBeenCalled()
})

test('批准切换记录后更新会话键，替换的记录以干净草稿开始', async () => {
  const editor = createEditor()
  const beforeClose = vi.fn(async () => true)
  const wrapper = mountModal(editor, { beforeClose, sessionKey: 'one' })
  const body = new DOMWrapper(document.body)
  await flushPromises()
  await body.get('input').setValue('已修改')

  await expect(
    wrapper.vm.requestDiscard(() => {
      editor.model.value = { name: '新记录' }
      void wrapper.setProps({ sessionKey: 'two' })
    })
  ).resolves.toBe(true)
  await flushPromises()
  expect(body.get('input').element.value).toBe('新记录')
  expect(beforeClose).toHaveBeenCalledOnce()

  await button(wrapper, '取消').trigger('click')
  expect(editor.close).toHaveBeenCalledOnce()
  expect(beforeClose).toHaveBeenCalledOnce()
})

test.each(['重新打开', '替换编辑器', '卸载弹窗'])(
  '%s 后忽略旧保存的迟到结果',
  async change => {
    const editor = createEditor()
    const saving = deferred<boolean>()
    const replacementSaving = deferred<boolean>()
    const success = vi.fn()
    editor.submit.mockReturnValue(saving.promise)
    const activeEditor = shallowRef<FormModalEditor<Draft>>(editor)
    const host = mount(
      defineComponent(
        () => () =>
          h(C_FormModal<Draft>, {
            editor: activeEditor.value,
            options: [{ type: 'input', prop: 'name' }],
            config: { submitSuccessText: '已保存', feedback: { success } },
          })
      ),
      { attachTo: document.body }
    )
    const wrapper = host.getComponent(C_FormModal<Draft>)
    const body = new DOMWrapper(document.body)
    await flushPromises()
    await button(wrapper, '保存').trigger('click')
    await vi.waitFor(() => expect(editor.submit).toHaveBeenCalledOnce())
    expect(editor.loading.value).toBe(false)
    expect(body.get('input').element.disabled).toBe(true)

    if (change === '重新打开') {
      editor.close()
      editor.model.value = { name: '新草稿' }
      editor.visible.value = true
      await flushPromises()
      await vi.waitFor(() =>
        expect(button(wrapper, '保存').props('loading')).toBe(false)
      )
      expect(body.get('input').element.disabled).toBe(false)
    } else if (change === '替换编辑器') {
      const replacement = createEditor()
      replacement.submit.mockReturnValue(replacementSaving.promise)
      activeEditor.value = replacement
      await nextTick()
      await vi.waitFor(() =>
        expect(button(wrapper, '保存').props('loading')).toBe(false)
      )
      expect(body.get('input').element.disabled).toBe(false)
      await flushPromises()
      await button(wrapper, '保存').trigger('click')
      await vi.waitFor(() => expect(replacement.submit).toHaveBeenCalledOnce())
    } else {
      host.unmount()
    }

    saving.resolve(true)
    await flushPromises()
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(success).not.toHaveBeenCalled()
    if (change === '替换编辑器') {
      expect(body.get('input').element.disabled).toBe(true)
      replacementSaving.resolve(false)
      await flushPromises()
      expect(body.get('input').element.disabled).toBe(false)
    }
  }
)
