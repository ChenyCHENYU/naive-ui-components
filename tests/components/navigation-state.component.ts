import { describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import OptionMenu from '../../src/adapters/element-plus/OptionMenu.vue'
import { ElTabs } from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'
import C_Tabs from '../../src/components/C_Tabs/index.vue'
import C_TagsView from '../../src/components/C_TagsView/index.vue'

const tabItems = [
  { key: 'a', label: 'A' },
  { key: 'b', label: 'B' },
]

describe('tabs select a valid enabled fallback', () => {
  test('keyboard selects and focuses enabled tabs, with accessible links to their panels', async () => {
    const wrapper = mount(C_Tabs, {
      attachTo: document.body,
      props: {
        ariaLabel: 'Details',
        items: [
          tabItems[0],
          { key: 'skip', label: 'Skip', disabled: true },
          tabItems[1],
        ],
      },
    })
    await flushPromises()
    expect(wrapper.getComponent(ElTabs).props('tabPosition')).toBe('top')
    const list = wrapper.get('[role="tablist"]')
    const [first, disabled, last] = list.findAll('[role="tab"]')
    expect(list.attributes('aria-label')).toBe('Details')
    expect(disabled!.attributes('tabindex')).toBe('-1')
    const firstTab = first!.element as HTMLElement
    firstTab.focus()
    await first!.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(document.activeElement).toBe(last!.element)
    expect(last!.attributes('aria-selected')).toBe('true')
    expect(
      wrapper.get(`#${last!.attributes('aria-controls')}`).attributes('role')
    ).toBe('tabpanel')
    await last!.trigger('keydown', { key: 'Home' })
    await flushPromises()
    expect(document.activeElement).toBe(firstTab)
    wrapper.unmount()
  })

  test('invalid defaults and removed defaults fall back to an existing enabled item', async () => {
    const wrapper = mount(C_Tabs, {
      props: { defaultValue: 'missing', items: tabItems },
    })
    expect(wrapper.vm.activeValue).toBe('a')
    await wrapper.setProps({ defaultValue: 'a', items: [tabItems[1]] })
    expect(wrapper.vm.activeValue).toBe('b')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['b'])
  })

  test('in-place disabled changes, empty lists and repopulation reconcile without invalid repeated events', async () => {
    const wrapper = mount(C_Tabs, {
      props: { defaultValue: 'a', items: tabItems },
    })
    await wrapper.setProps({
      items: [{ ...tabItems[0], disabled: true }, tabItems[1]],
    })
    expect(wrapper.vm.activeValue).toBe('b')
    expect(wrapper.emitted('change')!.at(-1)![0]).toBe('b')
    await wrapper.setProps({ items: [] })
    expect(wrapper.vm.activeValue).toBeNull()
    expect(wrapper.find('[role="tabpanel"]').exists()).toBe(false)
    await wrapper.setProps({ items: [tabItems[1]] })
    expect(wrapper.vm.activeValue).toBe('b')
    await wrapper.setProps({ items: [{ ...tabItems[1], disabled: true }] })
    expect(wrapper.vm.activeValue).toBeNull()
    expect(wrapper.find('[role="tab"][aria-selected="true"]').exists()).toBe(
      false
    )
  })

  test('explicit controlled null stays empty, and invalid controlled keys request an enabled fallback', async () => {
    const wrapper = mount(C_Tabs, {
      props: { modelValue: null, items: tabItems },
    })
    expect(wrapper.vm.activeValue).toBeNull()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await wrapper.setProps({ modelValue: 'missing' })
    expect(wrapper.vm.activeValue).toBe('a')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['a'])
  })

  test('tabs-only links external panels and preserves typed keys with the same text', async () => {
    const wrapper = mount(C_Tabs, {
      attachTo: document.body,
      props: {
        tabsOnly: true,
        placement: 'left',
        items: [
          {
            key: 1,
            label: 'Numeric',
            tabId: 'numeric-tab',
            panelId: 'numeric-panel',
          },
          { key: '1', label: 'Text', tabId: 'text-tab', panelId: 'text-panel' },
        ],
      },
    })
    try {
      await flushPromises()
      const list = wrapper.get('[role="tablist"]')
      expect(list.attributes('aria-orientation')).toBe('vertical')
      const first = wrapper.get<HTMLElement>('#numeric-tab')
      const second = wrapper.get<HTMLElement>('#text-tab')
      expect(first.attributes('aria-controls')).toBe('numeric-panel')
      expect(second.attributes('aria-controls')).toBe('text-panel')
      expect(wrapper.find('[role="tabpanel"]').exists()).toBe(false)
      first.element.focus()
      await first.trigger('keydown', { key: 'ArrowDown' })
      await flushPromises()
      expect(wrapper.vm.activeValue).toBe('1')
      expect(second.attributes('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(second.element)
    } finally {
      wrapper.unmount()
    }
  })

  test('controlled tab changes wait for the parent and do not re-run the guard for external updates', async () => {
    const beforeChange = vi.fn(() => true)
    const wrapper = mount(C_Tabs, {
      props: { items: tabItems, modelValue: 'a', beforeChange },
    })
    const activeLabel = () =>
      wrapper.get('[role="tab"][aria-selected="true"]').text()
    await wrapper.findAll('[role="tab"]')[1].trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toEqual([['b']])
    expect(activeLabel()).toBe('A')
    await wrapper.setProps({ modelValue: 'b' })
    await flushPromises()
    expect(activeLabel()).toBe('B')
    expect(beforeChange).toHaveBeenCalledExactlyOnceWith('b', 'a')
  })

  test.each(['if', 'show:lazy'] as const)(
    'pane loading and tab add/remove retain the public %s display contract',
    async displayDirective => {
      const wrapper = mount(C_Tabs, {
        props: {
          displayDirective,
          addable: true,
          closable: true,
          items: [
            tabItems[0],
            { key: 2, label: 'Second', render: () => 'Second panel content' },
          ],
        },
      })
      expect(wrapper.text()).not.toContain('Second panel content')
      await wrapper.findAll('[role="tab"]')[1].trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Second panel content')
      await wrapper.findAll('[role="tab"]')[0].trigger('click')
      await flushPromises()
      expect(wrapper.text().includes('Second panel content')).toBe(
        displayDirective === 'show:lazy'
      )
      await wrapper
        .findAll('[role="tab"]')[1]
        .trigger('keydown', { code: 'Delete' })
      expect(wrapper.emitted('close')).toEqual([[2]])
      await wrapper.get('.el-tabs__new-tab').trigger('click')
      expect(wrapper.emitted('add')).toEqual([[]])
    }
  )

  test('real clicks invoke beforeChange, denied requests do not change active tabs', async () => {
    const beforeChange = vi.fn(() => false)
    const wrapper = mount(C_Tabs, { props: { items: tabItems, beforeChange } })
    await wrapper.findAll('[role="tab"]')[1].trigger('click')
    await flushPromises()
    expect(beforeChange).toHaveBeenCalledWith('b', 'a')
    expect(wrapper.vm.activeValue).toBe('a')
    expect(wrapper.emitted('change')).toBeUndefined()
  })

  test('removing a target while its asynchronous guard waits cancels the stale switch', async () => {
    let finish!: (allowed: boolean) => void
    const wrapper = mount(C_Tabs, {
      props: {
        items: tabItems,
        beforeChange: () =>
          new Promise<boolean>(resolve => {
            finish = resolve
          }),
      },
    })
    await wrapper.findAll('[role="tab"]')[1].trigger('click')
    await wrapper.setProps({ items: [tabItems[0]] })
    finish(true)
    await flushPromises()
    expect(wrapper.vm.activeValue).toBe('a')
    expect(wrapper.emitted('change')).toBeUndefined()
  })
})

const createTags = async (path: string, affix = false) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/home', '/a', '/b', '/c'].map(route => ({
      path: route,
      component: { template: '<div />' },
      meta: { title: route },
    })),
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(C_TagsView, {
    props: { persistKey: '' },
    global: {
      plugins: [router],
      stubs: { C_Icon: true },
    },
  })
  wrapper.vm.tags.initTags(
    ['/a', '/b', '/c'].map(route => ({
      path: route,
      title: route,
      meta: { affix: affix && route === '/a' },
    }))
  )
  await flushPromises()
  return { router, wrapper }
}
const closeFrom = async (
  wrapper: Awaited<ReturnType<typeof createTags>>['wrapper'],
  path: string,
  action: string
) => {
  await wrapper
    .get(`[data-path="${path}"]`)
    .trigger('contextmenu', { clientX: 10, clientY: 10 })
  wrapper.getComponent(OptionMenu).vm.$emit('select', action)
  await flushPromises()
}

