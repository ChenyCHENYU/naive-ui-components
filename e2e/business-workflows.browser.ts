import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'

async function openScrollingProductionSplit(page: Page) {
  await page.setViewportSize({ width: 1988, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/business-scenarios.html')
  const layout = page.getByTestId('production-layout')
  const separator = layout.getByRole('separator', {
    name: '调整订单池与分配区高度',
  })
  const gutter = layout.locator(':scope > .c-split-pane > .split-gutter')
  await layout.evaluate(element => {
    const split = element.querySelector<HTMLElement>(':scope > .c-split-pane')
    if (!split) throw new Error('Missing production split')
    Object.assign(element.style, {
      height: '245px',
      overflow: 'auto',
      overflowAnchor: 'none',
    })
    split.style.height = '520px'
  })
  return { layout, gutter, separator }
}

const hitPoint = (target: Locator) =>
  target.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    const point = { x: x + width / 2, y: y + height / 2 }
    const hit = element.ownerDocument.elementFromPoint(point.x, point.y)
    return element.contains(hit) ? point : null
  })

test('master/detail switches cancel old work and clearing removes both children', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  const production = page.getByTestId('production-scenario')
  await production.getByRole('row').filter({ hasText: 'Q355B' }).click()
  await production.getByRole('row').filter({ hasText: 'HRB400E' }).click()
  await expect(page.getByTestId('bound-heats')).toContainText('H-02')
  await expect(page.getByTestId('slab-candidates')).toContainText('MAT-02')
  await expect(page.getByTestId('bound-heats')).not.toContainText('H-01')
  await production.getByRole('button', { name: '清空订单' }).click()
  await expect(page.getByTestId('bound-heats')).not.toContainText('H-02')
  await expect(page.getByTestId('slab-candidates')).not.toContainText('MAT-02')
})

test('one child error and retry leave its sibling usable', async ({ page }) => {
  await page.goto('/business-scenarios.html')
  await page.getByRole('button', { name: '下次炉次查询失败' }).click()
  await page
    .getByTestId('production-scenario')
    .getByRole('row')
    .filter({ hasText: 'Q355B' })
    .click()
  await expect(page.getByTestId('bound-heats').getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('slab-candidates')).toContainText('MAT-01')
  await page.getByRole('button', { name: '重试炉次' }).click()
  await expect(page.getByTestId('bound-heats')).toContainText('H-01')
  await expect(page.getByTestId('bound-heats').getByRole('alert')).toHaveCount(
    0
  )
  await expect(page.getByTestId('slab-candidates')).toContainText('MAT-01')
})

test('real consecutive inputs preserve exact quality values and separate sample drafts', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  const device = page.getByTestId('device-04')
  const inputs = device.getByRole('textbox')
  await inputs.nth(0).fill('0.00000')
  await inputs.nth(0).press('Tab')
  await expect(inputs.nth(1)).toBeFocused()
  await inputs.nth(1).fill('0.01000')
  await page.getByRole('button', { name: '生成整合载荷' }).click()
  await expect(page.getByTestId('integrated-results')).toContainText('0.00000')
  await expect(page.getByTestId('integrated-results')).toContainText('0.01000')
  await inputs.nth(1).fill('0.02000')
  await expect(page.getByTestId('integrated-results')).toContainText('0.01000')
  await page.getByRole('button', { name: 'S-002', exact: true }).click()
  await expect(inputs.nth(0)).toHaveValue('')
  await expect(inputs.nth(1)).toHaveValue('')
  await inputs.nth(1).fill('ND')
  await page.getByRole('button', { name: 'S-001', exact: true }).click()
  await expect(inputs.nth(0)).toHaveValue('0.00000')
  await expect(inputs.nth(1)).toHaveValue('0.02000')
  await page.getByRole('button', { name: '新增04设备行' }).click()
  await expect(inputs).toHaveCount(4)
  await page.getByRole('button', { name: '删除04设备末行' }).click()
  await expect(inputs).toHaveCount(2)
  await expect(inputs.nth(1)).toHaveValue('0.02000')
})

