import { ElButton, ElPopover } from 'element-plus'
import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { ElementThemeScope, themeToken } from './elementThemeScope'

import ChapterMarkers from '../../src/components/C_VideoPlayer/components/ChapterMarkers.vue'

test('chapter portal uses native focusable buttons and retains its scoped accent', async () => {
  const current = { id: 'first', title: '开始', startTime: 0, endTime: 30 }
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          ElementThemeScope,
          {
            mode: 'dark',
            colors: { primary: '#c861aa' },
          },
          {
            default: () =>
              h(ChapterMarkers, {
                chapters: [
                  current,
                  { id: 'next', title: '下一章', startTime: 30, endTime: 60 },
                ],
                currentChapter: current,
                currentIndex: 0,
              }),
          }
        ),
    }),
    { attachTo: document.body, global: { components: { ElButton, ElPopover } } }
  )
  await wrapper.get('.vp-chapter-trigger').trigger('click')
  await flushPromises()
  const popup = document.querySelector<HTMLElement>(
    '.el-popper:has(.vp-chapter-list)'
  )!
  expect(themeToken(popup, '--c-theme-primary')).toBe('#c861aa')
  const buttons = popup.querySelectorAll<HTMLButtonElement>('.vp-chapter-item')
  expect(buttons).toHaveLength(2)
  expect(buttons[0].tagName).toBe('BUTTON')
  expect(buttons[0].type).toBe('button')
  expect(buttons[0].getAttribute('aria-current')).toBe('true')
  buttons[1].focus()
  expect(document.activeElement).toBe(buttons[1])
  buttons[1].click()
  expect(wrapper.getComponent(ChapterMarkers).emitted('goTo')).toEqual([
    ['next'],
  ])
  wrapper.unmount()
})
