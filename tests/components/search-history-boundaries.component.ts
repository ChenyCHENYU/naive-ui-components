import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { effectScope, nextTick, reactive, ref, type EffectScope } from 'vue'
import C_FormSearch from '../../src/components/C_FormSearch/index.vue'
import { useSearchHistory } from '../../src/components/C_FormSearch/composables/useSearchHistory'
import type { SearchFormItem } from '../../src/components/C_FormSearch/types'

const scopes: EffectScope[] = []
afterEach(() => scopes.splice(0).forEach(scope => scope.stop()))

function scopedHistory(defaults: string[] = []) {
  const fields = ref<SearchFormItem[]>([
    { prop: 'name', type: 'input', hisList: defaults },
  ])
  const model = ref({ name: '' })
  const options = reactive<{ storageKey: string | undefined }>({
    storageKey: 'a',
  })
  const scope = effectScope()
  scopes.push(scope)
  const history = scope.run(() => useSearchHistory(fields, model, options))!
  return { fields, model, options, history }
}

test.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])(
  'search history normalizes maxItems %s before array length writes',
  maxItems => {
    const fields = ref<SearchFormItem[]>([
      {
        prop: 'name',
        type: 'input',
        hisList: Array.from({ length: 7 }, (_, index) => `old${index}`),
      },
    ])
    const model = ref({ name: 'new' })
    const history = useSearchHistory(fields, model, {
      storageKey: 'history',
      maxItems,
    })
    expect(() => history.saveCurrentInputs()).not.toThrow()
    expect(fields.value[0].hisList?.[0]).toBe('new')
    expect(fields.value[0].hisList).toHaveLength(
      Number.isFinite(maxItems) ? 1 : 5
    )
  }
)

test('search history restores only bounded string entries and tolerates malformed legacy records', () => {
  const fields = ref<SearchFormItem[]>([
    { prop: 'name', type: 'input', hisList: [] },
  ])
  const history = useSearchHistory(fields, ref({ name: '' }), {
    storageKey: 'history',
    maxItems: 2,
  })
  localStorage.setItem(
    'history',
    JSON.stringify([
      null,
      3,
      { prop: 'name', hisList: [null, 'one', {}, 'two', 'three'] },
    ])
  )
  expect(() => history.handleFocus('name')).not.toThrow()
  expect(fields.value[0].hisList).toEqual(['one', 'two'])
  expect(fields.value[0].isFocus).toBe(true)
})

test('switching history scope closes the panel and never copies previous stored entries', () => {
  localStorage.setItem('a', JSON.stringify({ name: ['A-history'] }))
  const { fields, model, options, history } = scopedHistory()
  history.handleFocus('name')
  expect(fields.value[0].hisList).toEqual(['A-history'])
  options.storageKey = 'b'
  expect(fields.value[0].hisList).toEqual([])
  expect(fields.value[0].isFocus).toBe(false)
  // A query can run without focusing the field again.
  model.value.name = 'B-history'
  history.saveCurrentInputs()
  expect(JSON.parse(localStorage.getItem('b')!)).toEqual({
    name: ['B-history'],
  })
  expect(JSON.parse(localStorage.getItem('a')!)).toEqual({
    name: ['A-history'],
  })
  options.storageKey = 'a'
  expect(fields.value[0].hisList).toEqual(['A-history'])
})

test('history scopes retain explicit defaults without promoting persisted or newly entered values', () => {
  localStorage.setItem('a', JSON.stringify({ name: ['A-history'] }))
  localStorage.setItem('malformed', 'not-json')
  localStorage.setItem('empty', JSON.stringify({ other: ['unrelated'] }))
  const defaults = ['Business suggestion']
  const { fields, model, options, history } = scopedHistory(defaults)
  history.handleFocus('name')
  options.storageKey = 'b'
  expect(fields.value[0].hisList).toEqual(defaults)
  model.value.name = 'B-history'
  history.saveCurrentInputs()
  expect(fields.value[0].hisList).toEqual(['B-history', ...defaults])
  expect(defaults).toEqual(['Business suggestion'])
  options.storageKey = 'malformed'
  expect(fields.value[0].hisList).toEqual(defaults)
  options.storageKey = 'empty'
  expect(fields.value[0].hisList).toEqual(defaults)
  options.storageKey = undefined
  expect(fields.value[0].hisList).toEqual(defaults)
  history.clearAllHistory('name')
  history.handleFocus('name')
  expect(fields.value[0].hisList).toEqual([])
})

