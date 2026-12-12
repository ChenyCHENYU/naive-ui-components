import { describe, expect, test } from 'bun:test'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { useDynamicRows } from '../src/components/C_Table/composables/useDynamicRow'

function setup(confirmDelete = true) {
  const confirmation = ref(confirmDelete)
  const source = shallowRef([{ id: 0 }, { id: 2 }])
  const enabled = ref(true)
  const enableDelete = ref(true)
  const deleted: [number, number][] = []
  const scope = effectScope()
  const rows = scope.run(() =>
    useDynamicRows(source, () => ({
      enabled: enabled.value,
      enableDelete: enableDelete.value,
      confirmDelete: confirmation.value,
      defaultRowData: () => ({ id: 3 }),
      feedback: { success: () => undefined },
      onRowChange: next => {
        source.value = next
      },
      onRowDelete: (row, index) => {
        deleted.push([row.id, index])
      },
    }))
  )!
  rows.selectRow(0)
  return { rows, enabled, enableDelete, confirmation, source, deleted, scope }
}

describe('dynamic row delete confirmation', () => {
  test('enabling confirmation takes effect before the next render', () => {
    const { rows, confirmation, deleted, scope } = setup(false)
    try {
      confirmation.value = true
      rows.deleteRow()
      expect(deleted).toEqual([])
      expect(rows.deleteConfirmVisible.value).toBe(true)
    } finally {
      scope.stop()
    }
  })

  test('changing selection while confirming cannot delete either row', async () => {
    const { rows, source, deleted, scope } = setup()
    try {
      rows.deleteRow()
      expect(rows.deleteConfirmVisible.value).toBe(true)
      rows.selectRow(2)
      rows.confirmDelete()
      expect(source.value.map(row => row.id)).toEqual([0, 2])
      expect(rows.selectedRowKey.value).toBe(2)
      expect(deleted).toEqual([])
      await nextTick()
      expect(rows.deleteConfirmVisible.value).toBe(false)
    } finally {
      scope.stop()
    }
  })

  for (const change of [
    'replacement',
    'removal',
    'disabled',
    'delete disabled',
  ] as const) {
    test(`pending confirmation closes on ${change}`, async () => {
      const { rows, source, deleted, enabled, enableDelete, scope } = setup()
      try {
        rows.deleteRow()
        if (change === 'replacement') source.value = [{ id: 0 }, { id: 2 }]
        if (change === 'removal') source.value = [{ id: 2 }]
        if (change === 'disabled') enabled.value = false
        if (change === 'delete disabled') enableDelete.value = false
        await nextTick()
        expect(rows.deleteConfirmVisible.value).toBe(false)
        rows.confirmDelete()
        expect(deleted).toEqual([])
      } finally {
        scope.stop()
      }
    })
  }

  test('dismissing a dialog or repeating a confirmation cannot remove another row', () => {
    const { rows, source, deleted, scope } = setup()
    try {
      rows.deleteRow()
      rows.deleteConfirmVisible.value = false
      rows.confirmDelete()
      expect(deleted).toEqual([])
      rows.deleteRow()
      source.value = [...source.value].reverse()
      rows.confirmDelete()
      rows.selectRow(2)
      rows.confirmDelete()
      expect(deleted).toEqual([[0, 1]])
      expect(source.value).toEqual([{ id: 2 }])
    } finally {
      scope.stop()
    }
  })

  test('immediate deletion still acts on the selected row', () => {
    const { rows, source, deleted, scope } = setup(false)
    try {
      rows.deleteRow()
      expect(rows.deleteConfirmVisible.value).toBe(false)
      expect(deleted).toEqual([[0, 0]])
      expect(source.value).toEqual([{ id: 2 }])
    } finally {
      scope.stop()
    }
  })
})
