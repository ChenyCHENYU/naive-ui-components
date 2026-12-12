import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import { h, nextTick } from 'vue'
import TableSurface from '../../src/components/C_Table/components/TableSurface'
import type { DataTableBaseColumn } from '../../src/components/C_Table/tableSurfaceTypes'

test('row expansion respects inline editors, cancelled clicks and per-row expandability', async () => {
  const wrapper = mount(TableSurface, {
    props: {
      data: [{ id: 1 }, { id: 2 }],
      columns: [
        {
          type: 'expand',
          renderExpand: () => 'detail',
          expandable: row => row.id === 1,
        },
        {
          key: 'edit',
          render: () => [
            h('textarea'),
            h('select'),
            h('div', { contenteditable: true }, [h('i')]),
            h('span', { role: 'button' }, [h('b')]),
            h('em', { onClick: (event: MouseEvent) => event.preventDefault() }),
          ],
        },
      ],
      rowKey: row => Number(row.id),
      expandOnClick: true,
    },
  })
  try {
    // A dialog itself may be focusable; only controls inside the row own its clicks.
    wrapper.element.setAttribute('tabindex', '-1')
    const [enabled, disabled] = wrapper.findAll('tbody tr')
    await Promise.all(
      ['textarea', 'select', 'i', 'b', 'em'].map(control =>
        enabled!.get(control).trigger('click')
      )
    )
    await disabled!.get('td').trigger('click')
    expect(wrapper.emitted('update:expanded-row-keys')).toBeUndefined()
    await enabled!.get('td').trigger('click')
    expect(wrapper.emitted('update:expanded-row-keys')).toEqual([[[1]]])
    await wrapper.setProps({ expandedRowKeys: [1] })
    await enabled!.get('.c-table-surface__expand-button').trigger('click')
    expect(wrapper.emitted('update:expanded-row-keys')).toEqual([[[1]], [[]]])
  } finally {
    wrapper.unmount()
  }
})

