import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, defineComponent, h, ref } from 'vue'
import { ElementThemeScope } from './elementThemeScope'
import { MdEditor, type ExposeParam } from 'md-editor-v3'
import C_Markdown from '../../src/components/C_Markdown/index.vue'

const observers: Set<Element>[] = []
class Observer {
  targets = new Set<Element>()
  constructor() {
    observers.push(this.targets)
  }
  observe(element: Element) {
    this.targets.add(element)
  }
  unobserve(element: Element) {
    this.targets.delete(element)
  }
  disconnect() {
    this.targets.clear()
  }
}
beforeEach(() => {
  observers.length = 0
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', Observer)
  vi.stubGlobal('IntersectionObserver', Observer)
  const append = document.head.appendChild.bind(document.head)
  // Exercise the real editor and CodeMirror without loading optional CDN renderers.
  vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
    if (node instanceof HTMLScriptElement || node instanceof HTMLLinkElement)
      return node
    return append(node)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('a controlled input and its matching echo emit the word count once', async () => {
  const text = ref('')
  const count = vi.fn()
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(C_Markdown, {
          modelValue: text.value,
          'onUpdate:modelValue': value => {
            text.value = value
          },
          onWordCountChange: count,
          toolbar: [],
        }),
    })
  )
  try {
    expect(count).not.toHaveBeenCalled()
    wrapper.getComponent(MdEditor).vm.$emit('update:modelValue', 'hello')
    await nextTick()
    expect(text.value).toBe('hello')
    expect(count).toHaveBeenCalledExactlyOnceWith(5)
    text.value = '外部回填'
    await nextTick()
    expect(count.mock.calls).toEqual([[5], [4]])
    text.value = '同字数的'
    await nextTick()
    expect(count.mock.calls).toEqual([[5], [4], [4]])
  } finally {
    wrapper.unmount()
  }
})

test('real MdEditor destroys its CodeMirror observers and late initialization cannot revive them', async () => {
  const wrapper = mount(C_Markdown, {
    attachTo: document.body,
    props: {
      modelValue: '# Lifecycle\n\nText',
      toolbar: [],
      showWordCount: false,
    },
  })
  await nextTick()
  const editor = wrapper.getComponent(MdEditor).vm as unknown as ExposeParam
  const view = editor.getEditorView()!
  expect(view).toBeTruthy()
  const destroy = vi.spyOn(view, 'destroy')
  expect(
    observers
      .flatMap(targets => [...targets])
      .some(element => element.classList.contains('cm-scroller'))
  ).toBe(true)
  wrapper.unmount()
  try {
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(observers.every(targets => targets.size === 0)).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(observers.every(targets => targets.size === 0)).toBe(true)
    expect(document.querySelector('.cm-editor')).toBeNull()
  } finally {
    // The pre-fix regression must not keep the intentionally leaked SDK alive.
    if (destroy.mock.calls.length === 0) view.destroy()
  }
})

function mountMarkdown(props: Record<string, unknown> = {}) {
  return mount(C_Markdown, {
    attachTo: document.body,
    props: {
      modelValue: '# Lifecycle',
      toolbar: [],
      showWordCount: false,
      ...props,
    },
  })
}
function handlers(wrapper: ReturnType<typeof mountMarkdown>) {
  return wrapper.getComponent(MdEditor).vm.$.vnode.props as unknown as {
    onOnSave(text: string, html: Promise<string>): Promise<void>
    onOnUploadImg(files: File[], insert: (urls: unknown[]) => void): void
    onOnHtmlChanged(html: string): void
  }
}

test('save delivers active results but ignores promises settling after unmount', async () => {
  const save = vi.fn()
  const wrapper = mountMarkdown({ onSave: save })
  const events = handlers(wrapper)
  await events.onOnSave('current', Promise.resolve('Current content'))
  expect(save).toHaveBeenCalledExactlyOnceWith('current', 'Current content')
  let resolve!: (html: string) => void
  const pending = events.onOnSave(
    'late',
    new Promise(done => {
      resolve = done
    })
  )
  wrapper.unmount()
  resolve('<p>Late result</p>')
  await pending
  expect(save).toHaveBeenCalledTimes(1)
  await expect(
    events.onOnSave(
      'late failure',
      Promise.reject(new Error('detached renderer'))
    )
  ).resolves.toBeUndefined()
})

test.each([{ modelValue: 'Next record' }, { editorId: 'next-editor' }])(
  'delayed Markdown callbacks stay with their document when %o changes',
  async replacement => {
    const save = vi.fn()
    let insert!: (image: { url: string }) => void
    const wrapper = mountMarkdown({
      onSave: save,
      onUploadImage: (_event: Event, callback: typeof insert) => {
        insert = callback
      },
    })
    const editor = wrapper.getComponent(MdEditor)
    const events = handlers(wrapper)
    const insertIntoSdk = vi.fn()
    const requestUpload = () =>
      events.onOnUploadImg(
        [new File(['image'], 'photo.png', { type: 'image/png' })],
        insertIntoSdk
      )
    let resolveActive!: (html: string) => void
    let resolvePrevious!: (html: string) => void
    try {
      const active = events.onOnSave(
        '# Lifecycle',
        new Promise(resolve => {
          resolveActive = resolve
        })
      )
      requestUpload()
      editor.vm.$emit('update:modelValue', 'Continued editing')
      await wrapper.setProps({ modelValue: 'Continued editing' })
      resolveActive('Same document')
      insert({ url: '/current.png' })
      await active
      expect(save).toHaveBeenCalledExactlyOnceWith(
        '# Lifecycle',
        'Same document'
      )
      expect(insertIntoSdk).toHaveBeenCalledTimes(1)

      const previous = events.onOnSave(
        'Continued editing',
        new Promise(resolve => {
          resolvePrevious = resolve
        })
      )
      requestUpload()
      await wrapper.setProps(replacement)
      resolvePrevious('Previous document')
      insert({ url: '/previous.png' })
      await previous
      expect(save).toHaveBeenCalledTimes(1)
      expect(insertIntoSdk).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
    }
  }
)

