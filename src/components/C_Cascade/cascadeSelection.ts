import type { CascadeItem, CascadeValue } from './types'

function requestedValues(
  modelValue: CascadeValue | undefined,
  current: Array<string | number | null>
) {
  if (!modelValue) return current
  return [
    modelValue.primary?.value ?? null,
    modelValue.secondary?.value ?? null,
    modelValue.tertiary?.value ?? null,
  ]
}

/** Share a single ancestor walk across options, validation and emitted labels. */
export function projectCascadeLevels(
  data: CascadeItem[],
  requested: Array<string | number | null>
) {
  let options = data
  return Array.from({ length: 3 }, (_, level) => {
    const value = requested[level] ?? null
    const current = options
    const selected =
      value === null ? undefined : current.find(item => item.value === value)
    options = selected?.children ?? []
    return { options: current, selected }
  })
}

/** Keep only a valid ancestor-to-child path; numeric zero is a valid value. */
export function normalizeCascadeSelection(
  data: CascadeItem[],
  modelValue?: CascadeValue,
  current: Array<string | number | null> = [null, null, null]
): Array<string | number | null> {
  return projectCascadeLevels(data, requestedValues(modelValue, current)).map(
    ({ selected }) => selected?.value ?? null
  )
}
