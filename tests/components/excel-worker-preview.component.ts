import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as XLSX from 'xlsx'
import FilePreview from '../../src/components/C_FilePreview/index.vue'
import { loadExcelSheets } from '../../src/components/C_FilePreview/data'
import { loadInteractiveExcel } from '../../src/components/C_FilePreview/excelWorkerClient'
import type {
  ExcelWorkerReply,
  ExcelWorkerTask,
} from '../../src/components/C_FilePreview/excelWorkerProtocol'

vi.mock('../../src/components/C_FilePreview/data', async original => ({
  ...(await original<object>()),
  loadExcelSheets: vi.fn(),
}))

class FakeExcelWorker extends EventTarget {
  static instances: FakeExcelWorker[] = []
  postMessage = vi.fn<(message: ExcelWorkerTask) => void>()
  terminate = vi.fn()

  constructor() {
    super()
    FakeExcelWorker.instances.push(this)
  }

  reply(data: ExcelWorkerReply) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

const localFile = (name: string) => new File(['workbook'], `${name}.xlsx`)
const projection = (value: string) => ({
  data: [{ col_0: { value } }],
  columns: [{ key: 'col_0', title: '字段', width: 100 }],
  mergeAnchors: [],
})

beforeEach(() => {
  FakeExcelWorker.instances = []
  vi.stubGlobal('Worker', FakeExcelWorker)
})
afterEach(() => vi.unstubAllGlobals())

test('worker 启动失败回退同步工作表读取，工作簿错误直接反馈', async () => {
  const fallback = {
    sheets: [{ name: '兼容模式', merges: [], ...projection('兼容数据') }],
  }
  vi.mocked(loadExcelSheets).mockResolvedValue(fallback)
  const file = localFile('预览')
  const { signal } = new AbortController()
  const first = loadInteractiveExcel(file, undefined, signal)
  const [unavailable] = FakeExcelWorker.instances
  unavailable.dispatchEvent(new Event('error', { cancelable: true }))
  await expect(first).resolves.toEqual(fallback)
  expect(loadExcelSheets).toHaveBeenCalledTimes(1)
  expect(unavailable.terminate).toHaveBeenCalledOnce()

  const second = loadInteractiveExcel(file, undefined, signal)
  const [, invalid] = FakeExcelWorker.instances
  invalid.reply({ type: 'failed', message: '工作簿内容无效' })
  await expect(second).rejects.toThrow('工作簿内容无效')
  expect(loadExcelSheets).toHaveBeenCalledTimes(1)
  expect(invalid.terminate).toHaveBeenCalledOnce()
})

test('文件大小限制在启动 worker 前执行，预览取消会结束加载中的请求', async () => {
  const file = localFile('预览')
  const controller = new AbortController()
  await expect(
    loadInteractiveExcel(file, { maxBytes: 1 }, controller.signal)
  ).rejects.toThrow('预览上限')
  expect(FakeExcelWorker.instances).toHaveLength(0)

  const opening = loadInteractiveExcel(file, undefined, controller.signal)
  controller.abort()
  await expect(opening).rejects.toMatchObject({ name: 'AbortError' })
  expect(FakeExcelWorker.instances[0].terminate).toHaveBeenCalledOnce()
  expect(loadExcelSheets).not.toHaveBeenCalled()
})

test('首表超限时保留后台会话，切换页签可预览其余工作表', async () => {
  const wrapper = mount(FilePreview, {
    props: { file: localFile('含超限工作表'), inline: true },
    global: { stubs: { C_Icon: true } },
  })
  await flushPromises()
  const [worker] = FakeExcelWorker.instances
  worker.reply({
    type: 'opened',
    sheetNames: ['超限表', '可读表'],
    first: { error: '工作表范围超过预览上限' },
  })
  await flushPromises()
  const tabs = wrapper.findAll('[role="tab"]')
  expect(tabs.map(tab => tab.text())).toEqual(['超限表', '可读表'])
  expect(wrapper.get('.excel-empty').text()).toContain('超过预览上限')
  expect(worker.terminate).not.toHaveBeenCalled()

  await tabs[1].trigger('click')
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    type: 'project',
    index: 1,
  })
  worker.reply({ type: 'projected', result: projection('可预览的数据') })
  await flushPromises()
  expect(wrapper.get('.excel-table').text()).toContain('可预览的数据')
  await tabs[0].trigger('click')
  expect(wrapper.get('.excel-empty').text()).toContain('超过预览上限')
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})

