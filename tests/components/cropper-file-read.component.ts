import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { ElButton } from 'element-plus'
import C_ImageCropper from '../../src/components/C_ImageCropper/index.vue'

const readers: FakeReader[] = []
const cropSnapshots: Array<(canvas: HTMLCanvasElement) => void> = []
class FakeReader {
  static LOADING = 1
  readyState = 0
  onload: ((event: { target: { result: string } }) => void) | null = null
  onerror: (() => void) | null = null
  abort = vi.fn(() => {
    this.readyState = 2
  })
  constructor() {
    readers.push(this)
  }
  readAsDataURL() {
    this.readyState = 1
  }
  finish(result: string) {
    this.readyState = 2
    this.onload?.({ target: { result } })
  }
}
vi.mock('vue-cropper', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    VueCropper: defineComponent({
      name: 'VueCropper',
      props: ['img'],
      emits: ['img-load'],
      setup(props, { expose }) {
        expose({
          getCropChecked: (capture: (canvas: HTMLCanvasElement) => void) =>
            cropSnapshots.push(capture),
        })
        return () => h('div', { 'data-image': props.img })
      },
    }),
  }
})

afterEach(() => {
  readers.length = 0
  cropSnapshots.length = 0
  vi.unstubAllGlobals()
})

const prepare = () => {
  vi.stubGlobal('FileReader', FakeReader)
  return mount(C_ImageCropper, {
    props: { src: 'seed', showPreview: false, showToolbar: false },
  })
}

test('reopening the same modal image invalidates the earlier confirmation', async () => {
  const wrapper = mount(C_ImageCropper, {
    props: {
      src: 'same-image',
      modal: true,
      showPreview: false,
      showToolbar: false,
    },
    global: {
      stubs: {
        ControlledDialog: {
          props: ['show'],
          template: '<div v-if="show"><slot/><slot name="footer"/></div>',
        },
      },
    },
  })
  async function startCrop() {
    wrapper.vm.open()
    await nextTick()
    wrapper.getComponent({ name: 'VueCropper' }).vm.$emit('img-load', 'success')
    await nextTick()
    const button = wrapper
      .findAllComponents(ElButton)
      .find(item => item.text() === '确认裁剪')!
    await button.trigger('click')
  }
  try {
    await startCrop()
    wrapper.vm.close()
    await startCrop()
    expect(cropSnapshots).toHaveLength(2)
    const canvas = document.createElement('canvas')
    const encode = vi
      .spyOn(canvas, 'toDataURL')
      .mockReturnValue('data:image/png;base64,test')
    vi.spyOn(canvas, 'toBlob').mockImplementation(callback =>
      callback(new Blob(['new']))
    )
    cropSnapshots[0]!(canvas)
    await flushPromises()
    expect(encode).not.toHaveBeenCalled()
    expect(wrapper.emitted('confirm')).toBeUndefined()
    cropSnapshots[1]!(canvas)
    await flushPromises()
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('crop')).toHaveLength(1)
    expect(wrapper.emitted('error')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

test('a newer crop file aborts the previous reader and ignores its late result', async () => {
  const wrapper = prepare()
  wrapper.vm.loadFile(new File(['old'], 'old.png', { type: 'image/png' }))
  const old = readers[0]
  const lateLoad = old.onload!
  wrapper.vm.loadFile(new File(['new'], 'new.png', { type: 'image/png' }))
  expect(old.abort).toHaveBeenCalledTimes(1)
  readers[1].finish('new-file')
  lateLoad({ target: { result: 'old-file' } })
  await nextTick()
  expect(wrapper.get('[data-image]').attributes('data-image')).toBe('new-file')
})

test.each(['props', 'open', 'unmount'] as const)(
  'a pending crop file is cancelled after %s replaces its owner',
  async reason => {
    const wrapper = prepare()
    wrapper.vm.loadFile(new File(['old'], 'old.png', { type: 'image/png' }))
    const reader = readers[0]
    const lateLoad = reader.onload!
    const lateError = reader.onerror!
    if (reason === 'props') await wrapper.setProps({ src: 'from-props' })
    if (reason === 'open') wrapper.vm.open('from-open')
    if (reason === 'unmount') wrapper.unmount()
    expect(reader.abort).toHaveBeenCalledTimes(1)
    lateLoad({ target: { result: 'late-file' } })
    lateError()
    await nextTick()
    expect(wrapper.emitted('error')).toBeUndefined()
    if (reason !== 'unmount')
      expect(wrapper.get('[data-image]').attributes('data-image')).toBe(
        `from-${reason}`
      )
  }
)
