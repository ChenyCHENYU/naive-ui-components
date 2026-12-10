import { expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import C_Form from '../../src/components/C_Form/index.vue'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'
import type { FormOption } from '../../src/components/C_Form/types'
import type { SearchFormItem } from '../../src/components/C_FormSearch/types'
import type { OptionPage, OptionRequest } from '../../src/core/optionSource'

interface Model {
  warehouse: string
  notes: string
  item: number | null
}

function fixture() {
  const modelValue: Model = { warehouse: 'A', notes: 'old', item: null }
  const request = vi
    .fn<(query: OptionRequest<object>) => Promise<OptionPage<object>>>()
    .mockReturnValue(new Promise(() => {}))
  const source = (model: Readonly<Model>) => ({
    filters: { warehouse: model.warehouse },
    request: (query: OptionRequest<object>) => request(query),
    value: () => 1,
    label: () => 'item',
  })
  const fields = [
    { prop: 'warehouse', type: 'input', placeholder: 'Warehouse' },
    { prop: 'notes', type: 'input', placeholder: 'Notes' },
    { prop: 'item', type: 'select', source, attrs: { show: true, to: false } },
  ] as const
  return { fields, modelValue, request }
}

test('ordinary form inputs keep a different field source request alive', async () => {
  const { fields, modelValue, request } = fixture()
  const options: FormOption<Model>[] = [...fields]
  const form = mount(C_Form<Model>, { props: { options, modelValue } })
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(request).toHaveBeenCalledOnce()

  await form.get('input[placeholder="Notes"]').setValue('edited')
  expect(request).toHaveBeenCalledOnce()
  expect(request.mock.calls[0][0].signal.aborted).toBe(false)

  await form.get('input[placeholder="Warehouse"]').setValue('B')
  await flushPromises()
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][0].signal.aborted).toBe(true)
  expect(request.mock.calls[1][0].filters).toEqual({ warehouse: 'B' })
})

test('search inputs reuse factory callbacks until their linked condition or source changes', async () => {
  const { fields, modelValue, request } = fixture()
  const formItemList: SearchFormItem<Model>[] = [...fields]
  const form = mount(C_FormSearch<Model>, {
    props: { formItemList, modelValue },
  })
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(request).toHaveBeenCalledOnce()

  await form.get('input[placeholder="Notes"]').setValue('edited')
  expect(request).toHaveBeenCalledOnce()
  expect(request.mock.calls[0][0].signal.aborted).toBe(false)

  await form.get('input[placeholder="Warehouse"]').setValue('B')
  await flushPromises()
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][0].signal.aborted).toBe(true)
  expect(request.mock.calls[1][0].filters).toEqual({ warehouse: 'B' })

  const item = fields[2]
  const alternateRequest = vi.fn(async () => ({ rows: [], total: 0 }))
  await form.setProps({
    formItemList: [
      ...formItemList.slice(0, 2),
      {
        ...item,
        source: model => ({ ...item.source(model), request: alternateRequest }),
      },
    ],
  })
  await flushPromises()
  expect(request.mock.calls[1][0].signal.aborted).toBe(true)
  expect(alternateRequest).toHaveBeenCalledOnce()
})
