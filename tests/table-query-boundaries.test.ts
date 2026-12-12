import { expect, test } from 'bun:test'
import { computed, effectScope, nextTick, watch } from 'vue'
import { usePagination } from '../src/components/C_Table/composables/usePagination'
import {
  useTableQuery,
  type TableQueryResult,
  type UseTableQueryOptions,
} from '../src/components/C_Table/composables/useTableQuery'

interface Row {
  id: number
}
interface Query {
  keyword: string
}
const result = (id: number, total = 1): TableQueryResult<Row> => ({
  data: [{ id }],
  total,
})
function fixture(
  observers: Pick<
    UseTableQueryOptions<Row, Query>,
    'onSuccess' | 'onError'
  > = {}
) {
  const pending: Array<{
    signal: AbortSignal
    resolve: (value: TableQueryResult<Row>) => void
    reject: (error: Error) => void
  }> = []
  const scope = effectScope()
  const query = scope.run(() =>
    useTableQuery<Row, Query>({
      immediate: false,
      initialQuery: { keyword: 'initial' },
      ...observers,
      request: ({ signal }) =>
        new Promise((resolve, reject) => {
          pending.push({ signal, resolve, reject })
        }),
    })
  )!
  return { query, scope, pending }
}

test('replacement abort reentry owns the next request and remains cancellable', async () => {
  const { query, scope, pending } = fixture()
  let nested: Promise<boolean> | undefined
  try {
    const first = query.reload()
    pending[0].signal.addEventListener(
      'abort',
      () => {
        nested = query.reload()
      },
      { once: true }
    )
    const superseded = query.reload()
    expect(pending).toHaveLength(2)
    expect(pending[0].signal.aborted).toBe(true)
    expect(query.loading.value).toBe(true)
    query.cancel()
    expect(pending[1].signal.aborted).toBe(true)
    pending[0].resolve(result(1))
    pending[1].resolve(result(2))
    expect(await first).toBe(false)
    expect(await superseded).toBe(false)
    expect(await nested).toBe(false)
    expect(query.loading.value).toBe(false)
    expect(query.data.value).toEqual([])
  } finally {
    scope.stop()
  }
})

test('restoring a remote page survives the initial zero total without requesting twice', async () => {
  const pages: number[] = []
  const scope = effectScope()
  try {
    const { query, pager } = scope.run(() => {
      const query = useTableQuery({
        immediate: false,
        initialPage: 3,
        pageSize: 10,
        initialQuery: {},
        request: async ({ page }) => {
          pages.push(page)
          return result(21, 40)
        },
      })
      const pager = usePagination({
        config: computed(() => query.tableProps.value.config.pagination),
        data: query.data,
        emit: (_, page, size) => void query.handlePaginationChange(page, size),
      })
      return { query, pager }
    })!
    expect(pager.paginationConfig.value?.page).toBe(1)
    expect(await query.execute()).toBe(true)
    await nextTick()
    expect(pager.paginationConfig.value?.page).toBe(3)
    expect(pager.paginatedData.value).toEqual([{ id: 21 }])
    expect(pages).toEqual([3])
  } finally {
    scope.stop()
  }
})

test('a confirmed empty first response resets the next refresh without a second request', async () => {
  const pages: number[] = []
  const scope = effectScope()
  try {
    const query = scope.run(() =>
      useTableQuery({
        immediate: false,
        initialPage: 3,
        initialQuery: {},
        request: async ({ page }) => {
          pages.push(page)
          return { data: [], total: 0 }
        },
      })
    )!
    expect(query.total.value).toBe(0)
    expect(query.page.value).toBe(3)
    expect(await query.execute()).toBe(true)
    await nextTick()
    expect(pages).toEqual([3])
    expect(query.page.value).toBe(1)
    expect(await query.reload()).toBe(true)
    expect(pages).toEqual([3, 1])
  } finally {
    scope.stop()
  }
})

test('an empty-result page reset leaves a synchronously started refresh in control', async () => {
  const pages: number[] = []
  const successes: TableQueryResult<Row>[] = []
  let finish!: (result: TableQueryResult<Row>) => void
  const scope = effectScope()
  try {
    const query = scope.run(() =>
      useTableQuery<Row, Query>({
        immediate: false,
        initialPage: 3,
        initialQuery: { keyword: '' },
        onSuccess: value => successes.push(value),
        request: ({ page }) => {
          pages.push(page)
          return new Promise(resolve => {
            finish = resolve
          })
        },
      })
    )!
    let successor: Promise<boolean> | undefined
    scope.run(() =>
      watch(
        query.page,
        () => {
          successor = query.reload()
        },
        { flush: 'sync' }
      )
    )
    const first = query.execute()
    finish({ data: [], total: 0 })
    expect(await first).toBe(false)
    expect(pages).toEqual([3, 1])
    expect(query.loading.value).toBe(true)
    expect(successes).toEqual([])
    finish(result(1))
    expect(await successor).toBe(true)
    expect(successes).toEqual([result(1)])
  } finally {
    scope.stop()
  }
})

