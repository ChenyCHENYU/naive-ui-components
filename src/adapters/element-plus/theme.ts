import {
  computed,
  getCurrentInstance,
  normalizeStyle,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useAttrs,
  watch,
  type CSSProperties,
  type StyleValue,
} from 'vue'
import {
  COMPONENT_COLOR_PALETTES,
  mixThemeColor,
  resolveComponentThemeColors,
  type ComponentColorMode,
  type ComponentThemeOptions,
} from '../../core/theme'

const { light } = COMPONENT_COLOR_PALETTES
const defaults = {
  primary: ['color-primary', light.primary],
  'primary-hover': ['color-primary-light-3', light.primary],
  'primary-pressed': ['color-primary-dark-2', light.primary],
  'primary-suppl': ['color-primary-light-5', light.primary],
  success: ['color-success', light.success],
  warning: ['color-warning', light.warning],
  error: ['color-danger', light.error],
  info: ['color-info', light.info],
  'on-solid': ['color-white', light.onSolid],
  'bg-body': ['bg-color-page', light.bgBody],
  'bg-card': ['bg-color', light.bgCard],
  'bg-surface': ['bg-color-overlay', light.bgSurface],
  'bg-muted': ['fill-color-light', light.bgMuted],
  'bg-hover': ['fill-color', light.bgHover],
  'bg-active': ['fill-color-dark', light.bgActive],
  'skeleton-bg': ['skeleton-color', light.skeletonBg],
  'text-1': ['text-color-primary', light.text1],
  'text-2': ['text-color-regular', light.text2],
  'text-3': ['text-color-secondary', light.text3],
  'text-4': ['text-color-placeholder', light.text4],
  border: ['border-color', light.border],
  radius: ['border-radius-base', '4px'],
  'radius-sm': ['border-radius-small', '2px'],
  'shadow-sm': ['box-shadow-lighter', 'none'],
  'shadow-md': ['box-shadow-light', 'none'],
  'shadow-lg': ['box-shadow', 'none'],
  'control-height-small': ['component-size-small', '24px'],
  'control-height-medium': ['component-size', '32px'],
  'control-height-large': ['component-size-large', '40px'],
} as const

/** 可绑定到任意业务容器的主题配置。 */
export interface ComponentThemeConfig {
  mode: ComponentColorMode
  style: CSSProperties & { [token: `--el-${string}`]: string | undefined }
}

/** 为宿主提供本地 CSS 变量，便于多个工作区独立配置。 */
export function createComponentTheme(
  options: ComponentThemeOptions = {}
): ComponentThemeConfig {
  const { mode = 'light', radius = 6 } = options
  if (mode !== 'light' && mode !== 'dark')
    throw new TypeError('Component theme mode must be light or dark')
  if (!Number.isFinite(radius) || radius < 0)
    throw new TypeError(
      'Component theme radius must be finite and non-negative'
    )
  const palette = resolveComponentThemeColors(options, mode)
  const style: ComponentThemeConfig['style'] = {
    colorScheme: mode,
    '--el-color-white': palette.onSolid,
    '--el-bg-color-page': palette.bgBody,
    '--el-bg-color': palette.bgCard,
    '--el-bg-color-overlay': palette.bgSurface,
    '--el-fill-color-light': palette.bgMuted,
    '--el-fill-color': palette.bgHover,
    '--el-fill-color-dark': palette.bgActive,
    '--el-skeleton-color': palette.skeletonBg,
    '--el-text-color-primary': palette.text1,
    '--el-text-color-regular': palette.text2,
    '--el-text-color-secondary': palette.text3,
    '--el-text-color-placeholder': palette.text4,
    '--el-border-color': palette.border,
    '--el-border-color-light': palette.border,
    '--el-border-color-lighter': palette.border,
    '--el-border-radius-base': `${radius}px`,
    '--el-border-radius-small': `${Math.max(0, radius - 2)}px`,
  }
  const colors = {
    primary: palette.primary,
    success: palette.success,
    warning: palette.warning,
    danger: palette.error,
    info: palette.info,
  }
  for (const [role, value] of Object.entries(colors)) {
    style[`--el-color-${role}`] = value
    for (const level of [3, 5, 7, 8, 9])
      style[`--el-color-${role}-light-${level}`] = mixThemeColor(
        value,
        mode === 'dark' ? 0 : 255,
        level / 10
      )
    style[`--el-color-${role}-dark-2`] = mixThemeColor(
      value,
      mode === 'dark' ? 255 : 0,
      0.2
    )
  }
  return { mode, style }
}

