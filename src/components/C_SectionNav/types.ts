import type { ComponentLocale } from '../../core/contracts'

export interface SectionNavItem<K extends string = string> {
  key: K
  label: string
  errorCount?: number
  disabled?: boolean
}

export interface SectionNavProps<K extends string = string> {
  items: readonly SectionNavItem<K>[]
  /** Controlled input can still use a broad string. Events infer their key from items. */
  modelValue?: string
  ariaLabel?: string
  locale?: ComponentLocale
}