test('后台解析真实工作簿，首表超限后仍能读取其他工作表和横向合并锚点', async () => {
  const worker: {
    postMessage: ReturnType<typeof vi.fn<(reply: ExcelWorkerReply) => void>>
    onmessage?: (event: MessageEvent<ExcelWorkerTask>) => Promise<void>
  } = { postMessage: vi.fn() }
  vi.stubGlobal('self', worker)
  await import('../../src/components/C_FilePreview/excel-preview.worker')

  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, { '!ref': 'A1:A5' }, '超限表')
  const worksheet = XLSX.utils.aoa_to_sheet([['工作项', '状态']])
  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }]
  XLSX.utils.book_append_sheet(book, worksheet, '可读表')
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' })
  const file = new File([bytes], 'sample.xlsx')
  const send = (data: ExcelWorkerTask) =>
    worker.onmessage!(new MessageEvent('message', { data }))

  await send({ type: 'open', file, maxCells: 4 })
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    type: 'opened',
    sheetNames: ['超限表', '可读表'],
    first: { error: expect.stringContaining('超过 4 个单元格的预览上限') },
  })
  await send({ type: 'project', index: 1 })
  expect(worker.postMessage).toHaveBeenLastCalledWith({
    type: 'projected',
    result: expect.objectContaining({
      data: [
        expect.objectContaining({
          col_0: expect.objectContaining({
            displayValue: '工作项',
            colspan: 2,
          }),
        }),
      ],
      mergeAnchors: [{ rowIndex: 0, columnIndex: 0 }],
    }),
  })
})

test('快速切换只等待最新工作表，文件换源和卸载释放对应 worker', async () => {
  const wrapper = mount(FilePreview, {
    props: { file: localFile('旧文件'), inline: true },
    global: { stubs: { C_Icon: true } },
  })
  await flushPromises()
  const [oldWorker] = FakeExcelWorker.instances
  expect(oldWorker.postMessage).toHaveBeenCalledWith({
    type: 'open',
    file: expect.any(File),
    maxCells: 100_000,
  })
  oldWorker.reply({
    type: 'opened',
    sheetNames: ['首表', '第二表', '第三表', '第四表'],
    first: projection('旧首表数据'),
  })
  await flushPromises()
  expect(wrapper.get('.excel-table').text()).toContain('旧首表数据')

  const activate = (index: number) =>
    wrapper.findAll('[role="tab"]')[index].trigger('click')
  await activate(1)
  expect(wrapper.get('.excel-container').attributes('aria-busy')).toBe('true')
  await activate(2)
  await activate(3)
  expect(oldWorker.postMessage.mock.calls.map(([task]) => task)).toEqual([
    expect.objectContaining({ type: 'open' }),
    { type: 'project', index: 1 },
  ])
  oldWorker.reply({ type: 'projected', result: projection('已过时的第二表') })
  await flushPromises()
  expect(oldWorker.postMessage).toHaveBeenLastCalledWith({
    type: 'project',
    index: 3,
  })
  expect(wrapper.text()).not.toContain('已过时的第二表')
  oldWorker.reply({ type: 'projected', result: projection('最新的第四表') })
  await flushPromises()
  expect(wrapper.get('.excel-table').text()).toContain('最新的第四表')
  expect(wrapper.get('.excel-container').attributes('aria-busy')).toBe('false')

  await activate(0)
  await activate(3)
  expect(wrapper.get('.excel-table').text()).toContain('最新的第四表')
  expect(oldWorker.postMessage).toHaveBeenCalledTimes(3)

  await activate(2)
  await wrapper.setProps({ file: localFile('新文件') })
  await flushPromises()
  expect(oldWorker.terminate).toHaveBeenCalledOnce()
  oldWorker.reply({ type: 'projected', result: projection('已过时的第三表') })
  const newWorker = FakeExcelWorker.instances[1]
  newWorker.reply({
    type: 'opened',
    sheetNames: ['首表'],
    first: projection('新文件数据'),
  })
  await flushPromises()
  expect(wrapper.get('.excel-table').text()).toContain('新文件数据')
  expect(wrapper.text()).not.toContain('已过时的第三表')

  wrapper.unmount()
  expect(newWorker.terminate).toHaveBeenCalledOnce()
})
