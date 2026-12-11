import type { InputHTMLAttributes } from 'vue'
import type { OptionSource } from '../../core/optionSource'
import type { ComponentDensity } from '../../core/density'
import type { ComponentLocale } from '../../core/contracts'

export type SelectValue = string | number | boolean

export interface SelectOptionItem<V extends SelectValue = SelectValue> {
  label: string
  value: V
  disabled?: boolean
  [key: string]: unknown
}

/** 原生分组仅组织选项；组本身没有可提交的业务值。 */
export interface SelectOptionGroup<V extends SelectValue = SelectValue> {
  type: 'group'
  label: string
  key?: string | number
  children: readonly SelectOptionItem<V>[]
}
export type SelectOptionNode<V extends SelectValue = SelectValue> =
  SelectOptionItem<V> | SelectOptionGroup<V>

export type SelectModelValue<
  V extends SelectValue,
  M extends boolean,
  T extends boolean = false,
> = M extends true
  ? Array<V | (T extends true ? string : never)>
  : V | (T extends true ? string : never) | null

export interface SelectProps<
  V extends SelectValue = SelectValue,
  M extends boolean = boolean,
  T extends boolean = boolean,
  R extends object = SelectOptionItem<V>,
  F extends object = Record<string, unknown>,
> {
  modelValue?: SelectModelValue<V, NoInfer<M>, NoInfer<T>> | null
  options?: readonly SelectOptionNode<V>[]
  source?: OptionSource<R, V, F>
  density?: ComponentDensity
  locale?: ComponentLocale
  show?: boolean
  multiple?: boolean & M
  filterable?: boolean
  /** Preserve native externally managed filtering when no source is supplied. */
  remote?: boolean
  /** 允许输入列表外的字符串，与 filterable 一起使用。 */
  tag?: boolean & T
  clearable?: boolean
  disabled?: boolean
  readonly?: boolean
  loading?: boolean
  placeholder?: string
  maxTagCount?: number | 'responsive'
  size?: 'tiny' | 'small' | 'medium' | 'default' | 'large'
  status?: 'warning' | 'error'
  virtualScroll?: boolean
  inputProps?: InputHTMLAttributes
  fallbackOption?:
    | false
    | ((
        value: V
      ) =>
        | { label: string; disabled?: boolean; [key: string]: unknown }
        | null
        | undefined)
}

export type SelectSelection<
  R extends object,
  M extends boolean,
> = M extends true ? R[] : R | null