test('nested split tables recover their measured width after hidden resize', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  await page
    .getByTestId('production-scenario')
    .getByRole('row')
    .filter({ hasText: 'Q355B' })
    .click()
  await expect(page.getByTestId('bound-heats')).toContainText('H-01')
  const layout = page.getByTestId('production-layout')
  const before = await layout.boundingBox()
  expect(before).not.toBeNull()
  await page.getByRole('button', { name: '隐藏分配工作台' }).click()
  await expect(layout).toBeHidden()
  await page.setViewportSize({ width: 900, height: 900 })
  await page.getByRole('button', { name: '显示分配工作台' }).click()
  await expect(layout).toBeVisible()
  await expect(page.getByTestId('bound-heats')).toContainText('H-01')
  await expect
    .poll(() => layout.evaluate(element => element.clientWidth))
    .toBeLessThan(before!.width)
  const panels = await layout
    .locator('.c-table-surface')
    .evaluateAll(elements =>
      elements.map(element => {
        const rect = element.getBoundingClientRect()
        return { width: rect.width, height: rect.height }
      })
    )
  expect(panels).toHaveLength(3)
  for (const panel of panels) {
    expect(panel.width).toBeGreaterThan(150)
    expect(panel.height).toBeGreaterThan(60)
  }
})

test('the split grip leaves adjacent actions clickable and both arrow controls usable', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  const layout = page.getByTestId('production-layout')
  const grip = layout.getByRole('separator', {
    name: '调整订单池与分配区高度',
  })
  const gutter = layout.locator(':scope > .c-split-pane > .split-gutter')
  await grip.scrollIntoViewIfNeeded()
  await gutter.evaluate(element => {
    const panel = element.nextElementSibling
    if (!(panel instanceof HTMLElement)) throw new Error('Missing second panel')
    const action = document.createElement('button')
    action.type = 'button'
    action.textContent = '邻接操作'
    Object.assign(action.style, {
      position: 'absolute',
      insetBlockStart: '0',
      insetInlineStart: '50%',
      transform: 'translateX(-50%)',
    })
    action.addEventListener('click', () => {
      action.textContent = '邻接操作已执行'
    })
    panel.append(action)
  })

  await grip.hover()
  const handle = (await grip.boundingBox())!
  await page.mouse.click(
    handle.x + handle.width / 2,
    handle.y + handle.height + 2
  )
  await expect(
    page.getByRole('button', { name: '邻接操作已执行' })
  ).toBeVisible()

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await grip.hover()
  const first = gutter.locator('.split-gutter__collapse-btn--first')
  const arrow = (await first.boundingBox())!
  const y = handle.y + 3
  // 这段路径在分割条之外，只有真正的箭头应接收点击。
  await page.mouse.move((arrow.x + arrow.width + handle.x) / 2, y)
  await page.mouse.click(arrow.x + arrow.width / 2, y)
  await expect(first).toHaveAttribute('aria-expanded', 'false')
  await first.click()
  await grip.hover()
  const second = gutter.locator('.split-gutter__collapse-btn--second')
  await second.click()
  await expect(second).toHaveAttribute('aria-expanded', 'false')
  await second.click()
  await expect(grip).toHaveAttribute('aria-valuenow', '40')
})

test('collapse keeps both restore arrows reachable in a scrolling split layout with reduced motion', async ({
  page,
}) => {
  const { layout, gutter, separator } = await openScrollingProductionSplit(page)
  const firstPanel = layout.locator(
    ':scope > .c-split-pane > .split-panel--first'
  )
  const restorePoint = (name: string) =>
    hitPoint(gutter.getByRole('button', { name }))

  await separator.press('ArrowDown')
  await expect(separator).toHaveAttribute('aria-valuenow', '42')
  await gutter.getByRole('button', { name: '折叠第二面板' }).click()
  await expect(separator).toHaveAttribute('aria-valuenow', '100')
  expect(
    await firstPanel.evaluate(element => ({
      flexGrow: getComputedStyle(element).flexGrow,
      animations: element.getAnimations().length,
    }))
  ).toEqual({ flexGrow: '100', animations: 0 })
  // Use hit testing and a raw mouse click so Playwright cannot reveal the arrow.
  await expect.poll(() => restorePoint('展开第二面板')).not.toBeNull()
  const point = (await restorePoint('展开第二面板'))!
  await page.mouse.click(point.x, point.y)
  await expect(separator).toHaveAttribute('aria-valuenow', '42')

  await separator.focus()
  await layout.evaluate(element => (element.scrollTop = 120))
  await page.keyboard.press('Enter')
  await expect(separator).toHaveAttribute('aria-valuenow', '0')
  await expect.poll(() => restorePoint('展开首面板')).not.toBeNull()
  await expect(separator).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(separator).toHaveAttribute('aria-valuenow', '42')
})