test('scrolling a virtual viewport reuses the page selection count', async () => {
  const last = 'record-999'
  const wrapper = mount(TableSurface, {
    props: {
      data: Array.from({ length: 1000 }, (_, i) => ({ id: 'record-' + i })),
      columns: [{ type: 'selection' }, { key: 'id', title: 'ID' }],
      rowKey: row => String(row.id),
      checkedRowKeys: [last],
      virtualScroll: true,
      minRowHeight: 30,
      viewportSize: { width: 500, height: 90 },
    },
  })
  try {
    const total = () =>
      wrapper.get('thead .el-checkbox__input').classes('is-indeterminate')
    expect(total()).toBe(true)
    const viewport = wrapper.get('.c-table-surface__viewport')
    const membership = vi.spyOn(Set.prototype, 'has')
    viewport.element.scrollTop = 900
    await viewport.trigger('scroll')
    const visitedOffscreenRow = membership.mock.calls.some(
      ([key]) => key === last
    )
    membership.mockRestore()
    expect(visitedOffscreenRow).toBe(false)
    expect(wrapper.find('[data-row-position="30"]').exists()).toBe(true)
    await wrapper.setProps({ checkedRowKeys: [] })
    expect(total()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

test('only the pointer that began resizing can move, commit or cancel it', async () => {
  const commit = vi.fn()
  const wrapper = mount(TableSurface, {
    props: {
      data: [{ id: 1 }],
      rowKey: row => Number(row.id),
      columns: [{ key: 'id', title: 'ID', width: 100, resizable: true }],
      onUnstableColumnResize: commit,
    },
  })
  try {
    const handle = wrapper.get('[role="separator"]').element
    vi.spyOn(handle.parentElement!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 100, 30)
    )
    const pointer = (
      target: EventTarget,
      type: string,
      id: number,
      x: number
    ) =>
      target.dispatchEvent(
        new PointerEvent(type, { pointerId: id, clientX: x, button: 0 })
      )
    pointer(handle, 'pointerdown', 1, 200)
    pointer(handle, 'pointerdown', 2, 450)
    pointer(window, 'pointermove', 2, 500)
    await nextTick()
    expect(wrapper.get('col').attributes('style')).toContain('100px')
    pointer(window, 'pointercancel', 2, 500)
    pointer(window, 'pointerup', 2, 500)
    expect(commit).not.toHaveBeenCalled()
    pointer(window, 'pointermove', 1, 220)
    await nextTick()
    expect(wrapper.get('col').attributes('style')).toContain('120px')
    pointer(window, 'pointerup', 1, 220)
    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit.mock.calls[0]?.slice(0, 2)).toEqual([120, 120])
    pointer(handle, 'pointerdown', 3, 240)
    pointer(window, 'pointercancel', 3, 260)
    pointer(window, 'pointerup', 3, 270)
    expect(commit).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
  }
})

test('wide bodies keep pinned columns and logical tracks while tiny scrolls skip cell work', async () => {
  const decoration = vi.fn((_row: object, index: number) => ({
    title: 'row-' + index,
  }))
  const render = vi.fn(() => 'cell')
  const columns: DataTableBaseColumn[] = Array.from(
    { length: 500 },
    (_, i) => ({
      key: 'c' + i,
      title: 'C' + i,
      width: 100,
      fixed: i === 0 ? 'left' : i === 499 ? 'right' : undefined,
      cellProps: decoration,
      render,
    })
  )
  const wrapper = mount(TableSurface, {
    props: {
      columns,
      data: Array.from({ length: 8 }, (_, id) => ({ id })),
      rowKey: row => Number(row.id),
      virtualScrollX: true,
      tableLayout: 'fixed',
      viewportSize: { width: 500, height: 360 },
      scrollX: 50000,
    },
  })
  try {
    const row = () => wrapper.get('tbody tr')
    const logicalCount = () =>
      row()
        .findAll('td')
        .reduce((sum, cell) => sum + Number(cell.attributes('colspan') ?? 1), 0)
    expect(row().findAll('td').length).toBeLessThan(12)
    expect(logicalCount()).toBe(500)
    expect(decoration.mock.calls.length).toBeLessThan(80)
    decoration.mockClear()
    render.mockClear()
    const viewport = wrapper.get('.c-table-surface__viewport')
    const scroll = async (left: number) => {
      viewport.element.scrollLeft = left
      await viewport.trigger('scroll')
    }
    await scroll(1)
    expect(decoration).not.toHaveBeenCalled()
    expect(render).not.toHaveBeenCalled()
    await scroll(20000)
    expect(logicalCount()).toBe(500)
    expect(row().find('[data-col-key="c0"]').exists()).toBe(true)
    expect(row().find('[data-col-key="c499"]').exists()).toBe(true)
    expect(row().find('[data-col-key="c200"]').text()).toBe('cell')
    expect(row().get('[data-col-key="c200"]').attributes('aria-colindex')).toBe(
      '201'
    )
    expect(row().get('[data-col-key="c200"]').attributes('title')).toBe('row-0')
    expect(row().find('[data-col-key="c1"]').exists()).toBe(false)
    expect(row().findAll('td').length).toBeLessThan(14)
    // Body merges may originate outside the viewport; keep the native span model.
    await wrapper.setProps({
      columns: [{ ...columns[0]!, colSpan: () => 3 }, ...columns.slice(1)],
    })
    expect(row().get('[data-col-key="c0"]').attributes('colspan')).toBe('3')
    expect(logicalCount()).toBe(500)
    expect(row().find('[data-col-key="c2"]').exists()).toBe(false)
    await wrapper.setProps({
      columns: [
        { ...columns[0]!, rowSpan: (_, i) => (i === 0 ? 2 : 1) },
        ...columns.slice(1),
      ],
    })
    expect(row().get('[data-col-key="c0"]').attributes('rowspan')).toBe('2')
    expect(
      wrapper.findAll('tbody tr')[1]!.find('[data-col-key="c0"]').exists()
    ).toBe(false)
    await wrapper.setProps({ columns, virtualScrollX: false })
    expect(row().findAll('td')).toHaveLength(500)
    await scroll(42000)
    await wrapper.setProps({ virtualScrollX: true })
    expect(row().get('[data-col-key="c420"]').text()).toBe('cell')
  } finally {
    wrapper.unmount()
  }
})

test.each([true, false])(
  'merged heading uses its owning track width even when col boxes are unavailable (measurable=%s)',
  async measurable => {
    const commit = vi.fn()
    const wrapper = mount(TableSurface, {
      props: {
        data: [{ id: 1 }],
        rowKey: row => Number(row.id),
        columns: [
          { key: 'leading', title: '#', width: 40 },
          {
            key: 'a',
            title: 'Pair',
            width: '35%',
            titleColSpan: 2,
            resizable: true,
          },
          { key: 'b', title: 'B', width: '65%' },
        ],
        onUnstableColumnResize: commit,
      },
    })
    const nativeCell = vi
      .spyOn(HTMLTableCellElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLTableCellElement) {
        if (this.tagName === 'TH') return new DOMRect(0, 0, 300, 30)
        const isSecondTrack =
          this.previousElementSibling?.getAttribute('colspan') === '1'
        return new DOMRect(0, 0, isSecondTrack ? 105 : 40, 30)
      })
    try {
      const groupsBefore = wrapper.findAll('tbody').length
      const handle = wrapper.get('[role="separator"]').element
      vi.spyOn(
        wrapper.findAll('col')[1]!.element,
        'getBoundingClientRect'
      ).mockReturnValue(new DOMRect(0, 0, measurable ? 105 : 0, 30))
      handle.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 1,
          clientX: 300,
          button: 0,
        })
      )
      window.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 320 })
      )
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit.mock.calls[0]?.slice(0, 2)).toEqual([125, 125])
      expect(commit.mock.calls[0]?.[2].key).toBe('a')
      expect(nativeCell.mock.calls.length).toBe(measurable ? 0 : 1)
      expect(wrapper.findAll('tbody')).toHaveLength(groupsBefore)
    } finally {
      nativeCell.mockRestore()
      wrapper.unmount()
    }
  }
)

