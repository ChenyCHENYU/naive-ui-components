import { describe, expect, test } from 'bun:test'
import { createMenuOptions } from '../src/components/_shared/public'

const menuEntryPath = new URL(
  '../src/components/C_Menu/index.ts',
  import.meta.url
)

describe('C_Menu subpath entry', () => {
  test('菜单工具由组件子路径公开导出', async () => {
    const entry = await Bun.file(menuEntryPath).text()
    expect(entry).toContain('createMenuOptions')
    expect(entry).toContain("from '../_shared/public'")
  })

  test('内部共享目录不在包导出映射中公开', async () => {
    const packageJson = await Bun.file(
      new URL('../package.json', import.meta.url)
    ).json()
    expect(packageJson.exports['./_*']).toBeUndefined()
  })

  test('菜单适配器保持可独立使用', () => {
    const options = createMenuOptions([
      { path: '/dashboard', meta: { title: 'Dashboard' } },
    ])

    expect(options).toHaveLength(1)
    expect(options[0]?.key).toBe('/dashboard')
    expect(options[0]?.label).toBe('Dashboard')
  })

  test('菜单事件沿用配置项的键类型', async () => {
    const types = await Bun.file(
      new URL('../src/components/C_Menu/types.ts', import.meta.url)
    ).text()

    expect(types).toContain('intent: [key: MenuSelectionKey<O>]')
    expect(types).toContain('WidenMenuKey<MenuOptionKeys<O[number]>>')
    expect(types).toContain(
      "'update:modelValue': [key: MenuSelectionKey<O> | null]"
    )
    expect(types).toContain(
      "'update:expandedKeys': [keys: MenuSelectionKey<O>[]]"
    )
    expect(types).toContain('export type MenuKey = string | number')
  })
})