test('the split grip continues a drag from the current collapse animation position', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/business-scenarios.html')
  const layout = page.getByTestId('production-layout')
  const separator = layout.getByRole('separator', {
    name: '调整订单池与分配区高度',
  })
  const gutter = layout.locator(':scope > .c-split-pane > .split-gutter')
  const panels = layout.locator(':scope > .c-split-pane > .split-panel')

  // Pause the real animations before taking measurements or sending pointer input.
  await separator.evaluate(element => {
    const gutter = element.closest('.split-gutter')
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const panels = [
        gutter?.previousElementSibling,
        gutter?.nextElementSibling,
      ]
      for (const panel of panels) {
        for (const animation of panel?.getAnimations() ?? []) {
          animation.pause()
          animation.currentTime =
            Number(animation.effect?.getTiming().duration) / 4
        }
      }
    })
    observer.observe(element, {
      attributes: true,
      attributeFilter: ['aria-valuenow'],
    })
  })

  await separator.focus()
  await gutter.getByRole('button', { name: '折叠第二面板' }).press('Enter')
  await expect(separator).toHaveAttribute('aria-valuenow', '100')

  const [first, second] = await panels.evaluateAll(elements =>
    elements.map(element => ({
      height: element.getBoundingClientRect().height,
      animations: element.getAnimations().length,
    }))
  )
  expect(first.animations).toBe(1)
  expect(second.animations).toBe(1)
  const height = first.height + second.height
  const visibleSize = (first.height / height) * 100
  expect(visibleSize).toBeGreaterThan(55)
  expect(visibleSize).toBeLessThan(99)

  const point = await hitPoint(separator)
  expect(point).not.toBeNull()
  const targetSize = 45
  const delta = Math.round(((targetSize - visibleSize) * height) / 100)
  await page.mouse.move(point!.x, point!.y)
  await page.mouse.down()
  await page.mouse.move(point!.x, point!.y + delta, { steps: 4 })
  await page.mouse.up()

  await expect
    .poll(() => separator.getAttribute('aria-valuenow').then(Number))
    .toBeCloseTo(targetSize, 0)
  expect(
    await panels.evaluateAll(elements =>
      elements.map(element => element.getAnimations().length)
    )
  ).toEqual([0, 0])
})

test('dragging a split beyond the scroll edge leaves the grip immediately draggable back', async ({
  page,
}) => {
  const { layout, separator } = await openScrollingProductionSplit(page)
  const bottom = await layout.evaluate(
    element => element.getBoundingClientRect().bottom
  )
  await expect(separator).toHaveAttribute('aria-valuenow', '40')
  await expect.poll(() => hitPoint(separator)).not.toBeNull()
  const start = (await hitPoint(separator))!
  const scrollTop = () => layout.evaluate(element => element.scrollTop)
  const initialScroll = await scrollTop()

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x, bottom + 110, { steps: 10 })
  await expect(separator).toHaveAttribute('aria-valuenow', '60')
  expect(await scrollTop()).toBe(initialScroll)
  await page.mouse.up()

  // A locator drag would scroll the clipped grip into view and hide the bug.
  await expect.poll(() => hitPoint(separator)).not.toBeNull()
  expect(await scrollTop()).toBeGreaterThan(initialScroll)
  const end = (await hitPoint(separator))!
  await page.mouse.move(end.x, end.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y - 105, { steps: 8 })
  await page.mouse.up()

  const splitSize = () => separator.getAttribute('aria-valuenow').then(Number)
  await expect.poll(splitSize).toBeLessThan(48)
  await expect.poll(splitSize).toBeGreaterThanOrEqual(25)
  await expect.poll(() => hitPoint(separator)).not.toBeNull()
})

