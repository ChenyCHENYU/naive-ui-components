/**
 * 工作流验证 Composable
 * 封装流程校验逻辑、错误展示和节点定位
 */

import { ref, onBeforeUnmount, onActivated, onDeactivated, type Ref } from 'vue'
import { useComponentFeedback } from '../../../component-config'
import type {
  WorkflowNode,
  WorkflowEdge,
  ValidationError,
  WorkflowConditionField,
  WorkflowViewport,
} from '../types'
import { FIELD_DISPLAY_NAMES, ERROR_TYPE_TEXTS } from '../data'
import { validateWorkflowStructure } from './workflowStructure'
import { isCompleteCondition } from '../conditions'

export interface WorkflowValidationOptions {
  /** 定位错误节点后打开配置弹窗的回调 */
  onShowNodeConfig?: (node: WorkflowNode) => void
  /** 验证失败时的外部回调（通常用于 emit） */
  onValidateError?: (errors: ValidationError[]) => void
  /** 默认允许循环以兼容通用流程；审批业务可显式关闭。 */
  allowCycles?: boolean | (() => boolean)
  conditionFields?: () => readonly WorkflowConditionField[] | undefined
}

/** 工作流验证 —— 封装流程校验逻辑、错误展示和节点定位 */
export function useWorkflowValidation(
  nodes: Ref<WorkflowNode[]>,
  edges: Ref<WorkflowEdge[]>,
  vueFlowRef: Ref<WorkflowViewport | null | undefined>,
  options?: WorkflowValidationOptions
) {
  const message = useComponentFeedback()

  /* ─── 响应式状态 ────────────────────────────────────────── */
  const validationErrors = ref<ValidationError[]>([])
  const showValidationErrors = ref(false)
  let jumpTimer: ReturnType<typeof setTimeout> | undefined
  let active = true
  const cancelJump = (): void => {
    if (jumpTimer !== undefined) clearTimeout(jumpTimer)
    jumpTimer = undefined
  }

  /* ─── 核心验证 ──────────────────────────────────────────── */
  /** 执行工作流验证，返回错误列表（纯逻辑，不操作 UI） */
  const validateWorkflow = (): ValidationError[] => {
    const allowCycles =
      typeof options?.allowCycles === 'function'
        ? options.allowCycles()
        : options?.allowCycles
    const errors = validateWorkflowStructure(nodes.value, edges.value, {
      allowCycles,
    })

    nodes.value.forEach(node => {
      /* 审批节点：必须有审批人 */
      if (node.type === 'approval') {
        const approvers =
          'approvers' in node.data && Array.isArray(node.data.approvers)
            ? node.data.approvers
            : []
        if (approvers.length === 0) {
          errors.push({
            nodeId: node.id,
            nodeName: node.data.title,
            field: 'approvers',
            message: '审批节点必须设置至少一个审批人，否则流程无法正常运行',
            type: 'required',
          })
        }
      }

      /* 条件节点：必须有分支且配置完整 */
      if (node.type === 'condition') {
        const conditions =
          'conditions' in node.data && Array.isArray(node.data.conditions)
            ? node.data.conditions
            : []
        if (conditions.length === 0) {
          errors.push({
            nodeId: node.id,
            nodeName: node.data.title,
            field: 'conditions',
            message:
              '条件分支节点必须配置至少一个分支条件，否则无法进行条件判断',
            type: 'required',
          })
        } else {
          const incomplete = conditions.filter(
            condition =>
              !isCompleteCondition(condition, options?.conditionFields?.())
          )
          if (incomplete.length > 0) {
            errors.push({
              nodeId: node.id,
              nodeName: node.data.title,
              field: 'conditions',
              message: `有 ${incomplete.length} 个条件分支配置不完整，请完善所有必填字段`,
              type: 'incomplete',
            })
          }
        }
      }
    })

    return errors
  }

  /* ─── UI 交互 ───────────────────────────────────────────── */
  /** 执行验证并更新 UI 状态（消息提示 + 抽屉） */
  const validateCurrentWorkflow = (): void => {
    const errors = validateWorkflow()
    validationErrors.value = errors

    const blocking = errors.filter(error => error.type !== 'warning')
    if (errors.length === 0) {
      message.success('流程结构和节点配置验证通过；执行规则由业务后端校验')
      showValidationErrors.value = false
    } else if (!blocking.length) {
      message.warning('结构检查通过，仍有兼容性提示可供完善')
      showValidationErrors.value = true
    } else {
      message.error(`发现 ${blocking.length} 个问题，请查看详细错误`)
      showValidationErrors.value = true
      options?.onValidateError?.(errors)
    }
  }

  /** 定位到错误节点并打开配置弹窗 */
  const jumpToErrorNode = (nodeId: string): void => {
    if (!active) return
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node || !vueFlowRef.value) return

    vueFlowRef.value.setCenter?.(node.position.x, node.position.y, {
      zoom: 1.2,
      duration: 800,
    })

    cancelJump()
    jumpTimer = setTimeout(() => {
      jumpTimer = undefined
      // 定位动画期间数据可能被重置或替换，不再打开过期节点的配置。
      if (!active || !nodes.value.includes(node)) return
      options?.onShowNodeConfig?.(node)
      showValidationErrors.value = false
    }, 900)

    message.info(`已定位到节点：${node.data.title}`)
  }

  /* ─── 辅助方法 ──────────────────────────────────────────── */
  const getFieldDisplayName = (field: string): string =>
    FIELD_DISPLAY_NAMES[field] || field

  const getErrorTypeText = (type: string): string =>
    ERROR_TYPE_TEXTS[type] || type

  /** 重置验证状态 */
  const resetValidation = (): void => {
    cancelJump()
    validationErrors.value = []
    showValidationErrors.value = false
  }

  onActivated(() => {
    active = true
  })
  onDeactivated(() => {
    active = false
    cancelJump()
    // 只关闭离开页面的抽屉；保留检查结果供用户返回后主动查看。
    showValidationErrors.value = false
  })
  onBeforeUnmount(() => {
    active = false
    cancelJump()
  })

  return {
    validationErrors,
    showValidationErrors,
    validateWorkflow,
    validateCurrentWorkflow,
    jumpToErrorNode,
    getFieldDisplayName,
    getErrorTypeText,
    resetValidation,
  }
}
