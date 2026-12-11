import { computed, defineComponent, h, type PropType } from 'vue'
import { ElPagination, ElSelectV2 } from 'element-plus'
import type { PaginationProps } from '../tableSurfaceTypes'
import { elementSize } from '../../../adapters/element-plus/controls'

export default defineComponent({
  name: 'TablePagination',
  props: {
    pagination: { type: Object as PropType<PaginationProps>, required: true },
  },
  setup(props) {
    const defaultSizes = [10, 20, 50, 100]
    const pageSizes = computed(() =>
      (props.pagination.pageSizes ?? defaultSizes).map(item =>
        typeof item === 'number'
          ? { label: `${item} 条/页`, value: item }
          : item
      )
    )
    return () => {
      const p = props.pagination
      const page = p.page ?? p.defaultPage ?? 1
      const size = p.pageSize ?? p.defaultPageSize ?? 10
      const pageCount =
        p.pageCount ?? Math.max(1, Math.ceil((p.itemCount ?? 0) / size))
      const startIndex = (page - 1) * size
      const info = {
        page,
        pageSize: size,
        pageCount,
        startIndex,
        itemCount: p.itemCount,
        endIndex:
          Math.min(startIndex + size, p.itemCount ?? pageCount * size) - 1,
      }
      const layout = ['prev', p.simple ? 'slot' : 'pager', 'next']
      if (p.showQuickJumper) layout.push('jumper')
      return h('div', { class: 'c-table-pagination' }, [
        p.prefix
          ? h('span', { class: 'c-table-pagination__prefix' }, [p.prefix(info)])
          : null,
        h(
          ElPagination,
          {
            layout: layout.join(','),
            currentPage: page,
            pageSize: size,
            ...(p.itemCount === undefined
              ? { pageCount }
              : { total: p.itemCount }),
            disabled: p.disabled,
            size: elementSize(p.size),
            pagerCount:
              p.pageSlot && p.pageSlot >= 5 && p.pageSlot <= 21
                ? p.pageSlot | 1
                : 7,
            'onUpdate:currentPage': p['onUpdate:page'] ?? p.onUpdatePage,
          },
          { default: () => `${page} / ${pageCount}` }
        ),
        p.showSizePicker
          ? h(ElSelectV2, {
              class: 'c-table-pagination__page-size',
              options: pageSizes.value,
              modelValue: size,
              clearable: false,
              disabled: p.disabled,
              size: elementSize(p.size),
              'aria-label': '每页条数',
              'onUpdate:modelValue': (value: number) => {
                const update = p['onUpdate:pageSize'] ?? p.onUpdatePageSize
                update?.(value)
              },
            })
          : null,
        p.suffix
          ? h('span', { class: 'c-table-pagination__suffix' }, [p.suffix(info)])
          : null,
      ])
    }
  },
})
