import type {
  ResourceScheduleBooking,
  ResourceScheduleKey,
  ResourceScheduleRange,
  ResourceScheduleResource,
} from './types'

const DATE_LIMIT = 8_640_000_000_000_000

/** Checks that both boundaries are real, ordered dates. */
export function isScheduleRange(range: ResourceScheduleRange) {
  const [start, end] = range
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start < end &&
    start >= -DATE_LIMIT &&
    end <= DATE_LIMIT
  )
}

interface TimePosition {
  start: number
  end: number
  offset: number
  width: number
}

interface PlacedBooking<B> extends TimePosition {
  booking: B
  track: number
  conflict: boolean
}

interface ResourceScheduleLane<R, B> {
  resource: R
  workingWindows: TimePosition[]
  bookings: PlacedBooking<B>[]
  trackCount: number
}

function clip(
  start: number,
  end: number,
  range: ResourceScheduleRange
): TimePosition | undefined {
  const clippedStart = Math.max(start, range[0])
  const clippedEnd = Math.min(end, range[1])
  if (!isScheduleRange([start, end]) || clippedStart >= clippedEnd) return
  const duration = range[1] - range[0]
  return {
    start: clippedStart,
    end: clippedEnd,
    offset: ((clippedStart - range[0]) / duration) * 100,
    width: ((clippedEnd - clippedStart) / duration) * 100,
  }
}

/** The minimum end in each subtree lets us find the lowest available track. */
class ScheduleTracks {
  count = 0
  private capacity = 1
  private minimumEnds = [Infinity, Infinity]

  place(start: number, end: number): number {
    let track = this.count
    if (this.minimumEnds[1] <= start) {
      let node = 1
      while (node < this.capacity) {
        node *= 2
        if (this.minimumEnds[node] > start) node++
      }
      track = node - this.capacity
    } else {
      if (track === this.capacity) this.expandCapacity()
      this.count++
    }

    let node = this.capacity + track
    this.minimumEnds[node] = end
    while (node > 1) {
      node = Math.floor(node / 2)
      const next = this.minimumAt(node)
      if (this.minimumEnds[node] === next) break
      this.minimumEnds[node] = next
    }
    return track
  }

  private minimumAt(node: number) {
    return Math.min(this.minimumEnds[node * 2], this.minimumEnds[node * 2 + 1])
  }

  private expandCapacity() {
    const { capacity, minimumEnds } = this
    this.capacity *= 2
    this.minimumEnds = Array<number>(this.capacity * 2).fill(Infinity)
    for (let track = 0; track < capacity; track++) {
      this.minimumEnds[this.capacity + track] = minimumEnds[capacity + track]
    }
    for (let node = this.capacity - 1; node > 0; node--) {
      this.minimumEnds[node] = this.minimumAt(node)
    }
  }
}

function layoutBookings<B extends ResourceScheduleBooking>(
  bookings: readonly B[],
  range: ResourceScheduleRange
): { bookings: PlacedBooking<B>[]; trackCount: number } {
  const items = bookings.flatMap(booking => {
    const position = clip(booking.start, booking.end, range)
    return position ? [{ booking, ...position }] : []
  })
  items.sort((left, right) => left.start - right.start || right.end - left.end)

  const tracks = new ScheduleTracks()
  let furthestEnd = -Infinity
  const output = items.map((item, index) => {
    const track = tracks.place(item.start, item.end)

    // The prefix maximum detects overlap with earlier rows. The next start detects
    // overlap with any later row because the array is already ordered by start.
    const conflict =
      item.start < furthestEnd ||
      (items[index + 1]?.start ?? Infinity) < item.end
    furthestEnd = Math.max(furthestEnd, item.end)
    return { ...item, track, conflict }
  })
  return { bookings: output, trackCount: Math.max(1, tracks.count) }
}

/** Group only visible bookings, preserving resource order and caller-owned records. */
export function buildScheduleLanes<
  R extends ResourceScheduleResource,
  B extends ResourceScheduleBooking,
>(
  resources: readonly R[],
  bookings: readonly B[],
  range: ResourceScheduleRange
): ResourceScheduleLane<R, B>[] {
  if (!isScheduleRange(range)) return []
  const groups = new Map<ResourceScheduleKey, B[]>()
  const bookingKeys = new Set<ResourceScheduleKey>()
  for (const booking of bookings) {
    if (bookingKeys.has(booking.key)) continue
    bookingKeys.add(booking.key)
    const group = groups.get(booking.resourceKey)
    if (group) group.push(booking)
    else groups.set(booking.resourceKey, [booking])
  }
  const resourcesSeen = new Set<ResourceScheduleKey>()
  const lanes: ResourceScheduleLane<R, B>[] = []
  for (const resource of resources) {
    if (resourcesSeen.has(resource.key)) continue
    resourcesSeen.add(resource.key)
    const workingWindows = (resource.workingWindows ?? []).flatMap(
      ([start, end]) => {
        const position = clip(start, end, range)
        return position ? [position] : []
      }
    )
    lanes.push({
      resource,
      workingWindows,
      ...layoutBookings(groups.get(resource.key) ?? [], range),
    })
  }
  return lanes
}

/** Position explicit clock ticks, falling back to evenly spaced ticks. */
export function getScheduleTicks(
  range: ResourceScheduleRange,
  requested = 7,
  explicit?: readonly number[]
) {
  if (!isScheduleRange(range)) return []
  const [start, end] = range
  const span = end - start
  const times = explicit?.filter(time => time >= start && time <= end)
  if (times?.length) {
    return Array.from(new Set(times))
      .sort((first, second) => first - second)
      .map(time => ({ time, offset: ((time - start) / span) * 100 }))
  }
  const count = Number.isFinite(requested)
    ? Math.max(2, Math.min(24, Math.trunc(requested)))
    : 7
  return Array.from({ length: count }, (_, index) => {
    const fraction = index / (count - 1)
    return { time: start + span * fraction, offset: fraction * 100 }
  })
}
