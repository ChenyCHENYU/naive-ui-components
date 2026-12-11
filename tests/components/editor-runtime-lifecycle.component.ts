import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { Boot, type IDomEditor } from '@wangeditor-next/editor'
import { defineComponent, h, ref } from 'vue'
import { createComponentTheme } from '../../src/adapters/element-plus/theme'
import C_Editor from '../../src/components/C_Editor/index.vue'
import C_Form from '../../src/components/C_Form/index.vue'

// DOMPurify requires a browser DOM for HTML fidelity; this suite exercises the
// real editor lifecycle and model bridge. Browser E2E retains the real sanitizer.
vi.mock('../../src/utils/html', () => ({
  sanitizeRichHtml: (html: string) => html,
}))

const instances: IDomEditor[] = []
let beforeCreated: (() => void) | undefined
Boot.registerPlugin(editor => {
  instances.push(editor)
  // The SDK runs plugins synchronously, then queues its CREATED notification.
  // Queue removal first to reproduce destruction between creation and notification.
  queueMicrotask(() => beforeCreated?.())
  return editor
})
beforeEach(() => {
  instances.length = 0
  beforeCreated = undefined
})
afterEach(() => {
  beforeCreated = undefined
  instances.forEach(editor => {
    if (!editor.isDestroyed) editor.destroy()
  })
})

test('real rich editor is destroyed when unmounted before its CREATED microtask', async () => {
  const mounted = vi.fn()
  const wrapper = mount(C_Editor, {
    attachTo: document.body,
    props: {
      editorId: 'creation-race',
      modelValue: '<p>Lifecycle</p>',
      onEditorMounted: mounted,
    },
  })
  beforeCreated = () => wrapper.unmount()
  await flushPromises()
  await vi.waitFor(() => expect(instances).toHaveLength(1))
  expect(instances[0].isDestroyed).toBe(true)
  expect(wrapper.vm.editorInstance).toBeNull()
  expect(document.querySelector('.w-e-text-container')).toBeNull()
})

test('unmount before dynamic import settles never creates an editor', async () => {
  const mounted = vi.fn()
  const wrapper = mount(C_Editor, {
    props: { editorId: 'cancel-import', onEditorMounted: mounted },
  })
  wrapper.unmount()
  await flushPromises()
  expect(instances).toHaveLength(0)
  expect(mounted).not.toHaveBeenCalled()
})

test('same-name fields in separate forms have unique editor IDs and accept an explicit ID', async () => {
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h('div', [
          h(C_Form, { options: [{ prop: 'body', type: 'editor' }] }),
          h(C_Form, { options: [{ prop: 'body', type: 'editor' }] }),
          h(C_Form, {
            options: [
              {
                prop: 'body',
                type: 'editor',
                attrs: { editorId: 'custom-editor' },
              },
            ],
          }),
        ]),
    }),
    { attachTo: document.body }
  )
  await vi.waitFor(() => expect(wrapper.findAll('.c-editor')).toHaveLength(3))
  const ids = wrapper
    .findAll('.c-editor')
    .map(editor => editor.attributes('id'))
  expect(ids.every(Boolean)).toBe(true)
  expect(new Set(ids).size).toBe(3)
  expect(ids[2]).toBe('custom-editor')
  wrapper.unmount()
})

test('real runtime retains HTML sync, disabled state, restart and idempotent disposal', async () => {
  const update = vi.fn()
  const mounted = vi.fn()
  const wrapper = mount(C_Editor, {
    attachTo: document.body,
    props: {
      editorId: 'runtime-contract',
      modelValue: '<p>Initial</p>',
      disabled: true,
      'onUpdate:modelValue': update,
      onEditorMounted: mounted,
    },
  })
  await vi.waitFor(() => expect(mounted).toHaveBeenCalledTimes(1))
  const first = instances[0]
  const destroyFirst = vi.spyOn(first, 'destroy')
  expect(first.isDisabled()).toBe(true)
  expect(wrapper.vm.getContent()).toContain('Initial')
  await wrapper.setProps({ modelValue: '<p>From parent</p>', disabled: false })
  expect(first.isDisabled()).toBe(false)
  expect(wrapper.vm.getContent()).toContain('From parent')
  first.setHtml('<p>User edited</p>')
  await flushPromises()
  expect(update).toHaveBeenLastCalledWith(
    expect.stringContaining('User edited')
  )
  await wrapper.setProps({ readonly: true })
  expect(first.isDisabled()).toBe(true)
  wrapper.vm.destroyEditor()
  wrapper.vm.destroyEditor()
  expect(destroyFirst).toHaveBeenCalledTimes(1)
  wrapper.vm.initializeEditor()
  wrapper.vm.initializeEditor()
  await vi.waitFor(() => expect(mounted).toHaveBeenCalledTimes(2))
  expect(instances).toHaveLength(2)
  expect(instances[1].isDisabled()).toBe(true)
  expect(wrapper.vm.getContent()).toContain('From parent')
  const destroySecond = vi.spyOn(instances[1], 'destroy')
  wrapper.unmount()
  expect(destroyFirst).toHaveBeenCalledTimes(1)
  expect(destroySecond).toHaveBeenCalledTimes(1)
})

test('explicit disposal reports current SDK errors through the existing error event', async () => {
  const error = vi.fn()
  const wrapper = mount(C_Editor, {
    attachTo: document.body,
    props: { editorId: 'sdk-error', onError: error },
  })
  await vi.waitFor(() => expect(wrapper.vm.isInitialized).toBe(true))
  const failure = new Error('SDK destroy failed')
  vi.spyOn(instances[0], 'destroy').mockImplementationOnce(() => {
    throw failure
  })
  wrapper.vm.destroyEditor()
  expect(error).toHaveBeenCalledExactlyOnceWith(failure)
})

test('real editor follows a scoped Element theme without recreation and keeps explicit theme precedence', async () => {
  const dark = ref(false)
  const explicit = ref<'light' | 'dark'>()
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          'div',
          {
            class: 'editor-theme-host',
            'data-theme': dark.value ? 'dark' : 'light',
            style: createComponentTheme({ mode: dark.value ? 'dark' : 'light' })
              .style,
          },
          [
            h(C_Editor, {
              editorId: 'provider-mode',
              modelValue: '<p>Keep my draft</p>',
              theme: explicit.value,
            }),
          ]
        ),
    }),
    { attachTo: document.body }
  )
  await vi.waitFor(() =>
    expect(wrapper.getComponent(C_Editor).vm.isInitialized).toBe(true)
  )
  await flushPromises()
  const editor = wrapper.getComponent(C_Editor).vm.editorInstance
  const initialBackground = wrapper
    .get<HTMLElement>('.editor-theme-host')
    .element.style.getPropertyValue('--el-bg-color')
  dark.value = true
  await flushPromises()
  expect(wrapper.get('.c-editor').classes()).toContain('editor-dark')
  expect(
    wrapper
      .get<HTMLElement>('.editor-theme-host')
      .element.style.getPropertyValue('--el-bg-color')
  ).not.toBe(initialBackground)
  expect(wrapper.find('.w-e-bar-item button').exists()).toBe(true)
  expect(wrapper.find('[data-slate-editor]').exists()).toBe(true)
  expect(wrapper.getComponent(C_Editor).vm.editorInstance).toBe(editor)
  expect(wrapper.getComponent(C_Editor).vm.getContent()).toContain(
    'Keep my draft'
  )
  explicit.value = 'light'
  await flushPromises()
  expect(wrapper.get('.c-editor').classes()).not.toContain('editor-dark')
  expect(wrapper.getComponent(C_Editor).vm.editorInstance).toBe(editor)
})
