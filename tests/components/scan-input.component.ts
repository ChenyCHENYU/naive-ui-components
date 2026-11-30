import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import C_ScanInput from '../../src/components/C_ScanInput/index.vue'
import { useScanInput } from '../../src/components/C_ScanInput/useScanInput'
import type {
  ScanDecoder,
  ScanResult,
} from '../../src/components/C_ScanInput/types'

test('manual and keyboard scanners preserve identifiers and ignore composing Enter', async () => {
  const wrapper = mount(C_ScanInput, { props: { modelValue: '00098' } })
  const input = wrapper.get('input')
  await input.trigger('keydown', { key: 'Enter', isComposing: true })
  expect(wrapper.emitted('submit')).toBeUndefined()
  await input.trigger('keydown', { key: 'Enter' })
  expect(wrapper.emitted('submit')).toEqual([['00098']])
  await input.setValue('00099')
  expect(wrapper.emitted('update:modelValue')).toEqual([['00099']])
})

test('photo decoding releases the bitmap and discards a result if the active scope changed', async () => {
  const close = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close }))
  )
  let finish: ((value: ScanResult) => void) | undefined
  const decode: ScanDecoder = vi.fn(
    () =>
      new Promise<ScanResult>(resolve => {
        finish = resolve
      })
  )
  const wrapper = mount(C_ScanInput, {
    props: { photo: true, decode, scope: 'order-a' },
  })
  try {
    const photo = wrapper.get('input[type="file"]')
    Object.defineProperty(photo.element, 'files', {
      value: [new File(['image'], 'code.png', { type: 'image/png' })],
    })
    await photo.trigger('change')
    await flushPromises()
    expect(decode).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ scope: 'order-b' })
    expect(close).toHaveBeenCalledTimes(1)
    finish?.({ value: '0001' })
    await flushPromises()
    expect(wrapper.emitted('scan')).toBeUndefined()
    expect(close).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})

test('a camera that resolves after cancellation is stopped without passing frames to the decoder', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  const stop = vi.fn()
  let grantCamera:
    | ((media: { getTracks: () => Array<{ stop: () => void }> }) => void)
    | undefined
  const getUserMedia = vi.fn(
    () =>
      new Promise(resolve => {
        grantCamera = resolve
      })
  )
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
  const decode = vi.fn(() => null)
  const wrapper = mount(C_ScanInput, {
    props: { camera: true, decode, locale: { locale: 'en-US' } },
  })
  try {
    await wrapper.get('button').trigger('click')
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    })
    await wrapper
      .findAll('button')
      .find(button => button.text() === 'Stop scanning')
      ?.trigger('click')
    grantCamera?.({ getTracks: () => [{ stop }] })
    await flushPromises()
    expect(stop).toHaveBeenCalledTimes(1)
    expect(decode).not.toHaveBeenCalled()
    expect(wrapper.find('video').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    if (descriptor) Object.defineProperty(navigator, 'mediaDevices', descriptor)
    else Reflect.deleteProperty(navigator, 'mediaDevices')
  }
})

test('deactivating a cached scanner releases its photo and discards the late result', async () => {
  const close = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close }))
  )
  let finish: ((result: ScanResult) => void) | undefined
  const decode: ScanDecoder = () =>
    new Promise(resolve => {
      finish = resolve
    })
  const onScan = vi.fn()
  const active = ref(true)
  const OtherPage = defineComponent(() => () => h('div', 'Other page'))
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(KeepAlive, null, () =>
          active.value
            ? h(C_ScanInput, { photo: true, decode, onScan })
            : h(OtherPage)
        )
    )
  )
  try {
    const photo = wrapper.get('input[type="file"]')
    Object.defineProperty(photo.element, 'files', {
      value: [new File(['image'], 'code.png')],
    })
    await photo.trigger('change')
    await flushPromises()
    expect(finish).toBeDefined()
    active.value = false
    await nextTick()
    expect(close).toHaveBeenCalledTimes(1)
    finish?.({ value: '0001' })
    await flushPromises()
    expect(onScan).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})

test('synchronous restart during abort leaves the next bitmap owned by the next session', async () => {
  const close = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close }))
  )
  const pending: Array<(result: ScanResult) => void> = []
  const onScan = vi.fn()
  const photo = new File(['image'], 'code.png')
  let actions: ReturnType<typeof useScanInput> | undefined
  const decode: ScanDecoder = (_, signal) =>
    new Promise(resolve => {
      if (pending.length === 0)
        signal.addEventListener('abort', () => {
          void actions?.scanPhoto(photo)
        })
      pending.push(resolve)
    })
  const wrapper = mount(
    defineComponent(() => {
      actions = useScanInput({ photo: true, decode }, onScan, vi.fn())
      return () => h('div')
    })
  )
  try {
    void actions?.scanPhoto(photo)
    await flushPromises()
    actions?.stop()
    await flushPromises()
    expect(pending).toHaveLength(2)
    actions?.stop()
    expect(close).toHaveBeenCalledTimes(2)
    pending.forEach(resolve => resolve({ value: '0001' }))
    await flushPromises()
    expect(onScan).not.toHaveBeenCalled()
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
