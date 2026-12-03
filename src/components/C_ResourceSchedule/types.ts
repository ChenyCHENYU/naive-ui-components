import type { ComponentLocale } from '../../core/contracts'
import type { ComponentDensity } from '../../core/density'

export type ResourceScheduleKey = string | number
export type ResourceScheduleBookingTone =
  'neutral' | 'info' | 'success' | 'warning' | 'error'
/** Millisecond timestamps. Start is inclusive and end is exclusive. */
export type ResourceScheduleRange = readonly [start: number, end: number]

export interface ResourceScheduleResource {
  key: ResourceScheduleKey
  label: string
  workingWindows?: readonly ResourceScheduleRange[]
}

export interface ResourceScheduleBooking {
  /** Unique across the board, including bookings on different resources. */
  key: ResourceScheduleKey
  resourceKey: ResourceScheduleKey
  label: string
  start: number
  end: number
}

export interface ResourceScheduleBookingSlot<
  R extends ResourceScheduleResource = ResourceScheduleResource,
  B extends ResourceScheduleBooking = ResourceScheduleBooking,
> {
  booking: B
  resource: R
  conflict: boolean
}

export interface ResourceScheduleProps<
  R extends ResourceScheduleResource = ResourceScheduleResource,
  B extends ResourceScheduleBooking = ResourceScheduleBooking,
> {
  range: ResourceScheduleRange
  resources: readonly R[]
  bookings: readonly B[]
  modelValue?: B['key'] | null
  title?: string
  /** IANA time zone used for labels. Defaults to UTC. */
  timeZone?: string
  /** Including the two range boundaries. Defaults to 7, bounded between 2 and 24. */
  tickCount?: number
  /** Explicit timestamps override evenly spaced ticks when any fall within range. */
  axisTicks?: readonly number[]
  formatTick?: (time: number) => string
  bookingTone?: (booking: B) => ResourceScheduleBookingTone | undefined
  /** Replaces the default accessible booking label. Conflict information is appended. */
  bookingLabel?: (booking: B) => string
  /** Opts a booking into activation with double click or Enter. */
  activatable?: (booking: B) => boolean
  hideDetails?: boolean
  navigation?: boolean
  density?: ComponentDensity
  locale?: ComponentLocale
}
