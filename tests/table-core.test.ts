import { describe, expect, test } from 'bun:test'
import { computed, effectScope, h, nextTick, ref, type VNode } from 'vue'
import { useCellEdit } from '../src/components/C_Table/composables/useCellEdit'
import { useCrossPageSelection } from '../src/components/C_Table/composables/useCrossPageSelection'
import { useModalEdit } from '../src/components/C_Table/composables/useModalEdit'
import { usePagination } from '../src/components/C_Table/composables/usePagination'
import { useRowEdit } from '../src/components/C_Table/composables/useRowEdit'
import { useTableQuery } from '../src/components/C_Table/composables/useTableQuery'
import { useTableExpand } from '../src/components/C_Table/composables/useTableExpand'
import { useTableActions } from '../src/components/C_Table/composables/useTableActions'
import { nativeSummary } from '../src/components/C_Table/composables/nativeColumnLayout'
import {
  collectTreeBranchKeys,
  validateTableRowKeys,
} from '../src/components/C_Table/helpers'
import { mergeGlobalConfig } from '../src/components/C_Table/composables/useTableGlobalConfig'
import { resolveConfig } from '../src/components/C_Table/composables/useTableConfig'
import type {
  DataRecord,
  PaginationConfig,
  TableColumn,
} from '../src/components/C_Table/types'

const rows = (count: number): DataRecord[] =>
  Array.from({ length: count }, (_, id) => ({ id, name: `row-${id}` }))

describe('C_Table remote query controller', () => {
  test('latest request wins and stale requests receive an abort signal', async () => {
    const signals: AbortSignal[] = []
    const resolvers: Array<
      (value: { data: DataRecord[]; total: number }) => void
    > = []
    const scope = effectScope()
    const query = scope.run(() =>
      useTableQuery<DataRecord, { keyword: string }>({
        immediate: false,
        initialQuery: { keyword: '' },
        request: ({ signal }) => {
          signals.push(signal)
          return new Promise(resolve => resolvers.push(resolve))
        },
      })
    )!

    const first = query.execute()
    const second = query.execute()
    expect(signals[0].aborted).toBe(true)
    resolvers[0]({ data: [{ id: 'stale' }], total: 1 })
    resolvers[1]({ data: [{ id: 'latest' }], total: 1 })
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    expect(query.data.value).toEqual([{ id: 'latest' }])
    scope.stop()
  })
})

describe('C_Table row-key contract', () => {
  test('default-expand-all collects only parent rows and tolerates cycles', () => {
    interface TreeRow {
      id: number
      children?: TreeRow[]
    }
    const root: TreeRow = { id: 1 }
    const branch: TreeRow = { id: 2, children: [{ id: 3 }] }
    root.children = [branch]
    branch.children?.push(root)
    expect(collectTreeBranchKeys([root], 'children', row => row.id)).toEqual([
      1, 2,
    ])
  })

  test('reports missing, duplicate, and throwing row-key resolvers', () => {
    const data = [{ id: 1 }, { id: 1 }, {}, { id: 4 }]
    const issues = validateTableRowKeys(data, row => {
      if (row.id === 4) throw new Error('bad key')
      return row.id
    })

    expect(issues.map(issue => issue.type)).toEqual([
      'duplicate',
      'missing',
      'error',
    ])
    expect(issues[0]?.firstIndex).toBe(0)
  })
})

describe('C_Table summary contract', () => {
  test('passes the keyed summary row directly to Naive UI', () => {
    const result = { name: { value: '合计' }, amount: { value: 0 } }
    const render = () => result
    const summary = nativeSummary(render, undefined)!
    expect(summary).toBe(render)
    expect(summary([{ id: 1 }])).toBe(result)
  })

  test('preserves keyed totals and original spans when the native canvas has a gap', () => {
    const result = { name: { value: '合计', colSpan: 2 }, amount: { value: 0 } }
    const summary = nativeSummary(() => result, {
      index: 1,
      keys: ['name', 'amount'],
    })!
    const projected = summary([{ id: 1 }])
    expect(projected).toEqual({
      name: { value: '合计', colSpan: 3 },
      amount: { value: 0 },
    })
    expect(result.name.colSpan).toBe(2)
    expect(projected).not.toBe(result)
  })
})

