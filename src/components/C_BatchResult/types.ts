import type { BatchOperationResult } from '../../core/batchPatch'
import type { ComponentLocale } from '../../core/contracts'

export interface BatchResultProps<K extends string | number = string | number> {
  results: readonly BatchOperationResult<K>[]
  title?: string
  pageSize?: number
  /** Hide the retry action when displaying a read-only result. */
  showRetry?: boolean
  locale?: ComponentLocale
}

export interface BatchResultEmits<K extends string | number = string | number> {
  retry: [keys: K[]]
}
