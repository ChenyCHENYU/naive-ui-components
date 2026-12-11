import {
  ElAvatar,
  ElButton,
  ElCheckbox,
  ElDivider,
  ElForm,
  ElFormItem,
  ElInput,
  ElText,
  ElTooltip,
} from 'element-plus'
import { expect, test, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, KeepAlive, nextTick, reactive, ref } from 'vue'

import Avatar from '../../src/components/C_AvatarGroup/index.vue'
import City from '../../src/components/C_City/index.vue'
import Guide from '../../src/components/C_Guide/index.vue'
import Language from '../../src/components/C_Language/index.vue'
import Login from '../../src/components/C_Login/index.vue'
import Search from '../../src/components/C_GlobalSearch/index.vue'
import { COMPONENT_LOCALE_KEY } from '../../src/context'
import type { ComponentLocale } from '../../src/core/contracts'
const components = {
  ElAvatar,
  ElButton,
  ElCheckbox,
  ElDivider,
  ElForm,
  ElFormItem,
  ElInput,
  ElText,
  ElTooltip,
}
const features = {
  captchaVerify: false,
  socialLogin: false,
  qrcodeLogin: false,
}

test('language menu opens by native button activation and retains its hover shortcut', async () => {
  const wrapper = mount(Language, {
    attachTo: document.body,
    props: {
      modelValue: 'zh-cn',
      options: [
        { key: 'zh-cn', label: '简体中文' },
        { key: 'en', label: 'English' },
      ],
    },
  })
  const button = wrapper.get('button')
  const body = new DOMWrapper(document.body)
  button.element.focus()
  await button.trigger('click', { detail: 0 })
  await vi.waitFor(() =>
    expect(button.attributes('aria-expanded')).toBe('true')
  )
  expect(body.get('.el-dropdown-menu').text()).toContain('English')
  expect(body.get('[aria-current="true"]').text()).toBe('简体中文')
  await button.trigger('keydown', { key: 'Escape' })
  await vi.waitFor(() =>
    expect(button.attributes('aria-expanded')).toBe('false')
  )
  expect(document.activeElement).toBe(button.element)

  await button.trigger('mouseenter')
  await vi.waitFor(() =>
    expect(button.attributes('aria-expanded')).toBe('true')
  )
  await body.findAll('.el-dropdown-menu__item').at(-1)!.trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([['en']])
  expect(wrapper.emitted('change')).toEqual([['en']])
  await vi.waitFor(() =>
    expect(button.attributes('aria-expanded')).toBe('false')
  )
})

test('pending language hover cannot open a menu after a cached page is left', async () => {
  vi.useFakeTimers()
  try {
    const active = ref(true)
    const Screen = defineComponent(
      () => () =>
        h(Language, { options: [{ key: 'en', label: 'English cache probe' }] })
    )
    const Other = defineComponent(() => () => h('div', 'Other screen'))
    const wrapper = mount(
      defineComponent(
        () => () =>
          h(KeepAlive, null, {
            default: () => h(active.value ? Screen : Other),
          })
      ),
      { attachTo: document.body }
    )
    await wrapper.get('button').trigger('mouseenter')
    active.value = false
    await nextTick()
    await vi.advanceTimersByTimeAsync(250)
    expect(document.body.textContent).not.toContain('English cache probe')
    active.value = true
    await nextTick()
    await wrapper.get('button').trigger('click')
    await vi.advanceTimersByTimeAsync(250)
    expect(document.body.textContent).toContain('English cache probe')
  } finally {
    vi.useRealTimers()
  }
})

