import { describe, expect, test, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h, isRef, reactive, toRaw } from 'vue'
import { ElConfigProvider, ElInput, FixedSizeList } from 'element-plus'
import { getTreeSurface } from './tree-surface.fixture'
import C_Tree from '../../src/components/C_Tree/index.vue'
import { useTreeOperations } from '../../src/components/C_Tree/composables/useTreeOperations'
import type {
  TreeExpose,
  TreeNodeData,
} from '../../src/components/C_Tree/types'

const nodes = (): TreeNodeData[] => [
  {
    id: 0,
    name: 'Root',
    children: [
      { id: 1, name: 'First' },
      { id: 2, name: 'Disabled', disabled: true },
    ],
  },
]
const api = (wrapper: ReturnType<typeof mount>) =>
  wrapper.vm as unknown as TreeExpose

describe('C_Tree state and native capability contracts', () => {
  test('local locate keeps the first breadth-first path and stops at repeated nodes', async () => {
    const target = { id: 4, name: 'Target' }
    const deep: TreeNodeData = { id: 1, name: 'Deep root', children: [] }
    deep.children!.push({ id: 2, name: 'Branch', children: [deep, target] })
    const shallow = { id: 3, name: 'Shallow root', children: [target] }
    const later = { id: 5, name: 'Later root', children: [target] }
    const wrapper = mount(
      defineComponent({
        setup(_, { expose }) {
          const operations = useTreeOperations(
            { data: [deep, shallow, later] },
            vi.fn()
          )
          expose(operations.expose)
          return () => null
        },
      })
    )

    expect(await api(wrapper).locate(4)).toBe(true)
    expect(api(wrapper).expandedKeys).toEqual([3])
    expect(api(wrapper).selectedKeys).toEqual([4])
    expect(await api(wrapper).locate(9)).toBe(false)
    expect(api(wrapper).expandedKeys).toEqual([3])
    wrapper.unmount()
  })

  test('controlled empty search stays empty and external changes update the input', async () => {
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: { data: nodes(), searchPattern: '' },
    })
    expect(
      wrapper.getComponent(ElInput).get('input').attributes('aria-label')
    ).toBe('搜索树节点')
    await wrapper.getComponent(ElInput).get('input').setValue('First')
    expect(wrapper.emitted('update:searchPattern')).toEqual([['First']])
    expect(getTreeSurface(wrapper).props('pattern')).toBe('')
    await wrapper.setProps({ searchPattern: 'Root' })
    expect(wrapper.getComponent(ElInput).props('modelValue')).toBe('Root')
    expect(getTreeSurface(wrapper).props('pattern')).toBe('Root')
    await wrapper.setProps({ searchPattern: '' })
    expect(wrapper.getComponent(ElInput).props('modelValue')).toBe('')
  })

  test('uncontrolled search filters through TreeSurface without mutating data', async () => {
    const source = nodes()
    const before = JSON.stringify(source)
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: source,
        treeProps: { showIrrelevantNodes: false, animated: false },
      },
    })
    await wrapper.getComponent(ElInput).get('input').setValue('First')
    await flushPromises()
    expect(getTreeSurface(wrapper).text()).toContain('First')
    expect(getTreeSurface(wrapper).text()).not.toContain('Disabled')
    expect(JSON.stringify(source)).toBe(before)
    await wrapper.getComponent(ElInput).get('input').setValue('')
    await flushPromises()
    expect(getTreeSurface(wrapper).props('pattern')).toBe('')
  })

  test('native selection supplies full metadata once and controlled values remain authoritative', async () => {
    const listener = vi.fn()
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: nodes(),
        selectedKeys: [],
        treeProps: { onUpdateSelectedKeys: listener },
      },
    })
    await wrapper.get('.c-tree-node-title').trigger('click')
    await flushPromises()
    const event = wrapper.emitted('update:selectedKeys')![0]
    expect(event[0]).toEqual([0])
    expect((event[1] as TreeNodeData[])[0].id).toBe(0)
    expect(event[2]).toMatchObject({ action: 'select', node: { id: 0 } })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('node-select')).toHaveLength(1)
    expect(getTreeSurface(wrapper).props('selectedKeys')).toEqual([])
    await wrapper.setProps({ selectedKeys: [0] })
    expect(api(wrapper).getSelectedNode()?.id).toBe(0)
    api(wrapper).clearSelection()
    expect(wrapper.emitted('update:selectedKeys')!.at(-1)![0]).toEqual([])
    expect(getTreeSurface(wrapper).props('selectedKeys')).toEqual([0])
  })

  test('native checkbox cascade and disabled semantics remain unchanged', async () => {
    const listener = vi.fn()
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: nodes(),
        defaultExpandAll: true,
        treeProps: {
          checkable: true,
          cascade: true,
          checkStrategy: 'child',
          animated: false,
          onUpdateCheckedKeys: listener,
        },
      },
    })
    await flushPromises()
    await wrapper.findAll('input[type=checkbox]')[0].setValue(true)
    await flushPromises()
    expect(wrapper.emitted('update:checkedKeys')![0][0]).toEqual([1])
    expect(listener).toHaveBeenCalledTimes(1)
    expect(new Set(api(wrapper).getCheckedData().keys)).toEqual(new Set([0, 1]))
    expect(wrapper.findAll('.el-checkbox').at(-1)!.classes()).toContain(
      'is-disabled'
    )
    await wrapper.findAll('.el-checkbox').at(-1)!.trigger('click')
    expect(wrapper.emitted('update:checkedKeys')).toHaveLength(1)
    api(wrapper).clearChecked()
    await flushPromises()
    expect(api(wrapper).getCheckedData().keys).toEqual([])
    api(wrapper).setCheckedKeys([1])
    await flushPromises()
    expect(new Set(api(wrapper).getCheckedData().keys)).toEqual(new Set([0, 1]))
  })

  test('custom identity fields, immutable input and external data replacement retain keys', async () => {
    const data = [
      {
        uuid: 'a',
        title: 'Group',
        nodes: [{ uuid: 'b', title: 'Member', inactive: true }],
      },
    ]
    Object.freeze(data[0].nodes[0])
    Object.freeze(data[0].nodes)
    Object.freeze(data[0])
    Object.freeze(data)
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data,
        defaultExpandAll: true,
        treeProps: {
          keyField: 'uuid',
          labelField: 'title',
          childrenField: 'nodes',
          disabledField: 'inactive',
          checkable: true,
          animated: false,
        },
      },
    })
    expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual(['a'])
    api(wrapper).selectNode('a')
    await flushPromises()
    expect(api(wrapper).getSelectedNode()).toEqual(data[0])
    await wrapper.setProps({ data: [{ uuid: 'a', title: 'Updated' }] })
    expect(api(wrapper).getSelectedNode()?.title).toBe('Updated')
    expect(getTreeSurface(wrapper).props('selectedKeys')).toEqual(['a'])
  })

  test('cascade visits sibling leaves in their declared order', async () => {
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: [
          {
            id: 0,
            name: 'Root',
            children: [
              { id: 1, name: 'First' },
              { id: 2, name: 'Second' },
            ],
          },
        ],
        defaultExpandAll: true,
        checkable: true,
        cascade: true,
        checkStrategy: 'child',
        showToolbar: false,
      },
    })
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(wrapper.emitted('update:checkedKeys')?.[0][0]).toEqual([1, 2])
    wrapper.unmount()
  })

  test('ordinary business interfaces with custom fields need no index signature or data conversion', async () => {
    interface BusinessNode {
      code: string
      title: string
      items?: BusinessNode[]
    }
    const source: BusinessNode[] = [
      { code: 'a', title: 'Business', items: [{ code: 'b', title: 'Child' }] },
    ]
    const wrapper = mount(C_Tree<BusinessNode>, {
      props: {
        data: source,
        defaultExpandAll: true,
        treeProps: {
          keyField: 'code',
          labelField: 'title',
          childrenField: 'items',
          animated: false,
        },
      },
    })
    expect(toRaw(getTreeSurface(wrapper).props('data'))).toBe(source)
    await wrapper.findAll('.c-tree-node-title')[1].trigger('click')
    expect(wrapper.emitted('update:selectedKeys')![0][0]).toEqual(['b'])
    expect(toRaw(wrapper.emitted('node-select')![0][0])).toBe(
      source[0].items![0]
    )
  })

  test('mode defaults work while explicit false and empty actions override them', async () => {
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: { data: nodes(), mode: 'menu' },
    })
    expect(getTreeSurface(wrapper).props('draggable')).toBe(true)
    expect(wrapper.findAll('.tree-actions button')).toHaveLength(3)
    await wrapper.setProps({ draggable: false, showLine: false, actions: [] })
    expect(getTreeSurface(wrapper).props('draggable')).toBe(false)
    expect(getTreeSurface(wrapper).props('showLine')).toBe(false)
    expect(wrapper.find('.tree-actions').exists()).toBe(false)
  })

  test('slots override native renderers and nodeProps reach native nodes', async () => {
    const render = vi.fn(() => h('b', 'native label'))
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: nodes(),
        treeProps: {
          renderLabel: render,
          nodeProps: ({ option }) => ({ 'data-node-id': option.id }),
        },
      },
      slots: {
        label: ({ option }) => h('strong', `slot ${option.name}`),
        prefix: () => h('i', 'prefix'),
        suffix: () => h('i', 'suffix'),
      },
    })
    expect(wrapper.get('strong').text()).toBe('slot Root')
    expect(wrapper.find('[data-node-id="0"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('prefix')
    expect(wrapper.text()).toContain('suffix')
    expect(render).not.toHaveBeenCalled()
    const nativeWrapper = mount(C_Tree<TreeNodeData>, {
      props: { data: nodes(), treeProps: { renderLabel: render } },
    })
    expect(nativeWrapper.get('b').text()).toBe('native label')
  })

  test('empty slot and density respect theme and virtual node height', async () => {
    const wrapper = mount(ElConfigProvider, {
      attrs: { class: 'dark' },
      slots: {
        default: () =>
          h(
            C_Tree,
            {
              data: [],
              density: 'compact',
              treeProps: { virtualScroll: true },
              style: { height: '240px' },
            },
            { empty: () => h('p', 'No records') }
          ),
      },
    })
    expect(wrapper.text()).toContain('No records')
    const tree = wrapper.getComponent(C_Tree)
    expect(tree.classes()).toContain('c-tree--compact')
    expect(getTreeSurface(tree).props('themeOverrides')).toMatchObject({
      nodeHeight: '28px',
      nodeWrapperPadding: '0',
    })
    expect(tree.attributes('style')).toContain('--c-tree-border')
    expect(tree.getComponent(ElInput).props('size')).toBe('small')
  })

  test('virtual mode shows the empty slot for zero search matches and restores virtualization', async () => {
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: nodes(),
        treeProps: {
          virtualScroll: true,
          showIrrelevantNodes: false,
          animated: false,
        },
      },
      slots: { empty: () => h('p', 'Nothing matched') },
    })
    expect(getTreeSurface(wrapper).props('virtualScroll')).toBe(true)
    await wrapper.getComponent(ElInput).get('input').setValue('missing')
    await flushPromises()
    expect(wrapper.text()).toContain('Nothing matched')
    expect(wrapper.findComponent(FixedSizeList).exists()).toBe(false)
    await wrapper.getComponent(ElInput).get('input').setValue('')
    await flushPromises()
    expect(getTreeSurface(wrapper).props('virtualScroll')).toBe(true)
    await wrapper.setProps({
      treeProps: {
        virtualScroll: true,
        showIrrelevantNodes: false,
        animated: false,
        filter: (pattern, node) => pattern === 'UPPER' && node.id === 1,
      },
    })
    await wrapper.getComponent(ElInput).get('input').setValue('upper')
    await flushPromises()
    expect(wrapper.text()).toContain('Nothing matched')
    await wrapper.getComponent(ElInput).get('input').setValue('UPPER')
    await flushPromises()
    expect(getTreeSurface(wrapper).props('virtualScroll')).toBe(true)
    expect(wrapper.text()).not.toContain('Nothing matched')
  })

  test('expand and collapse commands emit updates and include newly loaded parents until collapsed', async () => {
    const nativeUpdate = vi.fn()
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: nodes(),
        defaultExpandAll: true,
        treeProps: { animated: false, onUpdateExpandedKeys: nativeUpdate },
      },
    })
    api(wrapper).collapseAll()
    await flushPromises()
    expect(wrapper.emitted('update:expandedKeys')).toEqual([
      [[], [], { node: null, action: 'collapse' }],
    ])
    expect(nativeUpdate).toHaveBeenCalledExactlyOnceWith([], [], {
      node: null,
      action: 'collapse',
    })
    await wrapper.setProps({
      data: [
        ...nodes(),
        { id: 3, name: 'New parent', children: [{ id: 4, name: 'Child' }] },
      ],
    })
    expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([])
    api(wrapper).expandAll()
    await flushPromises()
    expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([0, 3])
    await wrapper.setProps({
      data: [
        ...nodes(),
        {
          id: 3,
          name: 'New parent',
          children: [
            { id: 4, name: 'Child', children: [{ id: 5, name: 'Last' }] },
          ],
        },
      ],
    })
    expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([0, 3, 4])
  })

  test('lazy load is native, fails visibly to the caller and retries without bulk-loading all nodes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failure = new Error('offline')
    let calls = 0
    const onLoad = vi.fn(async (node: TreeNodeData) => {
      calls++
      if (calls === 1) throw failure
      node.children = [{ id: 1, name: 'Loaded' }]
    })
    const source = reactive<TreeNodeData[]>([
      { id: 0, name: 'Lazy', isLeaf: false },
    ])
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: { data: source, treeProps: { onLoad, animated: false } },
    })
    api(wrapper).expandAll()
    await flushPromises()
    expect(onLoad).not.toHaveBeenCalled()
    await wrapper.get('.c-tree-switcher').trigger('click')
    await flushPromises()
    expect(onLoad).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('load-error')![0][0]).toBe(failure)
    // A failed request leaves the branch closed and the switcher immediately retryable.
    expect(wrapper.get('[role="treeitem"]').attributes('aria-expanded')).toBe(
      'false'
    )
    await wrapper.get('.c-tree-switcher').trigger('click')
    await flushPromises()
    expect(onLoad).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Loaded')
  })

  test('mounted native loading preserves a current sibling failure across immutable root replacement', async () => {
    const source: TreeNodeData[] = [
      { id: 'a', name: 'Branch A' },
      { id: 'b', name: 'Branch B' },
    ]
    const failure = new Error('B failed')
    let resolveA!: () => void
    let rejectB!: (error: Error) => void
    const onLoad = vi.fn((node: TreeNodeData) =>
      node.id === 'a'
        ? new Promise<void>(resolve => {
            resolveA = resolve
          })
        : new Promise<void>((_resolve, reject) => {
            rejectB = reject
          })
    )
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: { data: source, treeProps: { onLoad, animated: false } },
    })
    const nativeLoad = getTreeSurface(wrapper).props('onLoad')!
    const pendingA = nativeLoad(source[0])
    const pendingB = nativeLoad(source[1])
    // A commits a new root, while B's node still belongs to the current tree.
    resolveA()
    await pendingA
    await wrapper.setProps({
      data: [
        { ...source[0], children: [{ id: 'a-child', name: 'Loaded A' }] },
        source[1],
      ],
    })
    rejectB(failure)
    await expect(pendingB).resolves.toBe(false)
    expect(wrapper.emitted('load-error')).toEqual([[failure, source[1]]])
    // An actual replacement with the same key is a different request scope.
    const staleB = nativeLoad(source[1])
    await wrapper.setProps({ data: [{ id: 'b', name: 'New B' }] })
    rejectB(new Error('obsolete B failed'))
    await expect(staleB).resolves.toBe(false)
    expect(wrapper.emitted('load-error')).toHaveLength(1)
  })

  test.each(['collapse all', 'replace loader'])(
    'pending lazy success stays collapsed after %s',
    async change => {
      let finish!: () => void
      const onLoad = vi.fn(
        () =>
          new Promise<void>(resolve => {
            finish = resolve
          })
      )
      const root = { id: 1, name: 'Lazy root', isLeaf: false }
      const wrapper = mount(C_Tree<TreeNodeData>, {
        props: { data: [root], treeProps: { onLoad, animated: false } },
      })
      try {
        await wrapper.get('.c-tree-switcher').trigger('click')
        expect(onLoad).toHaveBeenCalledExactlyOnceWith(root)
        if (change === 'collapse all') api(wrapper).collapseAll()
        else
          await wrapper.setProps({
            treeProps: { onLoad: async () => {}, animated: false },
          })
        await wrapper.setProps({
          data: [{ ...root, children: [{ id: 2, name: 'Loaded child' }] }],
        })
        const previousUpdates =
          wrapper.emitted('update:expandedKeys')?.length ?? 0
        finish()
        await flushPromises()
        expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([])
        expect(wrapper.text()).not.toContain('Loaded child')
        expect(wrapper.emitted('update:expandedKeys')?.length ?? 0).toBe(
          previousUpdates
        )
      } finally {
        finish?.()
        wrapper.unmount()
      }
    }
  )

  test('sibling refresh does not duplicate a pending load or block its immutable result', async () => {
    let finish!: () => void
    const work = new Promise<void>(resolve => {
      finish = resolve
    })
    const root = { id: 1, name: 'Lazy root', isLeaf: false }
    const sibling = { id: 2, name: 'Updated sibling' }
    const onLoad = vi.fn(async (): Promise<void> => {
      await work
      await wrapper.setProps({
        data: [
          { ...root, children: [{ id: 3, name: 'Loaded child' }] },
          sibling,
        ],
      })
    })
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: [root, { id: 2, name: 'Original sibling' }],
        treeProps: { onLoad, animated: false },
      },
    })
    try {
      const clickRoot = () =>
        wrapper.findAll('.c-tree-switcher')[0]!.trigger('click')
      await clickRoot()
      await wrapper.setProps({ data: [root, sibling] })
      await clickRoot()
      expect(onLoad).toHaveBeenCalledExactlyOnceWith(root)
      finish()
      await flushPromises()
      expect(wrapper.text()).toContain('Loaded child')
      expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([1])
      expect(wrapper.emitted('update:expandedKeys')).toHaveLength(1)
    } finally {
      finish()
      await flushPromises()
      wrapper.unmount()
    }
  })

  test('pending native load is deduplicated and late failure after replacement or unmount emits nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let reject!: (reason: Error) => void
    const onLoad = vi.fn(
      () =>
        new Promise((_resolve, rejectPromise) => {
          reject = rejectPromise
        })
    )
    const wrapper = mount(C_Tree<TreeNodeData>, {
      props: {
        data: [{ id: 0, name: 'Old', isLeaf: false }],
        treeProps: { onLoad, animated: false },
      },
    })
    await wrapper.get('.c-tree-switcher').trigger('click')
    await wrapper.get('.c-tree-switcher').trigger('click')
    expect(onLoad).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ data: [{ id: 10, name: 'Replacement' }] })
    reject(new Error('stale'))
    await flushPromises()
    expect(wrapper.emitted('load-error')).toBeUndefined()
    expect(getTreeSurface(wrapper).props('expandedKeys')).toEqual([])
    expect(wrapper.text()).toContain('Replacement')
    const second = mount(C_Tree<TreeNodeData>, {
      props: {
        data: [{ id: 1, name: 'Unmounted', isLeaf: false }],
        treeProps: { onLoad },
      },
    })
    await second.get('.c-tree-switcher').trigger('click')
    second.unmount()
    reject(new Error('disposed'))
    await flushPromises()
    expect(second.emitted('load-error')).toBeUndefined()
  })
})