describe('C_Table global defaults', () => {
  test('merges nested defaults without replacing local section values', () => {
    const merged = mergeGlobalConfig(
      {
        display: { striped: false },
        pagination: { enabled: true, remote: true },
      },
      {
        defaults: {
          display: { bordered: false, striped: true },
          pagination: { enabled: true, pageSize: 50 },
          validateRowKeys: false,
        },
      }
    )

    expect(merged.display).toEqual({ bordered: false, striped: false })
    expect(merged.pagination).toEqual({
      enabled: true,
      pageSize: 50,
      remote: true,
    })
    expect(merged.validateRowKeys).toBe(false)
  })
})

describe('C_Table toolbar actions', () => {
  test('keeps the shared C_ActionBar model on both toolbar sides', () => {
    const add = { key: 'add', onClick: () => undefined }
    const refresh = { key: 'refresh', onClick: () => undefined }
    const resolved = resolveConfig({
      toolbar: {
        actions: [add],
        rightActions: [refresh],
        actionBar: { compact: true },
      },
    })

    expect(resolved.toolbarActions).toEqual([add])
    expect(resolved.toolbarRightActions).toEqual([refresh])
    expect(resolved.toolbarActionBarConfig).toEqual({ compact: true })
  })
})

describe('C_Table delete action contract', () => {
  test('does not report success or delete the row when CRUD returns an error', async () => {
    const row = { id: 1 }
    const error = new Error('delete rejected')
    const notifications: string[] = []
    const deleted: number[] = []
    const feedback = {
      confirm: () => true,
      success: (message: string) => notifications.push(`success:${message}`),
      error: (message: string) => notifications.push(`error:${message}`),
    }
    const makeActions = (result: unknown, feedbackHandled: boolean) => {
      const deleteAction = async () => result
      return useTableActions({
        actions: computed(() => ({ delete: deleteAction })),
        config: ref({ editable: false, editMode: 'none', feedback }),
        tableManager: {
          editStates: {
            modalEdit: { startEdit: () => undefined },
            rowEdit: {
              isEditingRow: () => false,
              startEditRow: () => undefined,
              cancelEditRow: () => undefined,
              saveEditRow: async () => undefined,
            },
          },
        },
        rowKey: current => current.id,
        onRowDeleted: current => deleted.push(current.id),
        isDeleteFeedbackHandled: () => feedbackHandled,
      })
    }
    const clickDelete = async (result: unknown, feedbackHandled: boolean) => {
      const vnode = makeActions(result, feedbackHandled).renderActions(
        row,
        0
      ) as VNode
      const buttons = (vnode.children as { default: () => VNode[] }).default()
      buttons[0]?.props?.onClick()
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    await clickDelete({ data: null, error }, true)
    expect(notifications).toEqual([])
    expect(deleted).toEqual([])

    await clickDelete({ data: null, error }, false)
    expect(notifications).toEqual(['error:删除失败'])
    expect(deleted).toEqual([])

    notifications.length = 0
    await clickDelete({ data: { success: true }, error: null }, true)
    expect(notifications).toEqual([])
    expect(deleted).toEqual([1])

    notifications.length = 0
    await clickDelete(undefined, false)
    expect(notifications).toEqual(['success:删除成功'])
    expect(deleted).toEqual([1, 1])
  })
})

describe('C_Table async expansion', () => {
  test('pending expansion renders the supplied status and clears it when data arrives', async () => {
    const row = { id: 1, name: 'parent' }
    let resolveLoad: (rows: DataRecord[]) => void = () => undefined
    const expanded = useTableExpand({
      data: ref([row]),
      rowKey: value => value.id,
      onLoadData: () =>
        new Promise<DataRecord[]>(resolve => {
          resolveLoad = resolve
        }),
      renderLoading: () => h('span', { role: 'status' }, 'Loading children'),
    })
    const column = expanded.getTableColumns([{ type: 'expand' }])[0] as {
      renderExpand: (record: typeof row) => VNode
    }
    const pending = expanded.expandRow(1)
    expect(expanded.expandedKeys.value).toEqual([1])
    const loadingView = column.renderExpand(row)
    const children = loadingView.children as VNode[]
    expect(children[0].props?.role).toBe('status')
    expect(children[0].children).toBe('Loading children')

    resolveLoad([{ id: 'child', name: 'Ready' }])
    await pending
    const loadedView = column.renderExpand(row)
    expect(expanded.loadingMap.value.get(1)).toBe(false)
    expect((loadedView.children as VNode[])[0].props?.role).toBeUndefined()
    expect(expanded.expandDataMap.value.get(1)).toEqual([
      { id: 'child', name: 'Ready' },
    ])
    const childTable = (loadedView.children as VNode[])[1]
    const childColumns = childTable.props?.columns as Array<{
      align: string
      titleAlign: string
    }>
    expect(childColumns.length).toBeGreaterThan(0)
    expect(
      childColumns.every(
        column => column.align === 'center' && column.titleAlign === 'center'
      )
    ).toBe(true)
  })

  test('deduplicates pending loads and a later collapse wins the race', async () => {
    const data = ref([{ id: 1, name: 'parent' }])
    let resolveLoad: (rows: DataRecord[]) => void = () => undefined
    let calls = 0
    const expanded = useTableExpand({
      data,
      rowKey: row => row.id as number,
      onLoadData: () => {
        calls += 1
        return new Promise<DataRecord[]>(resolve => {
          resolveLoad = resolve
        })
      },
    })

    const first = expanded.expandRow(1)
    const second = expanded.expandRow(1)
    expect(calls).toBe(1)
    expect(expanded.expandedKeys.value).toEqual([1])
    expanded.collapseAll()
    resolveLoad([{ id: 'child' }])
    await Promise.all([first, second])

    expect(expanded.expandedKeys.value).toEqual([])
    expect(expanded.expandDataMap.value.get(1)).toEqual([{ id: 'child' }])
  })

  test('controlled expansion can collapse before a pending response arrives', async () => {
    const row = { id: 1 }
    let resolveLoad: (rows: DataRecord[]) => void = () => undefined
    const events: Array<Array<string | number>> = []
    const expanded = useTableExpand({
      data: ref([row]),
      rowKey: value => value.id,
      onLoadData: () =>
        new Promise<DataRecord[]>(resolve => {
          resolveLoad = resolve
        }),
      onExpandChange: keys => events.push([...keys]),
    })
    const pending = expanded.handleExpandChange([1])
    expect(expanded.expandedKeys.value).toEqual([1])
    expect(expanded.loadingMap.value.get(1)).toBe(true)
    await expanded.handleExpandChange([])
    expect(expanded.expandedKeys.value).toEqual([])
    resolveLoad([{ id: 'child' }])
    await pending
    expect(expanded.expandedKeys.value).toEqual([])
    expect(events).toEqual([[]])
  })
})

describe('C_Table pagination', () => {
  test('paginates local data without snapping user state back', async () => {
    const data = ref(rows(5))
    const config = ref<PaginationConfig | null>({
      enabled: true,
      page: 1,
      pageSize: 2,
    })
    const events: Array<[number, number]> = []
    const scope = effectScope()
    const pagination = scope.run(() =>
      usePagination({
        data,
        config,
        emit: (_event, page, pageSize) => events.push([page, pageSize]),
      })
    )!

    expect(pagination.paginatedData.value.map(row => row.id)).toEqual([0, 1])
    pagination.handlePageChange(2)
    await nextTick()
    expect(pagination.currentPage.value).toBe(2)
    expect(pagination.paginatedData.value.map(row => row.id)).toEqual([2, 3])
    expect(events).toEqual([[2, 2]])

    config.value = { ...config.value!, page: 3 }
    await nextTick()
    expect(pagination.paginatedData.value.map(row => row.id)).toEqual([4])
    scope.stop()
  })

  test('keeps remote page data intact and uses the server total', () => {
    const data = ref(rows(2))
    const scope = effectScope()
    const pagination = scope.run(() =>
      usePagination({
        data,
        config: computed(() => ({
          enabled: true,
          remote: true,
          page: 2,
          pageSize: 2,
          total: 20,
        })),
      })
    )!

    expect(pagination.paginatedData.value).toHaveLength(2)
    expect(pagination.paginationConfig.value?.itemCount).toBe(20)
    expect(pagination.getTotalPages()).toBe(10)
    scope.stop()
  })

  test('clamps a restored remote page when the server total is known and keeps user navigation', async () => {
    const config = ref<PaginationConfig>({
      enabled: true,
      remote: true,
      page: 5,
      pageSize: 10,
    })
    const events: number[] = []
    const scope = effectScope()
    try {
      const pager = scope.run(() =>
        usePagination({
          config,
          data: ref(rows(2)),
          emit: (_, page) => events.push(page),
        })
      )!
      expect(pager.currentPage.value).toBe(5)
      config.value.pageSize = 20
      await nextTick()
      expect(pager.currentPage.value).toBe(5)
      config.value.total = 55
      await nextTick()
      expect(pager.currentPage.value).toBe(3)
      pager.handlePageChange(2)
      config.value.total = 80
      await nextTick()
      expect(pager.currentPage.value).toBe(2)
      config.value.total = 0
      await nextTick()
      expect(pager.currentPage.value).toBe(1)
      expect(events).toEqual([3, 2, 1])
    } finally {
      scope.stop()
    }
  })

  test('clamps an invalid page after local data shrinks', async () => {
    const data = ref(rows(5))
    const events: Array<[number, number]> = []
    const scope = effectScope()
    const pagination = scope.run(() =>
      usePagination({
        data,
        config: ref({ enabled: true, page: 3, pageSize: 2 }),
        emit: (_event, page, pageSize) => events.push([page, pageSize]),
      })
    )!

    data.value = rows(1)
    await nextTick()
    expect(pagination.currentPage.value).toBe(1)
    expect(events.at(-1)).toEqual([1, 2])
    scope.stop()
  })
})

describe('C_Table editing', () => {
  test('custom row edit actions replace the internal editor and receive row context', async () => {
    const row = { id: 7, name: 'custom' }
    const calls: Array<[typeof row, number]> = []
    let internalEditCalls = 0
    const actions = useTableActions({
      actions: computed(() => ({
        edit: async (currentRow: typeof row, index: number) => {
          calls.push([currentRow, index])
        },
      })),
      config: ref({ editable: true, editMode: 'row' }),
      tableManager: {
        editStates: {
          modalEdit: {
            startEdit: () => {
              internalEditCalls += 1
            },
          },
          rowEdit: {
            isEditingRow: () => false,
            startEditRow: () => {
              internalEditCalls += 1
            },
            cancelEditRow: () => undefined,
            saveEditRow: async () => undefined,
          },
        },
      },
      rowKey: currentRow => currentRow.id,
    })

    const container = actions.renderActions(row, 3) as VNode
    const buttons = (container.children as { default: () => VNode[] }).default()
    expect(buttons).toHaveLength(1)
    buttons[0]?.props?.onClick()
    await Promise.resolve()

    expect(calls).toEqual([[row, 3]])
    expect(internalEditCalls).toBe(0)
  })

  test('row editing supports key 0 and preserves structured values', async () => {
    const source = [
      {
        id: 0,
        name: 'before',
        createdAt: new Date('2026-08-31T00:00:00.000Z'),
        meta: { active: true },
      },
    ]
    const saves: DataRecord[] = []
    const editor = useRowEdit({
      data: () => source,
      rowKey: row => row.id as number,
      onSave: row => saves.push(row),
    })

    expect(editor.startEditRow(0)).toBe(true)
    const editing = editor.getEditingRowData(0)!
    expect(editing.createdAt).toEqual(source[0].createdAt)
    expect(editing.createdAt).not.toBe(source[0].createdAt)
    ;(editing.meta as { active: boolean }).active = false
    expect(source[0].meta.active).toBe(true)

    editor.updateEditingRowData(0, 'name', 'after')
    await editor.saveEditRow()
    expect(saves[0].name).toBe('after')
    expect(editor.editingRowKey.value).toBeNull()
  })

  test('row validation handles callback errors and keeps invalid edit state', async () => {
    const source = [{ id: 0, name: 'before' }]
    const columns: TableColumn[] = [
      {
        key: 'name',
        title: '名称',
        editProps: {
          rules: [
            {
              validator: (_rule, value, callback) => {
                if (value === 'invalid') callback(new Error('名称不可用'))
              },
            },
          ],
        },
      },
    ]
    const editor = useRowEdit({
      data: () => source,
      rowKey: row => row.id as number,
      columns: () => columns,
    })

    editor.startEditRow(0)
    editor.updateEditingRowData(0, 'name', 'invalid')
    expect(await editor.validateRow()).toBe(false)
    expect(editor.validationErrors.value).toEqual([
      { field: 'name', message: '名称不可用' },
    ])
    expect(editor.editingRowKey.value).toBe(0)
  })

  test('cell editing supports key 0 and collision-safe cache keys', async () => {
    const source = [{ id: 0, 'a-b': 'before' }]
    let saved: DataRecord | undefined
    const editor = useCellEdit({
      data: () => source,
      rowKey: row => row.id as number,
      onSave: row => {
        saved = row
      },
    })

    expect(editor.startEditCell(0, 'a-b')).toBe(true)
    editor.updateEditingCellValue(0, 'a-b', 'after')
    await editor.saveEditCell()
    expect(saved?.['a-b']).toBe('after')
    expect(editor.editingCell.value.rowKey).toBeNull()
  })

  test('modal editing retains data after a failed save and supports key 0', async () => {
    const source = [
      { id: 0, date: new Date('2026-08-31T00:00:00.000Z'), name: 'before' },
    ]
    let shouldFail = true
    const editor = useModalEdit({
      data: () => source,
      rowKey: row => row.id,
      onSave: async () => {
        if (shouldFail) throw new Error('network')
      },
    })

    expect(editor.startEdit(0)).toBe(true)
    expect(editor.editingRowIndex.value).toBe(0)
    expect(editor.editingData.value.date).toEqual(source[0].date)
    await expect(editor.saveEdit()).rejects.toThrow('network')
    expect(editor.isModalVisible.value).toBe(true)
    expect(editor.editingRowKey.value).toBe(0)

    shouldFail = false
    await editor.saveEdit()
    expect(editor.isModalVisible.value).toBe(false)
    expect(editor.editingRowKey.value).toBeNull()
  })
})

describe('C_Table cross-page selection', () => {
  test('reacts to enable and max-selection changes', async () => {
    const config = ref({ enabled: true, maxSelection: 3 })
    const scope = effectScope()
    const selection = scope.run(() =>
      useCrossPageSelection({
        allData: ref(rows(5)),
        rowKey: row => row.id as number,
        config,
      })
    )!

    selection.selectAll()
    expect([...selection.selectedKeys.value]).toEqual([0, 1, 2])
    selection.unselect(1)
    expect(selection.select(3)).toBe(true)
    expect([...selection.selectedKeys.value]).toEqual([0, 2, 3])
    expect(selection.select(4)).toBe(false)
    config.value.maxSelection = 1
    await nextTick()
    expect([...selection.selectedKeys.value]).toEqual([0])
    config.value.enabled = false
    await nextTick()
    expect(selection.selectedCount.value).toBe(0)
    scope.stop()
  })
})
