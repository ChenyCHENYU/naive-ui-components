import { expect, test } from 'bun:test'
import { buildScheduleLanes } from '../src/components/C_ResourceSchedule/layout'
import type {
  ResourceScheduleBooking,
  ResourceScheduleRange,
} from '../src/components/C_ResourceSchedule/types'

const resource = { key: 'dock', label: '装卸工位' }

function booking(key: number, start: number, end: number) {
  return { key, start, end, resourceKey: resource.key, label: String(key) }
}

/** 旧的线性轨道分配用于对照，冲突则独立检查两两交叠。 */
function referenceLayout(
  bookings: readonly ResourceScheduleBooking[],
  range: ResourceScheduleRange
) {
  const items = bookings
    .map(item => ({
      booking: item,
      start: Math.max(item.start, range[0]),
      end: Math.min(item.end, range[1]),
    }))
    .filter(item => item.start < item.end)
    .sort((left, right) => left.start - right.start || right.end - left.end)
  const duration = range[1] - range[0]
  const ends: number[] = []
  const placed = items.map((item, index) => {
    const firstFree = ends.findIndex(end => end <= item.start)
    const track = firstFree === -1 ? ends.length : firstFree
    ends[track] = item.end
    return {
      ...item,
      offset: ((item.start - range[0]) / duration) * 100,
      width: ((item.end - item.start) / duration) * 100,
      track,
      conflict: items.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          other.start < item.end &&
          item.start < other.end
      ),
    }
  })
  return { bookings: placed, trackCount: Math.max(1, ends.length) }
}

test('clipped ties stay stable and the lowest free track wins even if another freed earlier', () => {
  const bookings = [
    booking(7, -2, 4),
    booking(8, -3, 4),
    booking(2, 1, 2),
    booking(4, 4, 6),
  ]
  const [lane] = buildScheduleLanes([resource], bookings, [0, 6])
  expect(
    lane.bookings.map(item => [item.booking.key, item.track, item.conflict])
  ).toEqual([
    [7, 0, true],
    [8, 1, true],
    [2, 2, true],
    [4, 0, false],
  ])
})

test('matches first-free reference across deterministic overlapping, clipped and empty inputs', () => {
  let state = 42
  const random = (limit: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return (state >>> 10) % limit
  }
  for (let scenario = 0; scenario < 96; scenario++) {
    const start = random(20) - 10
    const range: ResourceScheduleRange = [start, start + random(30) + 1]
    const bookings = Object.freeze(
      Array.from({ length: scenario % 65 }, (_, key) => {
        const start = random(100) - 40
        return Object.freeze(booking(key, start, start + random(45) - 3))
      })
    )
    const [lane] = buildScheduleLanes([resource], bookings, range)
    expect({ bookings: lane.bookings, trackCount: lane.trackCount }).toEqual(
      referenceLayout(bookings, range)
    )
  }
})

test('places 12,000 simultaneous bookings then reuses the earliest track when they expire', () => {
  const overlapCount = 12_000
  const dense = Array.from({ length: overlapCount }, (_, index) =>
    booking(index, index, overlapCount)
  )
  dense.push(booking(overlapCount, overlapCount, overlapCount + 1))
  const [lane] = buildScheduleLanes([resource], dense, [0, overlapCount + 1])
  expect(lane.trackCount).toBe(overlapCount)
  expect(lane.bookings).toHaveLength(overlapCount + 1)
  expect(
    lane.bookings
      .slice(0, -1)
      .every((item, index) => item.track === index && item.conflict)
  ).toBe(true)
  expect(lane.bookings.at(-1)).toMatchObject({ track: 0, conflict: false })
})
