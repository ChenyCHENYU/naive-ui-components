import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import { effectScope, ref } from 'vue'
import CollapsePanel from '../../src/components/C_CollapsePanel/index.vue'
import { useCollapsePanel } from '../../src/components/C_CollapsePanel/composables/useCollapsePanel'

test('switching storage scope loads its own keys without copying the previous lazy state', async () => {
  const before = 'collapse-panel:workspace-a'
  const after = 'collapse-panel:workspace-b'
  localStorage.setItem(before, '["a"]')
  localStorage.setItem(after, '["b"]')
  const wrapper = mount(CollapsePanel, {
    props: {
      items: [
        { key: 'a', title: 'A', lazy: true, content: 'Workspace A' },
        { key: 'b', title: 'B', lazy: true, content: 'Workspace B' },
      ],
      persistKey: 'workspace-a',
    },
  })
  try {
    expect(wrapper.vm.getActiveKeys()).toEqual(['a'])
    await wrapper.setProps({ persistKey: 'workspace-b' })
    expect(wrapper.vm.getActiveKeys()).toEqual(['b'])
    expect(wrapper.text()).not.toContain('Workspace A')
    expect(wrapper.emitted('change')).toBeUndefined()
    wrapper.vm.toggle('b')
    expect(localStorage.getItem(before)).toBe('["a"]')
    expect(localStorage.getItem(after)).toBe('[]')
  } finally {
    wrapper.unmount()
    localStorage.removeItem(before)
    localStorage.removeItem(after)
  }
})

test('same-tick operations in the public composable act on the new scope', () => {
  const before = 'collapse-panel:workspace-a'
  const after = 'collapse-panel:workspace-b'
  localStorage.setItem(before, '["a"]')
  localStorage.setItem(after, '["b"]')
  const owner = effectScope()
  const persistKey = ref('workspace-a')
  try {
    const panel = owner.run(() =>
      useCollapsePanel({
        items: ref([
          { key: 'a', title: 'A' },
          { key: 'b', title: 'B' },
        ]),
        activeKeys: ref(),
        defaultActiveKeys: [],
        accordion: ref(false),
        persistKey,
      })
    )
    if (!panel) throw new Error('Expected an active effect scope')
    persistKey.value = 'workspace-b'
    panel.toggle('b')
    expect(panel.getActiveKeys()).toEqual([])
    expect(localStorage.getItem(before)).toBe('["a"]')
    expect(localStorage.getItem(after)).toBe('[]')
  } finally {
    owner.stop()
    localStorage.removeItem(before)
    localStorage.removeItem(after)
  }
})