test('tree public state is unwrapped and stays current after instance operations', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: {
      data: nodes(),
      defaultSelectedKeys: [1],
      defaultExpandedKeys: [0],
      defaultCheckedKeys: [1],
      treeProps: { checkable: true },
    },
  })
  const tree = api(wrapper)
  expect(isRef(tree.selectedKeys)).toBe(false)
  expect(tree.selectedKeys).toEqual([1])
  expect(tree.expandedKeys).toEqual([0])
  expect(tree.checkedKeys).toEqual([1])
  tree.clearSelection()
  tree.collapseAll()
  tree.clearChecked()
  await flushPromises()
  expect(tree.selectedKeys).toEqual([])
  expect(tree.expandedKeys).toEqual([])
  expect(tree.checkedKeys).toEqual([])
  tree.selectNode(1)
  tree.expandAll()
  tree.setCheckedKeys([1])
  await flushPromises()
  expect(tree.selectedKeys).toEqual([1])
  expect(tree.expandedKeys).toEqual([0])
  expect(tree.checkedKeys).toEqual([1])
})

test('virtual tree renders a bounded window and keyboard reveals offscreen rows', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: {
      data: Array.from({ length: 500 }, (_, id) => ({
        id,
        name: `Node ${id}`,
      })),
      virtualScroll: true,
      showToolbar: false,
    },
    attachTo: document.body,
  })
  try {
    expect(wrapper.getComponent(FixedSizeList).props('total')).toBe(500)
    const currentlyMounted = () => wrapper.findAll('[role="treeitem"]')
    expect(currentlyMounted().length).toBeLessThan(24)
    const first = wrapper.get<HTMLElement>('[data-tree-position="0"]')
    first.element.focus()
    await first.trigger('keydown', { key: 'End' })
    await flushPromises()
    expect(currentlyMounted().length).toBeLessThan(24)
    const last = wrapper.get('[data-tree-position="499"]')
    expect(last.text()).toBe('Node 499')
    expect(document.activeElement).toBe(last.element)
    await last.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update:selectedKeys')?.[0][0]).toEqual([499])
  } finally {
    wrapper.unmount()
  }
})

