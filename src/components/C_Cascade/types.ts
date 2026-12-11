/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-08-09
 * @Description: 级联选择组件公共类型
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
 */

import type { ComponentDensity } from '../../core/density'

export interface CascadeProps {
  data: CascadeItem[]
  placeholders?: string[]
  modelValue?: CascadeValue
  disabled?: boolean
  readonly?: boolean
  size?: 'small' | 'medium' | 'default' | 'large'
  density?: ComponentDensity
}

export interface CascadeItem {
  label: string
  value: string | number
  children?: CascadeItem[]
}

export interface CascadeValue {
  primary?: Pick<CascadeItem, 'label' | 'value'> | null
  secondary?: Pick<CascadeItem, 'label' | 'value'> | null
  tertiary?: Pick<CascadeItem, 'label' | 'value'> | null
}