test('navigation defaults follow isolated application locale, live messages and translator removal', async () => {
  const locale = reactive<ComponentLocale>({ locale: 'en-US', messages: {} })
  const host = {
    setup: () => () =>
      h('div', [
        h(Avatar, {
          items: [
            { id: 1, name: '甲' },
            { id: 2, name: '乙' },
          ],
          max: 1,
        }),
        h(City),
        h(Guide),
        h(Login, { features }),
        h(Search, { options: { menuItems: () => [] } }),
      ]),
  }
  const wrapper = mount(host, {
    global: {
      components,
      provide: { [COMPONENT_LOCALE_KEY as symbol]: locale },
    },
  })
  const independent = mount(Avatar, {
    props: {
      items: [
        { id: 1, name: '甲' },
        { id: 2, name: '乙' },
      ],
      max: 1,
    },
    global: { components },
  })
  expect(
    wrapper.get('.c-avatar-group__overflow').attributes('aria-label')
  ).toBe('Show 1 more avatars')
  expect(wrapper.get('.city-selector-trigger').attributes('aria-label')).toBe(
    'Choose a city'
  )
  expect(wrapper.get('.c-guide-trigger').attributes('aria-label')).toBe(
    'Feature guide'
  )
  expect(wrapper.get('.c-login__submit-btn').text()).toBe('Sign in')
  expect(wrapper.get('.robot-search-trigger').text()).toContain('Search')
  expect(
    independent.get('.c-avatar-group__overflow').attributes('aria-label')
  ).toContain('头像')
  locale.messages!['avatarGroup.more'] = 'Another {count}'
  await flushPromises()
  expect(
    wrapper.get('.c-avatar-group__overflow').attributes('aria-label')
  ).toBe('Another 1')
  delete locale.messages!['avatarGroup.more']
  locale.t = key => `custom:${key}`
  await flushPromises()
  expect(wrapper.get('.c-guide-trigger').attributes('aria-label')).toBe(
    'custom:guide.trigger'
  )
  delete locale.t
  locale.locale = 'zh-CN'
  await flushPromises()
  expect(
    wrapper.get('.c-avatar-group__overflow').attributes('aria-label')
  ).toBe('显示另外 1 个头像')
  expect(wrapper.get('.c-login__submit-btn').text()).toBe('登 录')
  expect(wrapper.get('.robot-search-trigger').text()).toContain('搜索')
})

test('explicit business copy and legacy login translator remain compatible', async () => {
  const legacy = vi.fn((key: string, fallback: string) =>
    key === 'cl_login_btn' ? 'Legacy login' : fallback
  )
  vi.stubGlobal('$t', legacy)
  try {
    const old = mount(Login, { props: { features }, global: { components } })
    expect(old.get('.c-login__submit-btn').text()).toBe('Legacy login')
    const locale = {
      locale: 'en-US' as const,
      messages: { cl_login_btn: 'Application login' },
    }
    const login = mount(Login, {
      props: { features, title: 'Business title' },
      global: {
        components,
        provide: { [COMPONENT_LOCALE_KEY as symbol]: locale },
      },
    })
    expect(login.get('.c-login__submit-btn').text()).toBe('Application login')
    expect(login.get('.c-login__title').text()).toBe('Business title')
    const city = mount(City, {
      props: { placeholder: 'Business city' },
      global: { provide: { [COMPONENT_LOCALE_KEY as symbol]: locale } },
    })
    expect(city.get('.city-selector-trigger').text()).toBe('Business city')
    const guide = mount(Guide, {
      props: { triggerTooltip: 'Business guide' },
      global: {
        components,
        provide: { [COMPONENT_LOCALE_KEY as symbol]: locale },
      },
    })
    expect(guide.get('button').attributes('aria-label')).toBe('Business guide')
    const search = mount(Search, {
      attachTo: document.body,
      props: {
        placeholder: 'Business search',
        options: { menuItems: () => [] },
      },
      global: { provide: { [COMPONENT_LOCALE_KEY as symbol]: locale } },
    })
    await search.vm.openDialog()
    await flushPromises()
    expect(
      document
        .querySelector('input.robot-search-input')
        ?.getAttribute('placeholder')
    ).toBe('Business search')
  } finally {
    vi.unstubAllGlobals()
  }
})
