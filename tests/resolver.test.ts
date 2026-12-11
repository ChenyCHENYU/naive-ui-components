import { describe, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { RobotElementPlusResolver, componentNames } from '../src/resolver'

describe('RobotElementPlusResolver', () => {
  test('covers every public component directory with an on-demand style entry', () => {
    const directories = readdirSync(
      new URL('../src/components/', import.meta.url),
      {
        withFileTypes: true,
      }
    )
      .filter(entry => entry.isDirectory() && entry.name.startsWith('C_'))
      .map(entry => entry.name)
      .sort()
    expect([...componentNames].sort()).toEqual(directories)
    const resolver = RobotElementPlusResolver({ importStyle: 'base' })
    for (const name of directories) {
      expect(resolver.resolve(name)?.from).toBe(
        `@robot-admin/element-plus-components/${name}`
      )
      const styles = resolver.resolve(name)?.sideEffects
      expect(Array.isArray(styles) ? styles.at(-1) : styles).toBe(
        `@robot-admin/element-plus-components/${name}/${name === 'C_Form' || name === 'C_Table' ? 'base.css' : 'style.css'}`
      )
    }
  })
  test('uses component subpaths by default', () => {
    expect(RobotElementPlusResolver().resolve('C_Form')).toEqual({
      name: 'C_Form',
      from: '@robot-admin/element-plus-components/C_Form',
      sideEffects: undefined,
    })
  })

  test('resolves the data-driven form modal as an on-demand component', () => {
    expect(RobotElementPlusResolver().resolve('C_FormModal')).toEqual({
      name: 'C_FormModal',
      from: '@robot-admin/element-plus-components/C_FormModal',
      sideEffects: undefined,
    })
  })

  test('resolves the public data-driven tabs component on demand', () => {
    expect(RobotElementPlusResolver().resolve('C_Tabs')).toEqual({
      name: 'C_Tabs',
      from: '@robot-admin/element-plus-components/C_Tabs',
      sideEffects: undefined,
    })
  })

  test('supports the root entry fallback', () => {
    expect(
      RobotElementPlusResolver({ importOnDemand: false }).resolve('C_Form')
        ?.from
    ).toBe('@robot-admin/element-plus-components')
  })

  test('keeps true as the compatible full style mode', () => {
    expect(
      RobotElementPlusResolver({ importStyle: true }).resolve('C_Table')
        ?.sideEffects
    ).toContain('@robot-admin/element-plus-components/C_Table/style.css')
  })

  test('supports lightweight Form and Table style entries', () => {
    expect(
      RobotElementPlusResolver({ importStyle: 'base' }).resolve('C_Form')
        ?.sideEffects
    ).toContain('@robot-admin/element-plus-components/C_Form/base.css')
    expect(
      RobotElementPlusResolver({ importStyle: 'base' }).resolve('C_Table')
        ?.sideEffects
    ).toContain('@robot-admin/element-plus-components/C_Table/base.css')
  })

  test('falls back to the compatible style entry for other components', () => {
    expect(
      RobotElementPlusResolver({ importStyle: 'base' }).resolve('C_Date')
        ?.sideEffects
    ).toEqual([
      'element-plus/es/components/date-picker/style/css',
      '@robot-admin/element-plus-components/C_Date/style.css',
    ])
    expect(
      RobotElementPlusResolver({ importStyle: 'full' }).resolve('C_Table')
        ?.sideEffects
    ).toContain('@robot-admin/element-plus-components/C_Table/style.css')
  })

  test('every declared Element style path resolves to its published entry', () => {
    const resolver = RobotElementPlusResolver({ importStyle: true })
    for (const component of componentNames) {
      const styles = resolver.resolve(component)?.sideEffects
      if (!Array.isArray(styles)) continue
      for (const style of styles.slice(0, -1))
        expect(import.meta.resolve(style)).toMatch(/element-plus\/es\/.+\.mjs$/)
    }
  })

  test('keeps component names unique and ignores unknown components', () => {
    expect(new Set(componentNames).size).toBe(componentNames.length)
    expect(
      RobotElementPlusResolver().resolve('UnknownComponent')
    ).toBeUndefined()
  })
})