test('the split restores the grip with a gradual scroll when motion is enabled', async ({
  page,
}) => {
  const { layout, separator } = await openScrollingProductionSplit(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await layout.evaluate(element => {
    let scrollFrames = 0
    element.addEventListener('scroll', () => {
      element.setAttribute('data-scroll-frames', String(++scrollFrames))
    })
  })

  const start = (await hitPoint(separator))!
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x, start.y + 150, { steps: 8 })
  await page.mouse.up()
  await expect(separator).toHaveAttribute('aria-valuenow', '60')

  await expect
    .poll(() => layout.getAttribute('data-scroll-frames').then(Number))
    .toBeGreaterThan(1)
  await expect(separator).toBeInViewport({ ratio: 1 })
  await expect.poll(() => hitPoint(separator)).not.toBeNull()
})

test('material navigation cancels drafts, returns focus, and commits only the confirmed identity', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  const trigger = page
    .getByTestId('material-picker')
    .getByRole('button')
    .first()
  await expect(trigger).toHaveText('圆钢 1')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '选择合同物料' })
  await expect(dialog).toBeVisible()
  await dialog.getByText('合金', { exact: true }).click()
  const alloy = dialog.getByRole('row').filter({ hasText: 'M-6' })
  await alloy.locator('.el-radio').click()
  await expect(alloy.getByRole('radio')).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(page.getByTestId('material-value')).toHaveText(
    '已提交物料：material-1'
  )
  await trigger.click()
  await dialog.getByText('合金', { exact: true }).click()
  await alloy.locator('.el-radio').click()
  await expect(alloy.getByRole('radio')).toBeChecked()
  await dialog.getByRole('button', { name: '确定', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('material-value')).toHaveText(
    '已提交物料：material-6'
  )
  await expect(trigger).toHaveText('合金 2')
})

test('organization selection distinguishes same-name people by the configured code', async ({
  page,
}) => {
  await page.goto('/business-scenarios.html')
  await page.getByTestId('operator-picker').getByRole('button').first().click()
  const dialog = page.getByRole('dialog', { name: '选择配料人员' })
  await expect(dialog).toBeVisible()
  await dialog.getByText('轧钢班组', { exact: true }).first().click()
  const person = dialog.getByRole('row').filter({ hasText: 'U002' })
  await person.locator('.el-radio').click()
  await expect(person.getByRole('radio')).toBeChecked()
  await dialog.getByRole('button', { name: '确定', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('operator-value')).toHaveText(
    '已提交工号：U002'
  )
})

test('quick picker Escape preserves committed data and a new scope replaces old candidates', async ({
  page,
}) => {
  await page.goto('/')
  const quick = page.getByPlaceholder('输入物料编码，或打开完整选择')
  await quick.fill('M0002')
  const popup = page.getByRole('dialog', { name: '选择可用物料' })
  await expect(
    popup.getByRole('row').filter({ hasText: 'M0002' })
  ).toBeVisible()
  const candidate = popup.getByRole('row').filter({ hasText: 'M0002' })
  await candidate.locator('.el-checkbox').click()
  await expect(candidate.getByRole('checkbox')).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(popup).toBeHidden()
  await expect(quick).toBeFocused()
  await expect(page.getByTestId('picker-result')).toHaveText('尚未确认选择')
  await page.getByText('验证异常与上下文', { exact: true }).click()
  await page.getByRole('button', { name: '切换工厂（F01）' }).click()
  await quick.fill('M00')
  await expect(
    popup.getByRole('row').filter({ hasText: 'M0025' })
  ).toBeVisible()
  await expect(popup).not.toContainText('M0002')
  await expect(popup).toContainText('已选 0')
})

test('local table picker row activation updates only the Search draft, then Search applies it', async ({
  page,
}) => {
  await page.goto('/contracts.html')
  const section = page.getByTestId('location-picker-contract')
  const input = section.getByPlaceholder('按编码或名称查找货位')
  const popup = page.getByRole('dialog', { name: '选择库区货位' })
  const row = (code: string) =>
    popup
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: code, exact: true }) })
  const result = section.getByTestId('location-selection')

  await input.click()
  await expect(row('BIN-00')).toBeVisible()
  await expect(row('BIN-00')).toHaveAttribute('aria-disabled', 'true')
  await row('BIN-00')
    .getByText('BIN-00', { exact: true })
    .click({ force: true })
  await expect(result).toContainText('当前货位：未选')
  await expect(popup).toBeVisible()
  await input.fill('bin-02')
  await expect(row('BIN-02')).toBeVisible()
  await expect(row('BIN-00')).toHaveCount(0)
  await row('BIN-02').getByText('BIN-02', { exact: true }).click()
  await expect(popup).toBeHidden()
  await expect(input).toHaveValue('BIN-02')
  await expect(input).toBeFocused()
  await expect(result).toHaveText('当前货位：2；已查询：未查询')
  await section.getByRole('button', { name: '搜索', exact: true }).click()
  await expect(result).toHaveText('当前货位：2；已查询：2')
})

