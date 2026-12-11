import {
  BasicRules,
  toElementRule,
  type ElementRule,
  type NaiveRule,
  type RuleSpec,
} from '@robot-admin/form-validate'
import type { FormItemRule } from 'element-plus'

/** 原生规则、历史预设和框架无关规则均可直接作为字段配置。 */
export type FormValidationRule =
  FormItemRule | ElementRule | NaiveRule | RuleSpec

export {
  ELEMENT_COMBOS,
  ELEMENT_RULES,
  PRESET_RULES,
  NAIVE_COMBOS,
  SPEC_RULES,
} from '@robot-admin/form-validate'
export type { RuleSpec } from '@robot-admin/form-validate'

function isRuleSpec(rule: FormValidationRule): rule is RuleSpec {
  return 'validate' in rule && typeof rule.validate === 'function'
}

/** 适配历史两参数验证器和 input 触发器，保留 Element 原生验证回调。 */
export function resolveFormRules(
  rules: readonly FormValidationRule[] = []
): FormItemRule[] {
  return rules.map(rule => {
    if (isRuleSpec(rule)) return toElementRule(rule) as FormItemRule
    const { trigger, validator, asyncValidator, ...attributes } = rule
    const normalize = (event: string) => (event === 'input' ? 'change' : event)
    const normalizedTrigger = Array.isArray(trigger)
      ? [...new Set(trigger.map(normalize))]
      : trigger && normalize(trigger)
    const normalized: FormItemRule = {
      ...attributes,
      trigger: normalizedTrigger,
    }
    if (asyncValidator) {
      normalized.asyncValidator = (...args) =>
        Reflect.apply(asyncValidator, undefined, args)
    }
    if (validator) {
      if (validator.length >= 3)
        normalized.validator = validator as FormItemRule['validator']
      else
        normalized.validator = (...args) => {
          const result = Reflect.apply(validator, undefined, args)
          // async-validator handles boolean, Error and Promise results itself.
          return result === undefined ? true : result
        }
    }
    return normalized
  })
}

/** 必填判断复用验证库，提示文案由组件的语言配置提供。 */
export function createRequiredFormRule(
  label: string,
  message: string
): FormItemRule {
  return toElementRule({
    ...BasicRules.required(label, ['change', 'blur']),
    message,
  }) as FormItemRule
}