describe('tags bulk close keeps routing and active labels consistent', () => {
  test.each([
    ['/c', '/a', 'closeOthers', '/a', ['/a']],
    ['/b', '/c', 'closeLeft', '/c', ['/a', '/c']],
    ['/c', '/a', 'closeRight', '/a', ['/a']],
  ] as const)(
    '%s follows retained %s after %s',
    async (active, selected, action, fallback, retained) => {
      const { wrapper, router } = await createTags(active)
      await closeFrom(wrapper, selected, action)
      expect(router.currentRoute.value.path).toBe(fallback)
      expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual(
        retained
      )
      expect(wrapper.vm.tags.activeTag.value).toBe(fallback)
    }
  )

  test('keeping the current route needs no navigation, and affix tags survive', async () => {
    const { wrapper, router } = await createTags('/b', true)
    const push = vi.spyOn(router, 'push')
    await closeFrom(wrapper, '/b', 'closeOthers')
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/b',
    ])
  })

  test('a navigation guard denying a bulk close preserves both tags and current route', async () => {
    const { wrapper, router } = await createTags('/c')
    router.beforeEach(to => (to.path === '/a' ? false : true))
    await closeFrom(wrapper, '/a', 'closeOthers')
    expect(router.currentRoute.value.path).toBe('/c')
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/b',
      '/c',
    ])
  })

  test('router redirects keep the actual destination visible', async () => {
    const { wrapper, router } = await createTags('/c')
    router.beforeEach(to => (to.path === '/a' ? '/b' : true))
    await closeFrom(wrapper, '/a', 'closeOthers')
    expect(router.currentRoute.value.path).toBe('/b')
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/b',
    ])
    expect(wrapper.vm.tags.activeTag.value).toBe('/b')
  })

  test('close-all navigates home even from an affix route and also works when already home', async () => {
    const { wrapper, router } = await createTags('/a', true)
    await closeFrom(wrapper, '/b', 'closeAll')
    expect(router.currentRoute.value.path).toBe('/home')
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/home',
    ])
    wrapper.vm.tags.addTag({ path: '/b', title: '/b' })
    await flushPromises()
    await closeFrom(wrapper, '/b', 'closeAll')
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/home',
    ])
    expect(wrapper.emitted('closeAll')).toHaveLength(2)
  })

  test('closing all retains affix tags and the destination tag', async () => {
    const { wrapper, router } = await createTags('/c', true)
    await closeFrom(wrapper, '/b', 'closeAll')
    expect(router.currentRoute.value.path).toBe('/home')
    expect(wrapper.vm.tags.tagsViewList.value.map(tag => tag.path)).toEqual([
      '/a',
      '/home',
    ])
    expect(wrapper.emitted('closeAll')).toHaveLength(1)
  })
})
