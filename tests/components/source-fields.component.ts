import { flushPromises, mount } from '@vue/test-utils'
import { ElAutocomplete, ElSelectV2 } from 'element-plus'
import { defineComponent, h, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import C_Form from '../../src/components/C_Form/index.vue'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'
import {
  createAutoCompleteField,
  createSelectField,
} from '../../src/components/C_Form/fieldRenderers'
import type { FormOption } from '../../src/components/C_Form/types'
import type { SearchFormItem } from '../../src/components/C_FormSearch/types'
import type { OptionSource } from '../../src/core/optionSource'

interface Location {
  id: number
  code: string
  address: string
}
interface Model {
  warehouse: string
  location: number | null
  text: string
  address: string
}
const rows: Location[] = [{ id: 0, code: '库位零', address: 'A区' }]

function createSource(): OptionSource<Location, number, { warehouse: string }> {
  return {
    debounce: 0,
    minChars: 1,
    request: vi.fn(async () => ({ rows, total: rows.length })),
    value: row => row.id,
    label: row => row.code,
    resolve: async () => rows,
  }
}

test.each(['form', 'search'] as const)(
  '%s 的字段来源接收搜索及模型依赖，自动补全文本可直接清空',
  async kind => {
    const source = createSource()
    const legacyLoader = vi.fn(async () => [])
    const model = ref<Model>({
      warehouse: 'A',
      location: null,
      text: '',
      address: '',
    })
    const fields: FormOption<Model>[] = [
      { type: 'input', prop: 'warehouse' },
      {
        type: 'select',
        prop: 'location',
        asyncOptions: legacyLoader,
        source: values => ({
          ...source,
          filters: { warehouse: values.warehouse },
        }),
      },
      { type: 'autocomplete', prop: 'text', source },
    ]
    const searchFields: SearchFormItem<Model>[] = [
      { type: 'input', prop: 'warehouse' },
      {
        type: 'select',
        prop: 'location',
        source: values => ({
          ...source,
          filters: { warehouse: values.warehouse },
        }),
      },
      { type: 'autocomplete', prop: 'text', source },
    ]
    const wrapper = mount(
      defineComponent(
        () => () =>
          kind === 'form'
            ? h(C_Form<Model>, {
                modelValue: model.value,
                'onUpdate:modelValue': value => {
                  model.value = value
                },
                options: fields,
              })
            : h(C_FormSearch<Model>, {
                modelValue: model.value,
                'onUpdate:modelValue': value => {
                  model.value = value
                },
                formItemList: searchFields,
              })
      )
    )
    await vi.waitFor(() =>
      expect(wrapper.findComponent(ElSelectV2).exists()).toBe(true)
    )
    const select = wrapper.getComponent(ElSelectV2)
    select.vm.$emit('visible-change', true)
    select.props('remoteMethod')?.('零')
    await vi.waitFor(() =>
      expect(source.request).toHaveBeenCalledWith(
        expect.objectContaining({ search: '零', filters: { warehouse: 'A' } })
      )
    )
    expect(legacyLoader).not.toHaveBeenCalled()
    model.value.warehouse = 'B'
    await vi.waitFor(() =>
      expect(source.request).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '零', filters: { warehouse: 'B' } })
      )
    )
    await vi.waitFor(() =>
      expect(wrapper.findComponent(ElAutocomplete).exists()).toBe(true)
    )
    const input = wrapper.getComponent(ElAutocomplete)
    await input.get('input').setValue('自由备注')
    await flushPromises()
    expect(model.value.text).toBe('自由备注')
    await input.get('input').setValue('')
    await flushPromises()
    expect(model.value.text).toBe('')
  }
)

test('表单来源助手从原始记录回填多个字段并在清空时交付 null', async () => {
  const source = createSource()
  const model = ref<Model>({
    warehouse: 'A',
    location: null,
    text: '',
    address: '',
  })
  const onSelect = vi.fn((row: Location | null) => {
    model.value.address = row?.address ?? ''
  })
  const renderers = {
    location: createSelectField({ source, clearable: true, onSelect }),
    text: createAutoCompleteField({
      source,
      onSelect: row => {
        model.value.address = row.address
      },
      'onUpdate:modelValue': value => {
        if (!value) model.value.address = ''
      },
    }),
  }
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(C_Form<Model>, {
          modelValue: model.value,
          'onUpdate:modelValue': value => {
            model.value = value
          },
          options: [
            { type: 'location', prop: 'location' },
            { type: 'text', prop: 'text' },
          ],
          renderers,
        })
    ),
    { attachTo: document.body }
  )
  await vi.waitFor(() =>
    expect(wrapper.findComponent(ElSelectV2).exists()).toBe(true)
  )
  const select = wrapper.getComponent(ElSelectV2)
  select.vm.$emit('visible-change', true)
  select.props('remoteMethod')?.('零')
  await vi.waitFor(() => expect(select.props('options')).toHaveLength(1))
  select.vm.$emit('update:modelValue', 0)
  await flushPromises()
  expect(onSelect).toHaveBeenLastCalledWith(rows[0])
  expect(model.value).toMatchObject({ location: 0, address: 'A区' })
  select.vm.$emit('update:modelValue', null)
  await flushPromises()
  expect(onSelect).toHaveBeenLastCalledWith(null)
  expect(model.value).toMatchObject({ location: null, address: '' })
  await vi.waitFor(() =>
    expect(wrapper.findComponent(ElAutocomplete).exists()).toBe(true)
  )
  const autocomplete = wrapper.getComponent(ElAutocomplete)
  const field = autocomplete.get('input')
  field.element.focus()
  await field.setValue('库')
  const option = () =>
    document.querySelector<HTMLElement>(
      '.el-autocomplete-suggestion [role=option]'
    )
  await vi.waitFor(() => expect(option()?.textContent).toBe('库位零'))
  option()?.click()
  await flushPromises()
  expect(model.value).toMatchObject({ text: '库位零', address: 'A区' })
  await field.setValue('')
  await flushPromises()
  expect(model.value).toMatchObject({ text: '', address: '' })
})

test('已有 select 观察者继续接收解码值，并保留完整 option 第二参数', async () => {
  const observer = vi.fn()
  const option = { value: 0, label: '零', address: 'A区' }
  const wrapper = mount(C_Form<{ location: number | null }>, {
    props: {
      modelValue: { location: null },
      options: [
        {
          type: 'select',
          prop: 'location',
          children: [option],
          attrs: { 'onUpdate:value': observer },
        },
      ],
    },
  })
  await vi.waitFor(() =>
    expect(wrapper.findComponent(ElSelectV2).exists()).toBe(true)
  )
  wrapper.getComponent(ElSelectV2).vm.$emit('update:modelValue', 0)
  expect(observer).toHaveBeenCalledExactlyOnceWith(0, option)
  expect(wrapper.vm.getModel().location).toBe(0)
})
