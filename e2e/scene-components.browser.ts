import { expect, test } from './fixtures'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'

test('paste keeps leading zeros, shows unmatched entries, and stages a single draft before confirmation', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const picker = page.getByTestId('paste-material-codes')
  const value = picker.getByTestId('material-ids')
  await picker.getByRole('button', { name: '打开物料选择' }).click()
  await picker.getByRole('button', { name: '批量粘贴' }).click()
  await picker
    .getByRole('textbox', { name: '待匹配编码' })
    .fill('0002\n0002\n9999')
  await picker.getByRole('button', { name: '匹配编码' }).click()
  await expect(picker.getByText('未匹配', { exact: true })).toBeVisible()
  await picker.getByRole('button', { name: '加入 1 项' }).click()
  await expect(value).toHaveText('[]')
  await picker.getByRole('button', { name: '确定', exact: true }).click()
  await expect(value).toHaveText('[2]')
})

test('reviewed contract changes update the displayed order details on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/scenes.html')
  const contract = page.getByTestId('contract-review')
  const detail = contract.getByRole('region', { name: '订单摘要' })
  await expect(detail).toContainText('0 t')
  const changedOnly = contract.getByRole('checkbox', { name: '仅看变更' })
  await expect(changedOnly).toBeChecked()
  await changedOnly.press('Space')
  await expect(contract.getByRole('rowheader', { name: '客户' })).toBeVisible()
  await changedOnly.press('Space')
  await expect(contract.getByRole('rowheader', { name: '客户' })).toHaveCount(0)
  await contract.getByRole('checkbox', { name: '采纳 计划量' }).click()
  await contract.getByRole('button', { name: '采纳所选字段' }).click()
  await expect(detail).toContainText('12 t')
  expect((await detail.boundingBox())?.width).toBeLessThan(390)
})

test('nested quality conditions update a structured model and can be edited in place', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const filter = page.getByTestId('quality-conditions')
  await filter.getByRole('button', { name: '添加条件组' }).first().click()
  await filter
    .getByRole('group', { name: '条件组', exact: true })
    .getByRole('button', { name: '添加条件', exact: true })
    .click()
  await filter.getByRole('textbox', { name: '条件值' }).fill('HEAT-7')
  await expect(filter.getByTestId('filter-model')).toContainText(
    '"field":"heat"'
  )
  await expect(filter.getByTestId('filter-model')).toContainText(
    '"value":"HEAT-7"'
  )
  await filter.getByRole('button', { name: '移除条件组' }).click()
  await expect(filter.getByTestId('filter-model')).not.toContainText('HEAT-7')
})

test('the import wizard waits for explicit confirmation and opens the lazy batch result', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const importer = page.getByTestId('material-import')
  await importer.getByLabel('选择文件').setInputFiles({
    name: 'material.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('code\n0001\n0002\n'),
  })
  await importer.getByRole('button', { name: '运行预检' }).click()
  await expect(importer.getByText('待导入 2 行')).toBeVisible()
  await expect(importer.getByTestId('import-commits')).toHaveText('0')
  await importer.getByRole('button', { name: '确认导入' }).click()
  await expect(importer.getByText('批量操作结果')).toBeVisible()
  await expect(importer.getByTestId('import-commits')).toHaveText('1')
})

test('task board drag sends one controlled move request and keeps blocked cards in place', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const board = page.getByTestId('shipping-board')
  const queued = board.getByRole('region', { name: '待安排' })
  const ready = board.getByRole('region', { name: '已安排' })
  await queued
    .locator('.c-task-board__handle')
    .dragTo(ready.locator('.c-task-board__cards'))
  await expect(board.getByTestId('board-move-source')).toHaveText('drag')
  await expect(ready.getByText('核对发运单')).toBeVisible()
  await expect(queued.getByText('打印标签')).toBeVisible()
  await expect(queued.getByText('核对发运单')).toHaveCount(0)
})

test('resource booking conflicts are keyboard reachable and the range is controlled by the application', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const planner = page.getByTestId('loading-docks')
  const booking = planner.getByRole('button', {
    name: /发运任务乙.*预约时间冲突/,
  })
  await booking.press('Enter')
  await expect(booking).toHaveAttribute('aria-pressed', 'true')
  await expect(planner.getByTestId('active-booking')).toHaveText('slot-2')
  await planner.getByRole('button', { name: '下个时段' }).click()
  await expect(booking).toHaveCount(0)
})

test('choosing a Word attachment loads the document parser and renders its contents', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const evidence = page.getByTestId('loading-evidence')
  await evidence
    .getByLabel('装车资料')
    .setInputFiles(
      fileURLToPath(new URL('./files/loading-note.docx', import.meta.url))
    )
  await expect(evidence.getByText('装车窗口已确认')).toHaveCount(0)
  await evidence.getByRole('button', { name: /loading-note\.docx/ }).click()
  await expect(evidence.getByText('装车窗口已确认')).toBeVisible()
})