test(
  'quick picker can focus a virtual row beyond the viewport and cancel or commit by keyboard',
  {
    annotation: {
      type: 'firefox-virtual-scroll',
      description: 'Keyboard focus crosses a native virtual window',
    },
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/contracts.html')
    const section = page.getByTestId('location-picker-contract')
    const input = section.getByPlaceholder('按编码或名称查找货位')
    const popup = page.getByRole('dialog', { name: '选择库区货位' })
    const row = (code: string) =>
      popup
        .getByRole('row')
        .filter({ has: page.getByRole('cell', { name: code, exact: true }) })
    const result = section.getByTestId('location-selection')

    await input.click()
    await expect(row('BIN-00')).toBeVisible()
    expect((await popup.boundingBox())?.width).toBeLessThanOrEqual(390)
    await input.press('ArrowDown')
    await expect(row('BIN-01')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(input).toBeFocused()

    await input.click()
    await expect(row('BIN-00')).toBeVisible()
    await expect(row('BIN-41')).toHaveCount(0)
    await input.press('ArrowUp')
    await expect(row('BIN-41')).toBeFocused()
    await expect(row('BIN-41')).toBeInViewport()
    await expect(row('BIN-00')).toHaveCount(0)
    await page.keyboard.press('ArrowUp')
    await expect(row('BIN-40')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(popup).toBeHidden()
    await expect(input).toHaveValue('BIN-40')
    await expect(input).toBeFocused()
    await expect(result).toHaveText('当前货位：40；已查询：未查询')
  }
)

test('remote tree error retries and scope replacement cannot restore obsolete search results', async ({
  page,
}) => {
  await page.goto('/contracts.html')
  const tree = page.locator('.c-tree').first()
  const search = tree.getByRole('textbox').first()
  await page.getByRole('button', { name: '下次查询失败', exact: true }).click()
  await search.fill('水泵')
  await expect(
    tree.getByRole('button', { name: '重试', exact: true })
  ).toBeVisible()
  await tree.getByRole('button', { name: '重试', exact: true }).click()
  await expect(tree.getByText('循环水泵', { exact: true })).toBeVisible()
  await search.fill('备用')
  await page.getByRole('button', { name: '切换范围', exact: true }).click()
  await expect(search).toHaveValue('')
  await expect(page.locator('.contract-output').first()).toContainText(
    'factory-B'
  )
  await search.fill('轴承')
  await expect(tree.getByText('轧机轴承', { exact: true })).toBeVisible()
  await expect(tree.getByText('备用轴承', { exact: true })).toBeVisible()
  await expect(tree.getByText('循环水泵', { exact: true })).toHaveCount(0)
})
