import { readFileSync } from 'node:fs'
import { mount, flushPromises } from '@vue/test-utils'
import { ElButton, ElCheckbox, ElInput, ElRadio, ElSwitch } from 'element-plus'
import { defineComponent, h, ref } from 'vue'
import { afterEach, beforeEach, expect, test } from 'vitest'
import C_Skeleton from '../../src/components/C_Skeleton/index.vue'
import { ElementThemeScope, themeToken } from './elementThemeScope'

let elementStyles: HTMLStyleElement

beforeEach(() => {
  elementStyles = document.createElement('style')
  elementStyles.textContent = readFileSync(
    'node_modules/element-plus/theme-chalk/el-button.css',
    'utf8'
  )
  document.head.appendChild(elementStyles)
})
afterEach(() => elementStyles.remove())

test.each(['light', 'dark'] as const)(
  '%s scopes one palette to native Element controls and custom skeletons',
  mode => {
    const wrapper = mount(ElementThemeScope, {
      attachTo: document.body,
      props: {
        mode,
        colors: {
          primary: '#ffff00',
          onSolid: '#000000',
          warning: '#101010',
          bgCard: '#223344',
          bgMuted: '#334455',
          bgHover: '#445566',
          skeletonBg: '#667788',
          text2: '#aabbcc',
          border: '#778899',
        },
      },
      slots: {
        default: () => [
          h(ElInput, { modelValue: 'Ada', disabled: true }),
          h(ElButton, { type: 'primary' }, () => 'Brand'),
          h(ElCheckbox, { modelValue: true }, () => 'Checked'),
          h(ElRadio, { modelValue: 'a', value: 'a' }, () => 'Option'),
          h(ElSwitch, { modelValue: true }),
          h(C_Skeleton),
        ],
      },
    })
    const button = wrapper.get('.el-button').element
    expect(themeToken(button, '--el-color-primary')).toBe('#ffff00')
    expect(themeToken(button, '--el-color-white')).toBe('#000000')
    expect(getComputedStyle(button).color).toBe('#000000')
    expect(getComputedStyle(button).backgroundColor).toBe('#ffff00')
    expect(themeToken(wrapper.get('.el-input').element, '--el-bg-color')).toBe(
      '#223344'
    )
    expect(
      themeToken(wrapper.get('.el-radio').element, '--el-color-warning')
    ).toBe('#101010')
    expect(
      themeToken(wrapper.get('.el-checkbox').element, '--el-text-color-regular')
    ).toBe('#aabbcc')
    expect(
      themeToken(wrapper.get('.el-switch').element, '--el-border-color')
    ).toBe('#778899')
    expect(
      themeToken(
        wrapper.getComponent(C_Skeleton).element,
        '--c-theme-skeleton-bg'
      )
    ).toBe('#667788')
    expect(
      document.documentElement.style.getPropertyValue('--el-color-primary')
    ).toBe('')
    wrapper.unmount()
  }
)

test('nested palettes update without leaking to siblings or replacing control elements', async () => {
  const brand = ref('#409eff')
  const localSkeleton = ref('rgb(240, 10, 60)')
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(ElementThemeScope, { colors: { primary: '#2563eb' } }, () => [
          h(ElButton, { class: 'outside' }, () => 'Outside'),
          h(
            ElementThemeScope,
            {
              mode: 'dark',
              colors: { primary: brand.value, skeletonBg: '#556677' },
            },
            () => [
              h(ElButton, { class: 'inside' }, () => 'Inside'),
              h(C_Skeleton, {
                style: { '--c-skeleton-bg': localSkeleton.value },
              }),
            ]
          ),
        ]),
    }),
    { attachTo: document.body }
  )
  const inside = wrapper.get('.inside').element
  const outside = wrapper.get('.outside').element
  expect(themeToken(inside, '--el-color-primary')).toBe('#409eff')
  expect(themeToken(outside, '--el-color-primary')).toBe('#2563eb')
  brand.value = '#7c3aed'
  localSkeleton.value = ''
  await flushPromises()
  expect(wrapper.get('.inside').element).toBe(inside)
  expect(themeToken(inside, '--el-color-primary')).toBe('#7c3aed')
  expect(themeToken(outside, '--el-color-primary')).toBe('#2563eb')
  expect(
    themeToken(
      wrapper.getComponent(C_Skeleton).element,
      '--c-theme-skeleton-bg'
    )
  ).toBe('#556677')
  wrapper.unmount()
})
