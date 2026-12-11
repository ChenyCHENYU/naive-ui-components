import { describe, expect, test, vi } from 'vitest'
import { computed, defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import TableSurface from '../../src/components/C_Table/components/TableSurface'
import TablePagination from '../../src/components/C_Table/components/TablePagination'
import { ElInput } from 'element-plus'
import C_Table from '../../src/components/C_Table/index.vue'
import C_ActionBar from '../../src/components/C_ActionBar/index.vue'
import type { TableInstance } from '../../src/components/C_Table/types'

describe('C_Table density and mode integration', () => {
  test('row selection and row-data refresh retain the native theme override reference', async () => {
    const wrapper = mount(C_Table, {
      props: {
        columns: [{ type: 'selection' }, { key: 'name', title: 'Name' }],
        data: [{ id: 1, name: 'One' }],
        config: {
          density: 'compact',
          pagination: false,
          toolbar: { show: false },
        },
      },
    })
    await flushPromises()
    const initial = wrapper.getComponent(TableSurface).props('themeOverrides')
    await wrapper
      .findAll<HTMLInputElement>('.el-checkbox input')[1]
      .setValue(
        !wrapper.findAll<HTMLInputElement>('.el-checkbox input')[1].element
          .checked
      )
    expect(wrapper.getComponent(TableSurface).props('themeOverrides')).toBe(
      initial
    )
    await wrapper.setProps({
      data: [
        { id: 1, name: 'Refreshed' },
        { id: 2, name: 'Two' },
      ],
    })
    await flushPromises()
    expect(wrapper.getComponent(TableSurface).props('themeOverrides')).toBe(
      initial
    )
  })

  test('compact supplies native small cell padding while a later default density restores native padding', async () => {
    const wrapper = mount(C_Table, {
      props: {
        columns: [{ key: 'name', title: 'Name' }],
        data: [{ id: 1, name: 'One' }],
        config: {
          density: 'compact',
          pagination: false,
          toolbar: { show: false },
        },
      },
    })
    await flushPromises()
    const table = wrapper.getComponent(TableSurface)
    const value = (name: string) => table.element.style.getPropertyValue(name)
    expect(table.props('size')).toBe('small')
    expect(value('--c-table-cell-padding')).toBe('2px 8px')
    expect(value('--c-table-header-padding')).toBe('4px 8px')
    await wrapper.setProps({
      config: {
        density: 'default',
        pagination: false,
        toolbar: { show: false },
      },
    })
    expect(table.props('size')).toBe('medium')
    expect(value('--c-table-cell-padding')).toBe('6px 10px')
    expect(value('--c-table-header-padding')).toBe('7px 10px')
  })

  test.each(['config', 'attrs'] as const)(
    'explicit %s large size takes priority over compact padding',
    async source => {
      const wrapper = mount(C_Table, {
        props: {
          columns: [{ key: 'name', title: 'Name' }],
          data: [{ id: 1, name: 'One' }],
          config: {
            density: 'compact',
            pagination: false,
            toolbar: { show: false },
            ...(source === 'config' ? { display: { size: 'large' } } : {}),
          },
        },
        attrs: source === 'attrs' ? { size: 'large' } : {},
      })
      await flushPromises()
      const table = wrapper.getComponent(TableSurface)
      expect(table.props('size')).toBe('large')
      expect(
        table.element.style.getPropertyValue('--c-table-cell-padding')
      ).toBe('9px 12px')
      expect(
        table.element.style.getPropertyValue('--c-table-header-padding')
      ).toBe('9px 12px')
    }
  )

  test('compact padding retains explicit instance and reactive theme override priorities', async () => {
    const padding = ref('6px 14px')
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h(C_Table, {
            columns: [{ key: 'name', title: 'Name' }],
            data: [{ id: 1, name: 'One' }],
            config: {
              density: 'compact',
              pagination: false,
              toolbar: { show: false },
            },
            'theme-overrides': {
              tdPaddingSmall: '3px 14px',
              thPaddingSmall: padding.value,
            },
          }),
      })
    )
    await flushPromises()
    const table = wrapper.getComponent(TableSurface)
    expect(table.element.style.getPropertyValue('--c-table-cell-padding')).toBe(
      '3px 14px'
    )
    expect(
      table.element.style.getPropertyValue('--c-table-header-padding')
    ).toBe('6px 14px')
    padding.value = '9px 14px'
    await flushPromises()
    expect(
      table.element.style.getPropertyValue('--c-table-header-padding')
    ).toBe('9px 14px')
  })

  test('compact geometry and explicit instance colors remain isolated across sibling grids', async () => {
    const tableProps = {
      columns: [{ key: 'name', title: 'Name' }],
      data: [{ id: 1, name: 'One' }],
      config: { density: 'compact' as const, pagination: false as const },
    }
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h('section', [
            h(C_Table, {
              ...tableProps,
              class: 'compact-a',
              themeOverrides: { tdColor: '#102030' },
            }),
            h(C_Table, {
              ...tableProps,
              class: 'compact-b',
              themeOverrides: {
                tdPaddingSmall: '9px 14px',
                tdColor: '#506070',
              },
            }),
            h(TableSurface, {
              class: 'native-sibling',
              columns: [{ key: 'name', title: 'Name' }],
              data: [{ id: 1, name: 'One' }],
              rowKey: row => Number(row.id),
              size: 'small',
            }),
          ]),
      })
    )
    await flushPromises()
    const value = (selector: string, name: string) =>
      wrapper.get<HTMLElement>(selector).element.style.getPropertyValue(name)
    expect(value('.compact-a', '--c-table-cell-padding')).toBe('2px 8px')
    expect(value('.compact-a', '--c-table-header-padding')).toBe('4px 8px')
    expect(value('.compact-a', '--c-table-body-bg')).toBe('#102030')
    expect(value('.compact-b', '--c-table-cell-padding')).toBe('9px 14px')
    expect(value('.compact-b', '--c-table-body-bg')).toBe('#506070')
    expect(value('.native-sibling', '--c-table-cell-padding')).toBe('3px 8px')
    expect(value('.native-sibling', '--c-table-body-bg')).toBe('')
  })

  test('CRUD persistence adapters do not execute until confirmation; explicit edit launchers win', async () => {
    const persistenceAdapter = vi.fn()
    const save = vi.fn()
    const override = vi.fn()
    const crud = {
      data: ref([{ id: 1, name: 'Original' }]),
      loading: ref(false),
      columns: computed(() => [{ key: 'name', title: 'Name' }]),
      actions: computed(() => ({ edit: persistenceAdapter })),
      save,
    }
    const wrapper = mount(C_Table, {
      props: {
        crud,
        config: { edit: 'row', pagination: false, toolbar: { show: false } },
      },
    })
    await wrapper.get('[title="编辑"]').trigger('click')
    await flushPromises()
    expect(
      wrapper.getComponent(TableSurface).findComponent(ElInput).exists()
    ).toBe(true)
    expect(persistenceAdapter).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    wrapper
      .getComponent(TableSurface)
      .getComponent(ElInput)
      .vm.$emit('update:modelValue', 'Changed')
    await (wrapper.vm as unknown as TableInstance).saveEdit()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0]).toMatchObject({ id: 1, name: 'Changed' })
    expect(persistenceAdapter).not.toHaveBeenCalled()
    await wrapper.setProps({
      config: { edit: 'row', actions: { edit: override }, pagination: false },
    })
    await wrapper.get('[title="编辑"]').trigger('click')
    await flushPromises()
    expect(override).toHaveBeenCalledTimes(1)
    expect(
      wrapper.getComponent(TableSurface).findComponent(ElInput).exists()
    ).toBe(false)
    wrapper.unmount()
  })

  test('live density reaches table, editor, pagination and actions without losing a draft', async () => {
    const wrapper = mount(C_Table, {
      props: {
        columns: [{ key: 'name', title: 'Name' }],
        data: [{ id: 1, name: 'Original' }],
        config: {
          density: 'compact',
          edit: 'row',
          toolbar: { actions: [{ key: 'refresh' }] },
        },
      },
    })
    const api = wrapper.vm as unknown as TableInstance
    api.startEdit(1)
    await flushPromises()
    expect(wrapper.getComponent(TableSurface).props('size')).toBe('small')
    expect(
      wrapper.getComponent(TableSurface).getComponent(ElInput).props('size')
    ).toBe('small')
    expect(wrapper.getComponent(TablePagination).props('pagination').size).toBe(
      'small'
    )
    expect(wrapper.getComponent(C_ActionBar).props('config')).toMatchObject({
      size: 'small',
      compact: true,
    })
    wrapper
      .getComponent(TableSurface)
      .getComponent(ElInput)
      .vm.$emit('update:modelValue', 'Draft')
    await flushPromises()
    await wrapper.setProps({
      config: {
        density: 'comfortable',
        edit: 'row',
        toolbar: { actions: [{ key: 'refresh' }] },
      },
    })
    expect(api.getEditingData()?.name).toBe('Draft')
    expect(
      wrapper.getComponent(TableSurface).getComponent(ElInput).props('size')
    ).toBe('large')
    expect(wrapper.getComponent(TableSurface).props('size')).toBe('large')
    expect(wrapper.classes()).toContain('c-table-wrapper--comfortable')
    await wrapper.setProps({ config: { density: 'compact', edit: 'cell' } })
    expect(
      wrapper.getComponent(TableSurface).findComponent(ElInput).exists()
    ).toBe(false)
    api.startEdit(1, 'name')
    await flushPromises()
    expect(
      wrapper
        .getComponent(TableSurface)
        .getComponent(ElInput)
        .props('modelValue')
    ).toBe('Original')
    expect(
      wrapper.getComponent(TableSurface).getComponent(ElInput).props('size')
    ).toBe('small')
    await wrapper.setProps({ config: { edit: 'none' } })
    expect(
      wrapper.getComponent(TableSurface).findComponent(ElInput).exists()
    ).toBe(false)
    expect(wrapper.classes()).not.toContain('c-table-wrapper--compact')
    expect(wrapper.emitted('update:data')).toBeUndefined()
    wrapper.unmount()
  })
})
