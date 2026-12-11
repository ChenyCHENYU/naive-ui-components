import { mount, flushPromises } from '@vue/test-utils'
import { expect, test } from 'vitest'
import C_QRCode from '../../src/components/C_QRCode/index.vue'
import { ElementThemeScope, themeToken } from './elementThemeScope'
import { h } from 'vue'

test('QRCode renders and exports real SVG while retaining scoped layout colors', async () => {
  const wrapper = mount(ElementThemeScope, {
    attachTo: document.body,
    props: { colors: { border: '#829fbb' } },
    slots: {
      default: () =>
        h(C_QRCode, {
          value: 'robot://audit/0',
          mode: 'svg',
          showLabel: true,
          label: 'Audit 0',
        }),
    },
  })
  await flushPromises()
  const qr = wrapper.getComponent(C_QRCode)
  await qr.vm.refresh()
  await flushPromises()
  expect(qr.find('.qrcode-svg').exists()).toBe(true)
  const dataUrl = await qr.vm.toDataURL('svg')
  expect(decodeURIComponent(dataUrl.split(',')[1])).toContain('<path')
  expect(qr.text()).toContain('Audit 0')
  expect(themeToken(qr.element, '--c-theme-border')).toBe('#829fbb')
  await expect(qr.vm.toDataURL('svg')).resolves.toMatch(/^data:image\/svg\+xml/)
  expect(qr.emitted('error')).toBeUndefined()
  wrapper.unmount()
})