test('auto-save follows an edited draft and ignores parent loads and record switches', async () => {
  const onAutoSave = vi.fn()
  const wrapper = mountMarkdown({
    autoSave: true,
    autoSaveInterval: 100,
    onAutoSave,
  })
  try {
    await vi.advanceTimersByTimeAsync(1000)
    await wrapper.setProps({ modelValue: 'Loaded from server' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(onAutoSave).not.toHaveBeenCalled()

    wrapper.getComponent(MdEditor).vm.$emit('update:modelValue', 'Edited draft')
    await wrapper.setProps({ modelValue: 'Edited draft' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(onAutoSave).toHaveBeenCalledExactlyOnceWith('Edited draft')

    wrapper
      .getComponent(MdEditor)
      .vm.$emit('update:modelValue', 'Previous record')
    await wrapper.setProps({ modelValue: 'Next record' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(onAutoSave).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
  }
})

test('upload completion and auto-save cannot mutate or emit after disposal', async () => {
  let insert!: (image: { url: string }) => void
  const autoSave = vi.fn()
  const wrapper = mountMarkdown({
    autoSave: true,
    autoSaveInterval: 100,
    onAutoSave: autoSave,
    onUploadImage: (_event: Event, callback: typeof insert) => {
      insert = callback
    },
  })
  const events = handlers(wrapper)
  const insertIntoSdk = vi.fn()
  events.onOnUploadImg(
    [new File(['image'], 'photo.png', { type: 'image/png' })],
    insertIntoSdk
  )
  insert({ url: '/current.png' })
  expect(insertIntoSdk).toHaveBeenCalledExactlyOnceWith([
    { url: '/current.png', alt: '', title: '' },
  ])
  wrapper
    .getComponent(MdEditor)
    .vm.$emit('update:modelValue', 'Pending auto-save')
  wrapper.unmount()
  insert({ url: '/late.png' })
  events.onOnHtmlChanged('<p>Late render</p>')
  await vi.advanceTimersByTimeAsync(1000)
  expect(insertIntoSdk).toHaveBeenCalledTimes(1)
  expect(autoSave).not.toHaveBeenCalled()
})

test('disposing one real Markdown editor preserves another instance', async () => {
  const first = mountMarkdown({ editorId: 'markdown-first' })
  const second = mountMarkdown({ editorId: 'markdown-second' })
  await nextTick()
  const firstView = (
    first.getComponent(MdEditor).vm as unknown as ExposeParam
  ).getEditorView()!
  const secondView = (
    second.getComponent(MdEditor).vm as unknown as ExposeParam
  ).getEditorView()!
  const destroyFirst = vi.spyOn(firstView, 'destroy')
  const destroySecond = vi.spyOn(secondView, 'destroy')
  first.unmount()
  expect(destroyFirst).toHaveBeenCalledTimes(1)
  expect(destroySecond).not.toHaveBeenCalled()
  expect(secondView.dom.isConnected).toBe(true)
  expect(
    observers
      .flatMap(targets => [...targets])
      .some(element => secondView.dom.contains(element))
  ).toBe(true)
  second.unmount()
  expect(destroySecond).toHaveBeenCalledTimes(1)
  expect(observers.every(targets => targets.size === 0)).toBe(true)
})

test('real Markdown theme follows Provider while explicit false stays light without replacing the editor', async () => {
  const dark = ref(true)
  const explicit = ref<boolean>()
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          ElementThemeScope,
          { mode: dark.value ? 'dark' : 'light' },
          {
            default: () =>
              h(C_Markdown, {
                modelValue: '# Preserve text',
                toolbar: [],
                showWordCount: false,
                isDark: explicit.value,
              }),
          }
        ),
    }),
    { attachTo: document.body }
  )
  await nextTick()
  const editor = wrapper.getComponent(MdEditor)
  const runtime = editor.vm as unknown as ExposeParam
  const view = runtime.getEditorView()
  await vi.waitFor(() => expect(editor.vm.$.props.theme).toBe('dark'))
  explicit.value = false
  await nextTick()
  expect(editor.vm.$.props.theme).toBe('light')
  explicit.value = undefined
  dark.value = false
  await nextTick()
  await vi.waitFor(() => expect(editor.vm.$.props.theme).toBe('light'))
  dark.value = true
  await nextTick()
  await vi.waitFor(() => expect(editor.vm.$.props.theme).toBe('dark'))
  expect(runtime.getEditorView()).toBe(view)
})