test('scrolling a virtual tree keeps one keyboard entry in the rendered window', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: {
      data: Array.from({ length: 500 }, (_, id) => ({ id, name: String(id) })),
      virtualScroll: true,
      showToolbar: false,
    },
    attachTo: document.body,
  })
  try {
    const window = wrapper.get<HTMLElement>('.el-vl__window')
    const height = Number(wrapper.getComponent(FixedSizeList).props('itemSize'))
    Object.defineProperties(window.element, {
      clientHeight: { value: 320 },
      scrollHeight: { value: height * 500 },
    })
    window.element.scrollTop = height * 200
    await window.trigger('scroll')
    const tabStops = wrapper.findAll<HTMLElement>(
      '[role="treeitem"][tabindex="0"]'
    )
    expect(tabStops.map(item => item.text())).toEqual(['200'])
    tabStops[0].element.focus()
    await tabStops[0].trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(document.activeElement?.textContent).toBe('201')
    await wrapper.setProps({ treeProps: { keyboard: false } })
    expect(wrapper.find('[role="treeitem"][tabindex="0"]').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

test('a checkable tree keeps checkboxes out of the row navigation tab sequence', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: { data: nodes(), checkable: true, defaultExpandedKeys: [0] },
  })
  expect(
    wrapper
      .findAll('input[type="checkbox"]')
      .map(input => input.attributes('tabindex'))
  ).toEqual(['-1', '-1', '-1'])
  const row = wrapper.get('[data-tree-position="1"]')
  await row.trigger('keydown', { key: ' ' })
  await row.trigger('keydown', { key: ' ', repeat: true })
  expect(api(wrapper).checkedKeys).toEqual([1])
  expect(wrapper.emitted('update:checkedKeys')).toHaveLength(1)
  await wrapper.setProps({ treeProps: { keyboard: false } })
  expect(
    wrapper.get('input[type="checkbox"]').attributes('tabindex')
  ).toBeUndefined()
})

