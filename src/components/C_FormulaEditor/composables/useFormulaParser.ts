/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-10-07
 * @Description: 公式高亮与校验复用安全编译器，语法规则只维护一份
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
 */
import { computed, type Ref } from 'vue'
import type {
  FormulaFunction,
  FormulaToken,
  FormulaValidation,
  FormulaVariable,
} from '../types'
import {
  compileFormulaTokens,
  type ExpressionToken,
  tokenizeSafeExpression,
} from '../utils/safeExpression'

interface FormulaAnalysis {
  tokens: FormulaToken[]
  validation: FormulaValidation
  compiled: ReturnType<typeof compileFormulaTokens> | null
}

interface FormulaRegistry {
  names: Set<string>
  fields: Set<string>
  functions: Set<string>
}

function unknownReference(token: FormulaToken, registry: FormulaRegistry) {
  if (token.type === 'variable' && !registry.names.has(token.value))
    return '变量'
  if (
    token.type === 'function' &&
    !registry.functions.has(token.value.toUpperCase())
  )
    return '函数'
  if (
    token.type === 'text' &&
    /^[A-Za-z_]\w*$/.test(token.value) &&
    !/^(true|false)$/i.test(token.value) &&
    !registry.fields.has(token.value)
  )
    return '字段'
}

function beginsOperand(previous?: ExpressionToken): boolean {
  if (!previous || previous.type === 'operator') return true
  return previous.type === 'punctuation' && previous.value !== ')'
}

/** 高亮保留字符串和变量的原始区间，AND/OR 根据操作数位置区分中缀和函数。 */
function highlightType(
  token: ExpressionToken,
  previous?: ExpressionToken,
  next?: ExpressionToken
): FormulaToken['type'] {
  if (token.type === 'number' || token.type === 'variable') return token.type
  if (token.type === 'punctuation')
    return token.value === ',' ? 'comma' : 'paren'
  if (next?.type === 'punctuation' && next.value === '(') {
    if (token.type === 'identifier') return 'function'
    if (
      token.type === 'operator' &&
      beginsOperand(previous) &&
      ['AND', 'OR', 'NOT'].includes(token.value)
    )
      return 'function'
  }
  return token.type === 'operator' ? 'operator' : 'text'
}

function highlight(
  formula: string,
  lexical: ExpressionToken[]
): FormulaToken[] {
  const tokens: FormulaToken[] = []
  let end = 0
  lexical.forEach((token, index) => {
    if (token.type === 'eof') return
    if (token.position > end)
      tokens.push({
        type: 'space',
        value: formula.slice(end, token.position),
        start: end,
        end: token.position,
      })
    const raw = formula
      .slice(token.position, lexical[index + 1]?.position ?? formula.length)
      .trimEnd()
    end = token.position + raw.length
    const type = highlightType(token, lexical[index - 1], lexical[index + 1])
    tokens.push({
      type,
      value: type === 'variable' ? token.value : raw,
      start: token.position,
      end,
    })
  })
  if (end < formula.length)
    tokens.push({
      type: 'space',
      value: formula.slice(end),
      start: end,
      end: formula.length,
    })
  return tokens
}

function plainText(formula: string): FormulaToken[] {
  return formula
    ? [{ type: 'text', value: formula, start: 0, end: formula.length }]
    : []
}

/** 在不执行公式、不需要试算值的情况下完成完整语法检查。 */
export function useFormulaParser(
  variables: Ref<FormulaVariable[]>,
  functions: Ref<FormulaFunction[]>
) {
  const variableNames = computed(
    () => new Set(variables.value.map(variable => variable.name))
  )
  const variableFields = computed(
    () => new Set(variables.value.map(variable => variable.field))
  )
  const functionNames = computed(
    () => new Set(functions.value.map(fn => fn.name.toUpperCase()))
  )
  const registry = computed(() => ({
    names: variableNames.value,
    fields: variableFields.value,
    functions: functionNames.value,
  }))
  let cached: {
    formula: string
    registry: FormulaRegistry
    analysis: FormulaAnalysis
  } | null = null

  function tokenize(formula: string): FormulaToken[] {
    try {
      return highlight(formula, tokenizeSafeExpression(formula))
    } catch {
      return plainText(formula)
    }
  }

  /** 对相同公式与变量定义复用编译结果，调整试算值时不重新解析。 */
  function analyze(formula: string): FormulaAnalysis {
    const currentRegistry = registry.value
    if (cached?.formula === formula && cached.registry === currentRegistry)
      return cached.analysis
    const analysis: FormulaAnalysis = {
      tokens: [],
      validation: {
        valid: true,
        message: formula.trim() ? '语法校验通过' : '尚未输入公式',
      },
      compiled: null,
    }
    try {
      const lexical = tokenizeSafeExpression(formula)
      analysis.tokens = highlight(formula, lexical)
      if (formula.trim()) {
        analysis.compiled = compileFormulaTokens(lexical)
        for (const token of analysis.tokens) {
          const kind = unknownReference(token, currentRegistry)
          if (kind)
            throw new Error(
              `第 ${token.start + 1} 个字符处：未知${kind}「${token.value}」`
            )
        }
      }
    } catch (error) {
      if (!analysis.tokens.length) analysis.tokens = plainText(formula)
      const message = error instanceof Error ? error.message : String(error)
      const position = /第 (\d+) 个字符/.exec(message)
      analysis.validation = {
        valid: false,
        message,
        ...(position ? { position: Number(position[1]) - 1 } : {}),
      }
      analysis.compiled = null
    }
    cached = { formula, registry: currentRegistry, analysis }
    return analysis
  }

  /** 保持既有校验 API。 */
  function validate(formula: string): FormulaValidation {
    return analyze(formula).validation
  }
  /** 仅替换真实变量引用，保留字符串字面值与全部原始空白。 */
  function toEvalExpression(
    formula: string,
    variableMap: Map<string, string>
  ): string {
    let end = 0
    let result = ''
    for (const token of tokenize(formula).filter(
      item => item.type === 'variable'
    )) {
      result +=
        formula.slice(end, token.start) +
        (variableMap.get(token.value) ?? `__unknown_${token.value}__`)
      end = token.end
    }
    return result + formula.slice(end)
  }
  return {
    tokenize,
    analyze,
    validate,
    toEvalExpression,
    variableNames,
    functionNames,
  }
}