function excelAttachment(sheets: Record<string, string>) {
  const workbook = XLSX.utils.book_new()
  for (const [name, value] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([['物料说明'], [value]]),
      name
    )
  }
  return {
    name: 'loading-data.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(
      XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
    ),
  }
}

test('Excel preview starts a local worker on demand and disposes it when the same-named workbook is replaced', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const evidence = page.getByTestId('loading-evidence')
  const file = evidence.getByLabel('装车资料')
  await file.setInputFiles(
    excelAttachment({ 摘要: '原装车批次', 质检明细: '原质检批次' })
  )
  expect(page.workers()).toHaveLength(0)

  const starting = page.waitForEvent('worker', worker =>
    worker.url().includes('excel-preview')
  )
  await evidence.getByRole('button', { name: /loading-data\.xlsx/ }).click()
  const first = await starting
  expect(new URL(first.url()).origin).toBe(new URL(page.url()).origin)

  const table = evidence.locator('.excel-table')
  await expect(table.getByText('原装车批次')).toBeVisible()
  expect(page.workers()).toContain(first)
  await expect(table.getByText('原质检批次')).toHaveCount(0)
  await evidence.locator('.n-tabs-tab').filter({ hasText: '质检明细' }).click()
  await expect(table.getByText('原质检批次')).toBeVisible()

  const replacing = page.waitForEvent('worker', worker =>
    worker.url().includes('excel-preview')
  )
  await file.setInputFiles(excelAttachment({ 摘要: '新装车批次' }))
  const second = await replacing
  await expect.poll(() => page.workers().includes(first)).toBe(false)
  await expect(table.getByText('新装车批次')).toBeVisible()
  expect(page.workers()).toContain(second)
  await expect(table.getByText('原质检批次')).toHaveCount(0)
})

test('Excel preview retains formatted values and sheet navigation when Worker is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      value: undefined,
    })
  })
  await page.goto('/scenes.html')
  const evidence = page.getByTestId('loading-evidence')
  await evidence
    .getByLabel('装车资料')
    .setInputFiles(excelAttachment({ 摘要: '000123', 质检明细: '原始质检' }))
  await evidence.getByRole('button', { name: /loading-data\.xlsx/ }).click()
  const table = evidence.locator('.excel-table')
  await expect(table.getByText('000123', { exact: true })).toBeVisible()
  await evidence.locator('.n-tabs-tab').filter({ hasText: '质检明细' }).click()
  await expect(table.getByText('原始质检')).toBeVisible()
  expect(page.workers()).toHaveLength(0)
})

test('a narrow toolbar loads its overflow menu on demand and reuses the application action', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const toolbar = page.getByTestId('narrow-toolbar')
  await expect(toolbar.getByRole('button', { name: '保存' })).toBeVisible()
  await toolbar.getByRole('button', { name: '更多' }).click()
  await page.getByText('导出', { exact: true }).click()
  await expect(toolbar.getByTestId('toolbar-exports')).toHaveText('1')
})

test('a real double click runs a protected save once and the next activation can run', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/scenes.html')
  const toolbar = page.getByTestId('narrow-toolbar')
  const save = toolbar.getByRole('button', { name: '保存' })
  const count = toolbar.getByTestId('toolbar-saves')

  await save.dblclick()
  await expect(count).toHaveText('1')
  await page.clock.fastForward(301)
  await save.press('Enter')
  await expect(count).toHaveText('2')
})

test('explicit action menus open from the keyboard and preserve hover and pointer selection', async ({
  page,
}) => {
  await page.goto('/scenes.html')
  const toolbar = page.getByTestId('narrow-toolbar')
  const trigger = toolbar.getByRole('button', { name: '发运操作' })
  const count = toolbar.getByTestId('dispatch-confirmations')
  const menu = page.locator('.n-dropdown').filter({ hasText: '确认派发' })
  await trigger.focus()
  await trigger.press('Enter')
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.getByText('暂不可派发')).toBeVisible()
  await trigger.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.press('Enter')
  await expect(menu).toBeVisible()
  await trigger.press('Tab')
  await expect(menu).toBeHidden()
  await expect(trigger).not.toBeFocused()

  await trigger.focus()
  await trigger.press('Space')
  await expect(menu.getByText('暂不可派发')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(count).toHaveText('1')
  await expect(menu).toBeHidden()

  await trigger.hover()
  await menu.getByText('确认派发', { exact: true }).click()
  await expect(count).toHaveText('2')
  await expect(menu).toBeHidden()
})
