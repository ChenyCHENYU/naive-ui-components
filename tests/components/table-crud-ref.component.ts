import { expect, test } from 'vitest'
import {
  computed,
  defineComponent,
  h,
  markRaw,
  nextTick,
  ref,
  shallowRef,
  type Ref,
} from 'vue'
import { mount } from '@vue/test-utils'
import C_Table from '../../src/components/C_Table/index.vue'

function binding(tableRef: Ref<unknown>) {
  return markRaw({
    columns: computed(() => [{ key: 'id', title: 'ID' }]),
    data: ref([{ id: 1 }]),
    loading: ref(false),
    tableRef,
  })
}

test('replacing the CRUD binding transfers ownership to the new ref', async () => {
  const first = binding(ref(null))
  const second = binding(shallowRef(null))
  const active = shallowRef<ReturnType<typeof binding> | undefined>(first)
  const table = mount(
    defineComponent({
      setup: () => () => h(C_Table, { crud: active.value }),
    })
  )
  try {
    expect(first.tableRef.value).toBeTruthy()
    active.value = second
    await nextTick()
    expect(first.tableRef.value).toBeNull()
    expect(second.tableRef.value).toBeTruthy()
    active.value = undefined
    await nextTick()
    expect(second.tableRef.value).toBeNull()
  } finally {
    table.unmount()
  }
})

test('tearing down an older table preserves the newer table using the same CRUD ref', () => {
  const crud = binding(ref(null))
  const first = mount(C_Table, { props: { crud } })
  const second = mount(C_Table, { props: { crud } })
  const current = crud.tableRef.value
  first.unmount()
  expect(current).toBeTruthy()
  expect(crud.tableRef.value).toBe(current)
  second.unmount()
  expect(crud.tableRef.value).toBeNull()
})