test.each(['cancel', 'setQuery', 'resetQuery', 'dispose'] as const)(
  '%s settles an uncooperative request before the transport responds',
  async action => {
    const successes: TableQueryResult<Row>[] = []
    const errors: unknown[] = []
    const { query, scope, pending } = fixture({
      onSuccess: value => successes.push(value),
      onError: error => errors.push(error),
    })
    try {
      await query.setQuery({ keyword: 'before' }, false)
      const old = query.reload()
      if (action === 'cancel') query.cancel()
      if (action === 'setQuery')
        await query.setQuery({ keyword: 'draft' }, false)
      if (action === 'resetQuery') await query.resetQuery(false)
      if (action === 'dispose') scope.stop()
      expect(await old).toBe(false)
      expect(pending).toHaveLength(1)
      expect(pending[0].signal.aborted).toBe(true)
      expect(query.loading.value).toBe(false)
      if (action === 'setQuery' || action === 'cancel')
        pending[0].resolve(result(1))
      else pending[0].reject(new Error('late transport failure'))
      await Promise.resolve()
      expect(query.data.value).toEqual([])
      expect(query.total.value).toBe(0)
      expect(query.error.value).toBeUndefined()
      expect(successes).toEqual([])
      expect(errors).toEqual([])
    } finally {
      scope.stop()
    }
  }
)

test('a deferred query update leaves a synchronously started successor active', async () => {
  const { query, scope, pending } = fixture()
  try {
    const old = query.reload()
    let successor: Promise<boolean> | undefined
    scope.run(() =>
      watch(
        query.query,
        () => {
          successor = query.reload()
        },
        { flush: 'sync' }
      )
    )
    expect(await query.setQuery({ keyword: 'next' }, false)).toBe(false)
    expect(await old).toBe(false)
    expect(pending).toHaveLength(2)
    expect(pending[1].signal.aborted).toBe(false)
    pending[1].resolve(result(2))
    expect(await successor).toBe(true)
    expect(query.data.value).toEqual([{ id: 2 }])
  } finally {
    scope.stop()
  }
})

test('direct cancellation preserves a request synchronously started by abort cleanup', async () => {
  const { query, scope, pending } = fixture()
  let nested: Promise<boolean> | undefined
  try {
    const first = query.reload()
    pending[0].signal.addEventListener(
      'abort',
      () => {
        nested = query.reload()
      },
      { once: true }
    )
    query.cancel()
    expect(pending).toHaveLength(2)
    expect(query.loading.value).toBe(true)
    expect(pending[1].signal.aborted).toBe(false)
    pending[0].resolve(result(1))
    pending[1].resolve(result(2, 7))
    expect(await first).toBe(false)
    expect(await nested).toBe(true)
    expect(query.data.value).toEqual([{ id: 2 }])
    expect(query.total.value).toBe(7)
    expect(query.loading.value).toBe(false)
  } finally {
    scope.stop()
  }
})

test('disposal prevents abort reentry and later public request entry points', async () => {
  const successes: TableQueryResult<Row>[] = []
  const { query, scope, pending } = fixture({
    onSuccess: value => successes.push(value),
  })
  let nested: Promise<boolean> | undefined
  const first = query.reload()
  pending[0].signal.addEventListener('abort', () => {
    nested = query.reload()
  })
  scope.stop()
  expect(pending[0].signal.aborted).toBe(true)
  expect(pending).toHaveLength(1)
  pending[0].resolve(result(1))
  expect(await first).toBe(false)
  expect(await nested).toBe(false)
  expect(await query.reload()).toBe(false)
  expect(await query.setQuery({ keyword: 'late' })).toBe(false)
  expect(await query.setQuery({ keyword: 'late' }, false)).toBe(false)
  expect(await query.resetQuery()).toBe(false)
  expect(await query.resetQuery(false)).toBe(false)
  expect(await query.handlePaginationChange(3, 50)).toBe(false)
  expect(pending).toHaveLength(1)
  expect(query.query.value).toEqual({ keyword: 'initial' })
  expect(query.page.value).toBe(1)
  expect(query.pageSize.value).toBe(20)
  expect(query.data.value).toEqual([])
  expect(successes).toEqual([])
})

