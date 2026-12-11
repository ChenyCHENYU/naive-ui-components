import { computed, type Ref } from 'vue'
import type {
  GetDisabledHours,
  GetDisabledMinutes,
  GetDisabledSeconds,
} from 'element-plus'
import type { TimePickerPassThrough } from './types'

type PickerAttrs = TimePickerPassThrough & { format: string }
interface RangeRestriction {
  hour: (hour: number) => boolean
  minute: (minute: number, hour: number) => boolean
  second: (second: number, minute: number, hour: number) => boolean
}
const allHours = Array.from({ length: 24 }, (_, index) => index)
const allParts = Array.from({ length: 60 }, (_, index) => index)
const handledByAdapter = [
  'valueFormat',
  'hours',
  'minutes',
  'seconds',
  'isHourDisabled',
  'isMinuteDisabled',
  'isSecondDisabled',
] as const

function disabledValues(
  all: readonly number[],
  allowed: readonly number[] | undefined,
  restricted: (value: number) => boolean,
  current: number | undefined
) {
  // Element 会自动修正受限的已绑定值。放行当前值，避免打开前改写历史记录。
  return all.filter(
    value =>
      value !== current &&
      ((!!allowed && !allowed.includes(value)) || restricted(value))
  )
}

/** 把步进与业务范围合成 Element 的禁选列表。函数保持稳定，读取最新的控件配置。 */
export function useElementTimePicker(
  attrs: Ref<PickerAttrs>,
  timestamp: Ref<number | null>,
  update: (value: number | null) => void,
  restriction?: RangeRestriction
) {
  const date = computed(() => {
    if (timestamp.value === null) return null
    const value = new Date(timestamp.value)
    return Number.isFinite(value.getTime()) ? value : null
  })
  const disabledHours: GetDisabledHours = (...args) => {
    const { hours, isHourDisabled, disabledHours } = attrs.value
    const native = disabledHours?.(...args)
    return disabledValues(
      allHours,
      hours,
      hour =>
        native?.includes(hour) ||
        isHourDisabled?.(hour) ||
        restriction?.hour(hour) ||
        false,
      date.value?.getHours()
    )
  }
  const disabledMinutes: GetDisabledMinutes = (hour, ...args) => {
    const { minutes, isMinuteDisabled, disabledMinutes } = attrs.value
    const native = disabledMinutes?.(hour, ...args)
    const selected =
      date.value?.getHours() === hour ? date.value?.getMinutes() : undefined
    return disabledValues(
      allParts,
      minutes,
      minute =>
        native?.includes(minute) ||
        isMinuteDisabled?.(minute, hour) ||
        restriction?.minute(minute, hour) ||
        false,
      selected
    )
  }
  const disabledSeconds: GetDisabledSeconds = (hour, minute, ...args) => {
    const { seconds, isSecondDisabled, disabledSeconds } = attrs.value
    const native = disabledSeconds?.(hour, minute, ...args)
    const selected =
      date.value?.getHours() === hour && date.value?.getMinutes() === minute
        ? date.value?.getSeconds()
        : undefined
    return disabledValues(
      allParts,
      seconds,
      second =>
        native?.includes(second) ||
        isSecondDisabled?.(second, minute, hour) ||
        restriction?.second(second, minute, hour) ||
        false,
      selected
    )
  }
  const nativeAttrs = computed(() => {
    const { size, format, popperClass, ...native } = attrs.value
    for (const key of handledByAdapter) delete native[key]
    const hoursVisible = /H|h|K|k/.test(format)
    const minutesVisible = format.includes('m')
    return {
      ...native,
      size: size === 'medium' ? ('default' as const) : size,
      format,
      popperClass: [
        popperClass,
        !hoursVisible && 'c-time-popper--hide-hours',
        !minutesVisible && 'c-time-popper--hide-minutes',
        (!hoursVisible || !minutesVisible) && 'c-time-popper--partial',
      ]
        .filter(Boolean)
        .join(' '),
      disabledHours,
      disabledMinutes,
      disabledSeconds,
    }
  })

  function commit(value: unknown) {
    if (value == null || value === '') {
      update(null)
      return
    }
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return
    // 原生键盘输入只编辑时分秒；保留时间戳中已经绑定的日历日期。
    if (date.value) {
      const next = new Date(date.value.getTime())
      next.setHours(
        value.getHours(),
        value.getMinutes(),
        value.getSeconds(),
        value.getMilliseconds()
      )
      update(next.getTime())
    } else update(value.getTime())
  }

  return { date, nativeAttrs, commit }
}