test('a node shortcut or IME can consume Enter before tree selection', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: {
      data: nodes(),
      treeProps: {
        nodeProps: () => ({
          onKeydown: (event: KeyboardEvent) => {
            if (event.key === 'Enter') event.preventDefault()
          },
        }),
      },
    },
  })
  const row = wrapper.get('[data-tree-position="0"]')
  await row.trigger('keydown', { key: 'Enter' })
  expect(wrapper.emitted('update:selectedKeys')).toBeUndefined()
  await wrapper.setProps({ treeProps: {} })
  await row.trigger('keydown', { key: 'Enter', isComposing: true })
  expect(wrapper.emitted('update:selectedKeys')).toBeUndefined()
  await row.trigger('keydown', { key: 'Enter' })
  await row.trigger('keydown', { key: 'Enter', repeat: true })
  expect(api(wrapper).selectedKeys).toEqual([0])
  expect(wrapper.emitted('update:selectedKeys')).toHaveLength(1)
})

test('nested tree rows keep their own selection and navigation positions', async () => {
  const outer = mount(C_Tree<TreeNodeData>, {
    props: {
      showToolbar: false,
      data: [
        { id: 'outer-1', name: 'Outer 1' },
        { id: 'outer-2', name: 'Outer 2' },
      ],
      treeProps: {
        renderSuffix: ({ option }) =>
          option.id === 'outer-1'
            ? h(C_Tree<TreeNodeData>, {
                showToolbar: false,
                data: [
                  { id: 'inner-1', name: 'Inner 1' },
                  { id: 'inner-2', name: 'Inner 2' },
                ],
              })
            : null,
      },
    },
    attachTo: document.body,
  })
  try {
    const [outerFirst, innerFirst, innerSecond, outerSecond] =
      outer.findAll<HTMLElement>('[role="treeitem"]')
    await innerFirst.trigger('keydown', { key: 'Enter' })
    expect(innerFirst.attributes('aria-selected')).toBe('true')
    expect(outer.emitted('update:selectedKeys')).toBeUndefined()
    await innerSecond.trigger('click')
    expect(innerSecond.attributes('aria-selected')).toBe('true')
    expect(outer.emitted('update:selectedKeys')).toBeUndefined()
    outerFirst.element.focus()
    await outerFirst.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(outerSecond.element)
  } finally {
    outer.unmount()
  }
})

test('left and right navigate the hierarchy while leaving selection unchanged', async () => {
  const wrapper = mount(C_Tree<TreeNodeData>, {
    props: { data: nodes(), showToolbar: false },
    attachTo: document.body,
  })
  try {
    const root = wrapper.get<HTMLElement>('[data-tree-position="0"]')
    root.element.focus()
    await root.trigger('keydown', { key: 'ArrowRight' })
    expect(root.attributes('aria-expanded')).toBe('true')
    await root.trigger('keydown', { key: 'ArrowRight' })
    const child = wrapper.get<HTMLElement>('[data-tree-position="1"]')
    expect(document.activeElement).toBe(child.element)
    await child.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(root.element)
    await root.trigger('keydown', { key: 'ArrowLeft' })
    expect(root.attributes('aria-expanded')).toBe('false')
    expect(api(wrapper).selectedKeys).toEqual([])
  } finally {
    wrapper.unmount()
  }
})