/** 独立组件继承当前节点的 Element 主题，调用方仍可覆盖自己的语义变量。 */
export function useElementComponentTheme(
  override?: () => ComponentColorMode | undefined
) {
  const attrs = useAttrs()
  return computed<CSSProperties>(() => {
    const variables: CSSProperties = Object.fromEntries(
      Object.entries(defaults).map(([role, [native, fallback]]) => [
        `--c-theme-${role}`,
        `var(--el-${native}, ${fallback})`,
      ])
    )
    const radius = 'var(--c-radius, var(--c-theme-radius))'
    variables['--c-theme-radius-panel'] = `max(8px, calc(${radius} + 4px))`
    variables['--c-theme-radius-lg'] = `max(12px, calc(${radius} + 8px))`
    variables['--c-theme-focus-ring'] =
      'color-mix(in srgb, var(--c-primary, var(--c-theme-primary)) 30%, transparent)'
    variables['--c-theme-control-height-tiny'] = '22px'
    const mode = override?.()
    if (mode) {
      const { style: palette } = createComponentTheme({ mode })
      // 局部明暗覆盖背景和可读性，品牌色保留宿主选择。
      for (const [key, value] of Object.entries(palette))
        if (!key.startsWith('--el-color-'))
          variables[key as `--${string}`] = value
    }
    const style = normalizeStyle([attrs.style as StyleValue])
    if (style && typeof style === 'object')
      for (const [key, value] of Object.entries(style))
        if (key.startsWith('--c-') || key.startsWith('--el-'))
          variables[key as `--${string}`] = value
    return variables
  })
}

/** 只有绘图 SDK 等需要 JS 明暗值的组件读取宿主元素，普通控件直接继承 CSS。 */
export function useElementColorMode(
  override?: () => ComponentColorMode | undefined
) {
  const owner = getCurrentInstance()
  const automatic = ref<ComponentColorMode>('light')
  let observer: MutationObserver | undefined
  onMounted(async () => {
    // 父级容器也可能在挂载期间插入，等待首轮 DOM 完成再读取主题范围。
    await nextTick()
    if (owner?.isUnmounted) return
    const root = document.documentElement
    if (!root) return
    const element = (owner?.subTree?.el ?? owner?.vnode.el) as Node | null
    const container =
      element?.nodeType === 1 ? (element as Element) : element?.parentElement
    const update = () => {
      const scope =
        container?.parentElement?.closest?.('[data-theme], .dark') ?? root
      automatic.value =
        scope.getAttribute?.('data-theme') === 'dark' ||
        scope.classList?.contains('dark')
          ? 'dark'
          : 'light'
    }
    update()
    if (typeof MutationObserver === 'undefined') return
    observer = new MutationObserver(update)
    for (
      let scope: Element | null = container ?? root;
      scope;
      scope = scope.parentElement
    )
      observer.observe(scope, {
        attributes: true,
        attributeFilter: ['class', 'data-theme'],
      })
  })
  onBeforeUnmount(() => observer?.disconnect())
  return computed(() => override?.() ?? automatic.value)
}

const overlayTokens = Object.keys(createComponentTheme().style)
  .filter(name => name.startsWith('--el-'))
  .map(name => name as `--el-${string}`)

/** Teleport 前读取宿主控件的公开主题 token，仅在浮层可见期间同步。 */
export function useElementOverlayTheme(
  style: () => CSSProperties,
  visible: () => boolean
) {
  const owner = getCurrentInstance()
  const inherited = ref<CSSProperties>({})
  let observer: MutationObserver | undefined

  function observe() {
    observer?.disconnect()
    if (!visible()) return
    const anchor = (owner?.subTree?.el ?? owner?.vnode.el) as Node | null
    const element =
      anchor?.nodeType === 1 ? (anchor as Element) : anchor?.parentElement
    if (!element || typeof getComputedStyle !== 'function') return
    const read = () => {
      const tokens: CSSProperties = {}
      const styles = scopeStyles(element, overlayTokens)
      for (const [name, value] of styles) tokens[name] = value
      if (overlayTokens.some(name => tokens[name] !== inherited.value[name]))
        inherited.value = tokens
    }
    read()
    if (typeof MutationObserver === 'undefined') return
    observer = new MutationObserver(read)
    for (
      let scope: Element | null = element;
      scope;
      scope = scope.parentElement
    )
      observer.observe(scope, {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-theme'],
      })
  }

  onMounted(observe)
  watch(visible, observe, { flush: 'post' })
  onBeforeUnmount(() => observer?.disconnect())
  return computed<CSSProperties>(() => ({ ...inherited.value, ...style() }))
}

function scopeStyles<K extends string>(element: Element, names: readonly K[]) {
  const styles = new Map<K, string>()
  const view = element.ownerDocument.defaultView
  for (
    let scope: Element | null = element;
    scope && styles.size < names.length;
    scope = scope.parentElement
  ) {
    const computed = view?.getComputedStyle(scope)
    for (const name of names) {
      if (styles.has(name)) continue
      const value = computed?.getPropertyValue(name).trim()
      if (value) styles.set(name, value)
    }
  }
  return styles
}

type VisualColorRole = keyof typeof defaults

/** Canvas 和 SVG 图片的绘制选项需要实色，不能把 CSS var() 传给 SDK。 */
export function resolveElementVisualColor(
  style: CSSProperties,
  role: VisualColorRole,
  element?: Element
): string {
  const [native, fallback] = defaults[role]
  const explicitName = `--c-${role}` as const
  const nativeName = `--el-${native}` as const
  const scoped = element && scopeStyles(element, [explicitName, nativeName])
  return String(
    scoped?.get(explicitName) ||
      style[explicitName] ||
      style[nativeName] ||
      scoped?.get(nativeName) ||
      fallback
  )
}