test('a synchronous loading observer can replace a request before its loader starts', async () => {
  const { query, scope, pending } = fixture()
  let nested: Promise<boolean> | undefined
  scope.run(() =>
    watch(
      query.loading,
      loading => {
        if (loading) nested = query.reload()
      },
      { flush: 'sync' }
    )
  )
  try {
    const superseded = query.reload()
    expect(pending).toHaveLength(1)
    pending[0].resolve(result(2))
    expect(await superseded).toBe(false)
    expect(await nested).toBe(true)
    expect(query.loading.value).toBe(false)
  } finally {
    scope.stop()
  }
})

test('a data observer starting a new query prevents stale totals and success notifications', async () => {
  const successes: TableQueryResult<Row>[] = []
  const { query, scope, pending } = fixture({
    onSuccess: value => successes.push(value),
  })
  let nested: Promise<boolean> | undefined
  scope.run(() =>
    watch(
      query.data,
      rows => {
        if (rows[0]?.id === 1) nested = query.reload()
      },
      { flush: 'sync' }
    )
  )
  try {
    const first = query.reload()
    pending[0].resolve(result(1, 99))
    expect(await first).toBe(false)
    expect(query.total.value).toBe(0)
    expect(query.loading.value).toBe(true)
    expect(successes).toEqual([])
    pending[1].resolve(result(2, 3))
    expect(await nested).toBe(true)
    expect(query.total.value).toBe(3)
    expect(successes).toEqual([result(2, 3)])
  } finally {
    scope.stop()
  }
})

test('a synchronous error observer can retry without a stale notification or loading cleanup', async () => {
  const errors: unknown[] = []
  const firstFailure = new Error('first')
  const { query, scope, pending } = fixture({
    onError: error => errors.push(error),
  })
  let nested: Promise<boolean> | undefined
  scope.run(() =>
    watch(
      query.error,
      error => {
        if (error === firstFailure) nested = query.reload()
      },
      { flush: 'sync' }
    )
  )
  try {
    const first = query.reload()
    pending[0].reject(firstFailure)
    expect(await first).toBe(false)
    expect(query.error.value).toBeUndefined()
    expect(query.loading.value).toBe(true)
    expect(errors).toEqual([])
    pending[1].resolve(result(2))
    expect(await nested).toBe(true)
    expect(query.loading.value).toBe(false)
  } finally {
    scope.stop()
  }
})

test('success and error observer failures do not change the request result or cleanup', async () => {
  const observerFailure = new Error('observer failed')
  const success = fixture({
    onSuccess: () => {
      throw observerFailure
    },
  })
  const failure = fixture({
    onError: () => {
      throw observerFailure
    },
  })
  const asyncSuccess = fixture({
    onSuccess: async () => {
      throw observerFailure
    },
  })
  try {
    const successful = success.query.reload()
    success.pending[0].resolve(result(1))
    expect(await successful).toBe(true)
    expect(success.query.error.value).toBeUndefined()
    expect(success.query.loading.value).toBe(false)
    const failed = failure.query.reload()
    const networkFailure = new Error('offline')
    failure.pending[0].reject(networkFailure)
    expect(await failed).toBe(false)
    expect(failure.query.error.value).toBe(networkFailure)
    expect(failure.query.loading.value).toBe(false)
    const asyncObserved = asyncSuccess.query.reload()
    asyncSuccess.pending[0].resolve(result(3))
    expect(await asyncObserved).toBe(true)
    await Promise.resolve()
    expect(asyncSuccess.query.error.value).toBeUndefined()
  } finally {
    success.scope.stop()
    failure.scope.stop()
    asyncSuccess.scope.stop()
  }
})

test('success callback reentry keeps the successor loading and result owner', async () => {
  let nested: Promise<boolean> | undefined
  const { query, scope, pending } = fixture({
    onSuccess: value => {
      if (value.data[0]?.id === 1) nested = query.reload()
    },
  })
  try {
    const first = query.reload()
    pending[0].resolve(result(1))
    expect(await first).toBe(false)
    expect(query.loading.value).toBe(true)
    pending[1].resolve(result(2))
    expect(await nested).toBe(true)
    expect(query.data.value).toEqual([{ id: 2 }])
    expect(query.loading.value).toBe(false)
  } finally {
    scope.stop()
  }
})
