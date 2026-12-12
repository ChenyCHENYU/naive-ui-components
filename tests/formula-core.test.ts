import { describe, expect, test } from 'bun:test'
import { effectScope, reactive, ref } from 'vue'
import { useFormulaEditor } from '../src/components/C_FormulaEditor/composables/useFormulaEditor'
import type { FormulaEditorProps } from '../src/components/C_FormulaEditor/types'
import { DEFAULT_FUNCTIONS } from '../src/components/C_FormulaEditor/constants'
import { useFormulaParser } from '../src/components/C_FormulaEditor/composables/useFormulaParser'

describe('C_FormulaEditor input contracts', () => {
  test('rejects incomplete formulas while preserving unary operators', () => {
    const parser = useFormulaParser(ref([]), ref([]))
    expect(parser.validate('1 +').valid).toBe(false)
    expect(parser.validate('1,').valid).toBe(false)
    expect(parser.validate('* 2').valid).toBe(false)
    expect(parser.validate('-2 + 3').valid).toBe(true)
    expect(parser.validate('NOT TRUE').valid).toBe(true)
  })

  test('disabled editor is a read-only native textarea and exposes native controls', async () => {
    const input = await Bun.file(
      new URL(
        '../src/components/C_FormulaEditor/components/FormulaInput.vue',
        import.meta.url
      )
    ).text()
    const panel = await Bun.file(
      new URL(
        '../src/components/C_FormulaEditor/components/VariablePanel.vue',
        import.meta.url
      )
    ).text()
    expect(input).toContain('<textarea')
    expect(input).toContain(':readonly="disabled"')
    expect(input).not.toContain('contenteditable=')
    expect(input).not.toContain("if (e.key === 'Tab')")
    expect(panel).toContain(':disabled="disabled"')
    expect(panel).toContain('type="button"')
  })
})

test('operator and delimiter values retain their literal or variable meaning', () => {
  const parser = useFormulaParser(
    ref([{ name: '+', field: 'total', type: 'number' }]),
    ref(DEFAULT_FUNCTIONS)
  )
  for (const [formula, result] of [
    ['IF(TRUE, "+", "-")', '+'],
    ['IF(FALSE, "(", ")")', ')'],
    ['"NOT"', 'NOT'],
    ['[+] * 2', 6],
  ] as const) {
    const analysis = parser.analyze(formula)
    expect(analysis.validation.valid).toBe(true)
    expect(
      analysis.compiled!.evaluate(new Map([['+', 'total']]), { total: 3 })
    ).toBe(result)
  }
  for (const formula of ['1 "+" 2', 'SUM(1 "," 2)', 'TRUE "?" 1 : 0'])
    expect(parser.validate(formula).valid).toBe(false)
})

test('parenthesized operands keep the infix operator even with a restricted function list', () => {
  const parser = useFormulaParser(ref([]), ref([]))
  const analysis = parser.analyze('TRUE AND (FALSE OR (TRUE))')
  expect(analysis.validation.valid).toBe(true)
  expect(
    analysis.tokens
      .filter(token => token.type === 'operator')
      .map(token => token.value)
  ).toEqual(['AND', 'OR'])
  expect(parser.validate('AND(TRUE, TRUE)').valid).toBe(false)
})

test('sample edits reuse the referenced catalog subset and keep declaration order', () => {
  const scope = effectScope()
  let fieldReads = 0
  let unusedSampleReads = 0
  const props = reactive<FormulaEditorProps>({
    modelValue: '[金额] + amount + quantity',
    variables: [
      { name: '数量', field: 'quantity', type: 'number' },
      { name: '金额', field: 'amount', type: 'number' },
      {
        name: '备注',
        get field() {
          fieldReads++
          return 'memo'
        },
        type: 'text',
      },
    ],
    sampleData: {
      amount: 2,
      quantity: 3,
      get memo() {
        unusedSampleReads++
        return 'unused'
      },
    },
  })
  const editor = scope.run(() => useFormulaEditor(props))!
  try {
    expect(editor.usedVariables.value.map(v => v.field)).toEqual([
      'quantity',
      'amount',
    ])
    expect(editor.evalResult.value.result).toBe(7)
    fieldReads = 0
    editor.updateSample('amount', 4)
    expect(editor.usedVariables.value.map(v => v.value)).toEqual([3, 4])
    expect(editor.evalResult.value.result).toBe(11)
    expect(fieldReads).toBe(0)
    expect(unusedSampleReads).toBe(0)
    delete props.sampleData!.quantity
    expect(editor.evalResult.value.success).toBe(false)
    props.sampleData!.quantity = 0
    expect(editor.evalResult.value.result).toBe(8)
  } finally {
    scope.stop()
  }
})