test('scope switches respect updated field defaults and forget removed field ownership', () => {
  localStorage.setItem('a', JSON.stringify({ name: ['A-history'] }))
  const { fields, options, history } = scopedHistory(['Original suggestion'])
  history.handleFocus('name')
  // Metadata refreshes may keep the runtime history array from the prior field.
  fields.value = [{ ...fields.value[0], label: 'Renamed' }]
  options.storageKey = 'b'
  expect(fields.value[0].hisList).toEqual(['Original suggestion'])
  fields.value = [{ prop: 'name', type: 'input', hisList: ['New suggestion'] }]
  options.storageKey = 'c'
  expect(fields.value[0].hisList).toEqual(['New suggestion'])
  fields.value = []
  fields.value = [{ prop: 'name', type: 'input', hisList: [] }]
  options.storageKey = 'd'
  expect(fields.value[0].hisList).toEqual([])
})

test('an explicitly cleared scope stays empty when revisited while a new scope keeps defaults', () => {
  const { fields, options, history } = scopedHistory(['Suggestion'])
  history.clearAllHistory('name')
  options.storageKey = 'b'
  expect(fields.value[0].hisList).toEqual(['Suggestion'])
  options.storageKey = 'a'
  expect(fields.value[0].hisList).toEqual([])
  options.storageKey = 'b'
  history.deleteHistoryItem('name', 0)
  options.storageKey = 'a'
  options.storageKey = 'b'
  expect(fields.value[0].hisList).toEqual([])
})

test('search history owns only its navigation keys and keeps ordinary form submit available', async () => {
  const inside = document.createElement('div')
  document.body.append(inside)
  const hostKey = vi.fn()
  inside.addEventListener('keydown', hostKey)
  const onSearch = vi.fn()
  const wrapper = mount(C_FormSearch<{ name: string }>, {
    attachTo: inside,
    props: {
      formItemList: [
        { prop: 'name', type: 'input', hisList: ['First', 'Last'] },
      ],
      modelValue: { name: 'draft' },
      config: { onSearch },
    },
  })
  const input = wrapper.get('input').element
  const press = (key: string, target: HTMLElement = input) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    })
    target.dispatchEvent(event)
    return event
  }

  await flushPromises()
  input.focus()
  await nextTick()
  expect(press('Enter').defaultPrevented).toBe(false)
  expect(hostKey).toHaveBeenCalledOnce()
  expect(press('ArrowDown').defaultPrevented).toBe(true)
  const first = wrapper.get<HTMLButtonElement>('button.history-text').element
  expect(document.activeElement).toBe(first)
  expect(wrapper.findAll('button.clear-all')).toHaveLength(1)
  expect(press('Escape', first).defaultPrevented).toBe(true)
  await nextTick()
  expect(document.activeElement).toBe(input)
  expect(wrapper.find('.input-history').exists()).toBe(false)
  expect(press('Escape').defaultPrevented).toBe(false)
  expect(hostKey).toHaveBeenCalledTimes(2)

  expect(press('ArrowUp').defaultPrevented).toBe(true)
  await nextTick()
  const last = wrapper.findAll<HTMLButtonElement>('button.history-text')[1]
    .element
  expect(document.activeElement).toBe(last)
  last.click()
  await nextTick()
  expect(wrapper.vm.formParams).toEqual({ name: 'Last' })
  expect(document.activeElement).toBe(input)
  expect(onSearch).not.toHaveBeenCalled()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(onSearch).toHaveBeenCalledOnce()
  expect(onSearch).toHaveBeenCalledWith({ name: 'Last' })
})

test('focus can enter history actions, remove a row and clear the remaining history', async () => {
  const wrapper = mount(C_FormSearch<{ name: string }>, {
    attachTo: document.body,
    props: {
      formItemList: [
        { prop: 'name', type: 'input', hisList: ['First', 'Second'] },
      ],
    },
  })
  const input = wrapper.get('input').element
  await flushPromises()
  input.focus()
  await nextTick()
  const remove = wrapper.get<HTMLButtonElement>(
    'button[aria-label="删除历史记录：First"]'
  ).element
  remove.focus()
  await nextTick()
  expect(document.activeElement).toBe(remove)
  expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe(
    '搜索历史'
  )
  remove.click()
  await nextTick()
  expect(
    wrapper.findAll('button.history-text').map(option => option.text())
  ).toEqual(['Second'])
  expect(document.activeElement).toBe(
    wrapper.get('button.history-text').element
  )
  const clear = wrapper.get<HTMLButtonElement>('button.clear-all').element
  clear.focus()
  clear.click()
  await nextTick()
  expect(wrapper.find('.input-history').exists()).toBe(false)
  expect(document.activeElement).toBe(input)
})
