import { describe, expect, test } from 'bun:test'
import { createComponentTheme } from '../src/adapters/element-plus/theme'
import {
  COMPONENT_COLOR_PALETTES,
  inferComponentColorMode,
  normalizeThemeColor,
  resolveComponentThemeColors,
  themeForeground,
} from '../src/core/theme'

describe('Element Plus component theme standard', () => {
  test.each(['light', 'dark'] as const)(
    '%s maps semantic colors to public CSS variables without sharing mutable configuration',
    mode => {
      const options = Object.freeze({
        mode,
        primary: '#93f',
        bgBody: '#123',
        bgCard: '#456',
        bgSurface: '#789',
        bgMuted: '#abc',
        bgHover: '#bcd',
        bgActive: '#cde',
        skeletonBg: '#def',
        text1: '#135',
        text2: '#246',
        text3: '#357',
        text4: '#468',
        border: '#579',
        radius: 8,
      })
      const theme = createComponentTheme(options)
      expect(theme.mode).toBe(mode)
      expect(theme.style).toMatchObject({
        colorScheme: mode,
        '--el-color-primary': '#9933ff',
        '--el-color-success': COMPONENT_COLOR_PALETTES[mode].success,
        '--el-bg-color-page': '#112233',
        '--el-bg-color': '#445566',
        '--el-bg-color-overlay': '#778899',
        '--el-fill-color-light': '#aabbcc',
        '--el-fill-color': '#bbccdd',
        '--el-fill-color-dark': '#ccddee',
        '--el-skeleton-color': '#ddeeff',
        '--el-text-color-primary': '#113355',
        '--el-text-color-regular': '#224466',
        '--el-text-color-secondary': '#335577',
        '--el-text-color-placeholder': '#446688',
        '--el-border-color': '#557799',
        '--el-border-radius-base': '8px',
        '--el-border-radius-small': '6px',
      })
      theme.style['--el-bg-color'] = '#000000'
      expect(createComponentTheme(options).style['--el-bg-color']).toBe(
        '#445566'
      )
      expect(createComponentTheme({ mode }).style['--el-bg-color']).toBe(
        COMPONENT_COLOR_PALETTES[mode].bgCard
      )
    }
  )

  test('brand colors and foreground colors are independently configurable', () => {
    const dark = createComponentTheme({ primary: '#ffff00', onSolid: '#000' })
    const light = createComponentTheme()
    expect(dark.style['--el-color-primary']).toBe('#ffff00')
    expect(dark.style['--el-color-white']).toBe('#000000')
    expect(light.style['--el-color-white']).toBe('#ffffff')
    expect(dark.style['--el-color-primary-light-3']).not.toBe('#ffff00')
    expect(dark.style['--el-color-primary-dark-2']).not.toBe('#ffff00')
    expect(themeForeground('#fff')).toBe('#000000')
    expect(themeForeground('#000')).toBe('#ffffff')
    expect(normalizeThemeColor('#AbC')).toBe('#aabbcc')
  })

  test('validates supplied colors and ignores unrelated option keys in the palette', () => {
    for (const name of Object.keys(COMPONENT_COLOR_PALETTES.light))
      expect(() =>
        createComponentTheme({ [name]: 'var(--project-color)' })
      ).toThrow(TypeError)
    const colors = resolveComponentThemeColors(
      { primary: '#ABC', radius: 8 },
      'light'
    )
    expect(colors.primary).toBe('#aabbcc')
    expect(Object.keys(colors)).toEqual(
      Object.keys(COMPONENT_COLOR_PALETTES.light)
    )
  })

  test('enforces valid color values and finite non-negative radii', () => {
    for (const primary of ['red', 'var(--brand)', '#ffff', '#gggggg'])
      expect(() => createComponentTheme({ primary })).toThrow(TypeError)
    for (const radius of [-1, NaN, Infinity])
      expect(() => createComponentTheme({ radius })).toThrow(TypeError)
    expect(
      createComponentTheme({ radius: 0 }).style['--el-border-radius-small']
    ).toBe('0px')
  })

  test('infers palette brightness without DOM access', () => {
    expect(inferComponentColorMode('#000')).toBe('dark')
    expect(inferComponentColorMode('rgb(16, 24, 40)')).toBe('dark')
    expect(inferComponentColorMode('#ffffff')).toBe('light')
    expect(inferComponentColorMode('rgb(250 250 250)')).toBe('light')
    expect(inferComponentColorMode('unsupported')).toBe('light')
  })
})
