import { expect, test } from 'bun:test'
import { effectScope, nextTick, ref, type VNode } from 'vue'
import { useTableExpand } from '../src/components/C_Table/composables/useTableExpand'

test('selection follows replacements, disabled rows and key edits in the same array', async () => {
  const scope = effectScope()
  const rows = ref([
    { id: 0, locked: false },
    { id: 1, locked: false },
  ])
  const changes: (typeof rows.value)[] = []
  const table = scope.run(() =>
    useTableExpand({
      data: rows,
      rowKey: row => row.id,
      enableSelection: true,
      rowCheckable: row => !row.locked,
      onSelectionChange: (_keys, selected) => changes.push(selected),
    })
  )!
  try {
    table.handleSelectionChange([1, 0])
    const replacement = { id: 0, locked: false }
    rows.value.splice(0, 1, replacement)
    await nextTick()
    expect(changes).toHaveLength(2)
    expect(changes[1][0]).toBe(rows.value[0])
    expect(table.checkedKeys.value).toEqual([1, 0])

    rows.value[1].locked = true
    await nextTick()
    expect(table.checkedKeys.value).toEqual([0])
    expect(changes).toHaveLength(3)
    rows.value[0].id = 2
    await nextTick()
    expect(table.checkedKeys.value).toEqual([])
    expect(changes.at(-1)).toEqual([])

    table.handleSelectionChange([2])
    rows.value.pop()
    await nextTick()
    expect(changes).toHaveLength(5)
    rows.value.pop()
    await nextTick()
    expect(table.selectedRowsCount.value).toBe(0)
    expect(changes).toHaveLength(6)
  } finally {
    scope.stop()
  }
})

test('default detail rendering leaves child eligibility checks to its selection column', async () => {
  const scope = effectScope()
  const children = Array.from({ length: 1000 }, (_, id) => ({ id }))
  let checks = 0
  const rows = ref([{ id: 0 }])
  const table = scope.run(() =>
    useTableExpand({
      data: rows,
      rowKey: row => row.id,
      enableChildSelection: true,
      childRowCheckable: child => {
        checks++
        return child.id !== 0
      },
      onLoadData: () => children,
    })
  )!
  try {
    await table.expandRow(0)
    const column = table.getTableColumns([{ type: 'expand' }])[0] as {
      renderExpand: (row: { id: number }) => VNode
    }
    const detail = column.renderExpand(rows.value[0])
    const nested = (detail.children as VNode[])[1]
    expect(checks).toBe(0)
    expect(nested.props!.columns[0].disabled(children[0])).toBe(true)
    expect(nested.props!.columns[0].disabled(children[1])).toBe(false)
    expect(checks).toBe(2)
  } finally {
    scope.stop()
  }
})

test('temporarily locking interaction preserves checked rows until their data or rule changes', async () => {
  const scope = effectScope()
  const locked = ref(false)
  const rows = ref([{ id: 0, allowed: true }])
  const changes: number[][] = []
  const table = scope.run(() =>
    useTableExpand({
      data: rows,
      rowKey: row => row.id,
      enableSelection: true,
      rowCheckable: row => !locked.value && row.allowed,
      onSelectionChange: (_keys, selected) =>
        changes.push(selected.map(row => row.id)),
    })
  )!
  try {
    table.handleSelectionChange([0])
    locked.value = true
    rows.value.push({ id: 1, allowed: true })
    await nextTick()
    expect(table.checkedKeys.value).toEqual([0])
    locked.value = false
    await nextTick()
    expect(changes).toEqual([[0]])
    rows.value[0].allowed = false
    await nextTick()
    expect(changes).toEqual([[0], []])
  } finally {
    scope.stop()
  }
})