test('mixed percentage and numeric columns retain visible values after horizontal scrolling', async () => {
  const wrapper = mount(TableSurface, {
    props: {
      data: [{ id: 1, factory: '钢厂', order: 'SO-001' }],
      rowKey: row => Number(row.id),
      columns: [
        { key: 'factory', title: '厂别', width: '50%' },
        { key: 'order', title: '订单', width: 120 },
      ],
      virtualScrollX: true,
      tableLayout: 'fixed',
      scrollX: 1000,
      viewportSize: { width: 300, height: 90 },
    },
  })
  try {
    const viewport = wrapper.get('.c-table-surface__viewport')
    viewport.element.scrollLeft = 700
    await viewport.trigger('scroll')
    expect(wrapper.get('td[data-col-key="order"]').text()).toBe('SO-001')
  } finally {
    wrapper.unmount()
  }
})

test('enabling vertical virtualization preserves the current viewport after native scrolling', async () => {
  const wrapper = mount(TableSurface, {
    props: {
      data: Array.from({ length: 200 }, (_, id) => ({ id })),
      rowKey: row => Number(row.id),
      columns: [{ key: 'id', title: 'ID' }],
      virtualScroll: false,
      minRowHeight: 30,
      viewportSize: { width: 200, height: 90 },
    },
  })
  try {
    const viewport = wrapper.get('.c-table-surface__viewport')
    viewport.element.scrollTop = 3000
    await viewport.trigger('scroll')
    await wrapper.setProps({ virtualScroll: true })
    expect(wrapper.find('tr[data-row-position="100"]').exists()).toBe(true)
    expect(wrapper.find('tr[data-row-position="0"]').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

test('grouped headings preserve title callbacks and keep sort controls and aria state in sync', async () => {
  const wrapper = mount(TableSurface, {
    props: {
      data: [{ id: 1, amount: 0 }],
      rowKey: row => Number(row.id),
      columns: [
        {
          key: 'metrics',
          title: (group: { children: unknown[] }) =>
            `Metrics (${group.children.length})`,
          children: [
            { key: 'id', title: 'ID' },
            {
              key: 'amount',
              title: (column: DataTableBaseColumn) => String(column.key),
              sorter: true,
              renderSorterIcon: ({ order }) => order || 'unsorted',
            },
          ],
        },
      ],
    },
  })
  try {
    const group = wrapper.get('th[data-col-key="metrics"]')
    const heading = wrapper.get('th[data-col-key="amount"]')
    expect(group.text()).toBe('Metrics (2)')
    expect(group.attributes('scope')).toBe('colgroup')
    expect(group.attributes('aria-sort')).toBeUndefined()
    expect(heading.attributes('aria-sort')).toBe('none')
    const button = heading.get('button')
    expect(button.text()).toBe('amountunsorted')
    await button.trigger('click')
    expect(heading.attributes('aria-sort')).toBe('ascending')
    expect(button.text()).toBe('amountascend')
    expect(wrapper.get('td[data-col-key="amount"]').text()).toBe('0')
  } finally {
    wrapper.unmount()
  }
})
