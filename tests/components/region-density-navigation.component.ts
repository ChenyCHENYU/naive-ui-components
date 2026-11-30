import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, inject, nextTick, reactive, ref } from 'vue'
import C_Density from '../../src/components/C_Density/index.vue'
import C_SectionNav from '../../src/components/C_SectionNav/index.vue'
import { FORM_GLOBAL_CONFIG_KEY } from '../../src/context'
import type { FormConfig } from '../../src/components/C_Form/composables/useFormConfig'
import {
  TABLE_GLOBAL_CONFIG_KEY,
  type TableGlobalConfig,
} from '../../src/components/C_Table/composables/useTableGlobalConfig'

test('nested density is reactive and cannot mutate parent or sibling defaults', async () => {
  const density = ref<'compact' | 'comfortable'>('compact')
  const form = Object.freeze({
    density: 'default' as const,
    size: 'large' as const,
  })
  const table = Object.freeze({
    defaults: Object.freeze({ density: 'default' as const }),
  })
  const Probe = defineComponent({
    setup() {
      const form = inject(FORM_GLOBAL_CONFIG_KEY)!
      const table = inject(TABLE_GLOBAL_CONFIG_KEY)!
      return () =>
        h('span', `${form.density}/${table.defaults?.density}/${form.size}`)
    },
  })
  const Host = defineComponent({
    setup: () => () =>
      h('main', [
        h(
          C_Density,
          { density: density.value },
          {
            default: () => [
              h('div', { class: 'outer' }, h(Probe)),
              h(
                C_Density,
                { density: 'default' },
                { default: () => h('div', { class: 'inner' }, h(Probe)) }
              ),
            ],
          }
        ),
        h('div', { class: 'sibling' }, h(Probe)),
      ]),
  })
  const wrapper = mount(Host, {
    global: {
      provide: {
        [FORM_GLOBAL_CONFIG_KEY as symbol]: form,
        [TABLE_GLOBAL_CONFIG_KEY as symbol]: table,
      },
    },
  })
  expect(wrapper.get('.outer').text()).toBe('compact/compact/large')
  expect(wrapper.get('.inner').text()).toBe('default/default/large')
  expect(wrapper.get('.sibling').text()).toBe('default/default/large')
  density.value = 'comfortable'
  await nextTick()
  expect(wrapper.get('.outer').text()).toBe('comfortable/comfortable/large')
  expect(wrapper.get('.inner').text()).toBe('default/default/large')
  expect(form.density).toBe('default')
  expect(table.defaults.density).toBe('default')
  wrapper.unmount()
})

test('density scopes follow added, replaced and removed parent defaults', async () => {
  const form = reactive<FormConfig>({ size: 'large' })
  const table = reactive<TableGlobalConfig>({
    defaults: { display: { striped: false } },
  })
  const Reader = defineComponent(() => {
    const form = inject(FORM_GLOBAL_CONFIG_KEY)!
    const table = inject(TABLE_GLOBAL_CONFIG_KEY)!
    return () =>
      h(
        'span',
        [
          form.size ?? '-',
          String(table.defaults?.display?.striped),
          table.defaults?.density,
          'persistPrefix' in table ? (table.persistPrefix ?? 'waiting') : '-',
        ].join('/')
      )
  })
  const wrapper = mount(C_Density, {
    props: { density: 'compact' },
    slots: {
      default: () =>
        h(C_Density, { density: 'comfortable' }, { default: () => h(Reader) }),
    },
    global: {
      provide: {
        [FORM_GLOBAL_CONFIG_KEY]: form,
        [TABLE_GLOBAL_CONFIG_KEY]: table,
      },
    },
  })
  expect(wrapper.text()).toBe('large/false/comfortable/-')
  form.size = 'small'
  table.defaults = { display: { striped: true } }
  table.persistPrefix = undefined
  await nextTick()
  expect(wrapper.text()).toBe('small/true/comfortable/waiting')
  table.persistPrefix = 'account-b'
  await nextTick()
  expect(wrapper.text()).toBe('small/true/comfortable/account-b')
  delete form.size
  delete table.persistPrefix
  await nextTick()
  expect(wrapper.text()).toBe('-/true/comfortable/-')
})

test('section navigation skips disabled entries without changing selection on focus alone', async () => {
  const wrapper = mount(C_SectionNav, {
    attachTo: document.body,
    props: {
      modelValue: 'header',
      locale: { locale: 'en-US' },
      items: [
        { key: 'header', label: 'Header' },
        { key: 'locked', label: 'Locked', disabled: true },
        { key: 'items', label: 'Items', errorCount: 3 },
      ],
    },
  })
  const buttons = wrapper.findAll('button')
  expect(wrapper.get('nav').attributes('aria-label')).toBe('Document sections')
  expect(buttons[0].attributes('aria-current')).toBe('location')
  await buttons[0].trigger('keydown', { key: 'ArrowDown' })
  expect(document.activeElement).toBe(buttons[2].element)
  expect(wrapper.emitted('select')).toBeUndefined()
  await buttons[2].trigger('click')
  expect(wrapper.emitted('select')?.[0]).toEqual(['items'])
  expect(wrapper.find('.c-section-nav__count').attributes('aria-label')).toBe(
    '3 errors'
  )
  wrapper.unmount()
})
