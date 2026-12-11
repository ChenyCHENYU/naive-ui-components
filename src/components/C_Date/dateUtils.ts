import { parseLocalTime } from '../../utils/localTime'

const dayjsTokens: Record<string, string> = {
  yyyy: 'YYYY',
  yy: 'YY',
  d: 'D',
  dd: 'DD',
  do: 'Do',
  E: 'ddd',
  EE: 'ddd',
  EEE: 'ddd',
  EEEE: 'dddd',
  a: 'A',
}

/** 公开格式沿用 date-fns；只将交给 Element Plus 显示的部分转换为 Day.js。 */
export function toElementDateFormat(pattern: string) {
  return pattern.replace(/''|'(?:[^']|'')*'|do|([a-zA-Z])\1*/g, token => {
    if (token === "''") return "[']"
    if (token.startsWith("'"))
      return `[${token.slice(1, -1).replace(/''/g, "'")}]`
    return dayjsTokens[token] ?? token
  })
}

/** 只比较本地日历日期，保留当前时区的午夜边界。 */
export function localDayStart(
  value: number | string,
  pattern = 'yyyy-MM-dd'
): number {
  const date = new Date(
    typeof value === 'string' ? (parseLocalTime(value, pattern) ?? NaN) : value
  )
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}
