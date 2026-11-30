/**
 * 工作流相关类型定义
 */
import type { VNodeChild } from 'vue'
import type { FitViewParams, SetCenterOptions } from '@vue-flow/core'
import type { WorkflowPeopleOptions } from './people'

/** 画布控制只依赖两种 SDK 操作，不向节点及验证逻辑传递完整实例。 */
export interface WorkflowViewport {
  fitView?: (options?: FitViewParams) => void
  setCenter?: (x: number, y: number, options?: SetCenterOptions) => void
}

/* 基础用户类型 */
export interface User {
  id: string
  name: string
  avatar?: string
  department: string
  /** 优先按稳定部门键关联；未提供时仅兼容唯一部门名称。 */
  departmentId?: string
  role: string
  email?: string
  phone?: string
}

/* 角色类型 */
export interface Role {
  id: string
  name: string
  description?: string
  level?: number
}

/* 部门类型 */
export interface Department {
  id: string
  name: string
  parentId?: string
  manager?: string
}

/* 条件类型 */
export interface Condition {
  id: string
  name: string
  field: string
  operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains'
  value: string
  /** 显式分支目标；不传时保留历史未绑定条件的读取行为。 */
  targetNodeId?: string
  /** 默认分支不求值，仅作为设计态兜底声明。 */
  isDefault?: boolean
  /** 非负整数；未指定时按条件数组的顺序展示。 */
  priority?: number
}

export interface WorkflowConditionField {
  key: string
  label: string
  type?: 'text' | 'number' | 'boolean' | 'date'
  operators?: readonly Condition['operator'][]
}

export interface WorkflowNodeRenderContext {
  node: WorkflowNode
  readonly: boolean
  edit: () => void
  remove: () => void
}

export interface WorkflowSlots {
  /** 替换节点内容，连接端口及编辑控件仍由组件管理。 */
  node?: (context: WorkflowNodeRenderContext) => VNodeChild
}

/* 节点状态类型 */
export type NodeStatus =
  'pending' | 'approved' | 'rejected' | 'active' | 'completed'

/* 节点类型 */
export type NodeType = 'start' | 'approval' | 'copy' | 'condition'

/* 审批模式类型 */
export type ApprovalMode = 'any' | 'all' | 'sequence'

/* 验证错误类型 */
export type ValidationErrorType =
  'required' | 'invalid' | 'incomplete' | 'warning' | 'error' | 'custom'

/* 节点数据基础接口 */
export interface BaseNodeData {
  title: string
  status?: NodeStatus
  config?: Record<string, unknown>
  initiators?: User[]
}

/* 开始节点数据 */
export interface StartNodeData extends BaseNodeData {
  title: string
  status: 'active'
}

/* 审批节点数据 */
export interface ApprovalNodeData extends BaseNodeData {
  approvers?: User[]
  approvalMode?: ApprovalMode
}

/* 抄送节点数据 */
export interface CopyNodeData extends BaseNodeData {
  copyUsers?: User[]
}

/* 条件节点数据 */
export interface ConditionNodeData extends BaseNodeData {
  conditions?: Condition[]
}

/** 节点类型与其数据一一对应，使用侧按 type 即可缩窄。 */
export interface WorkflowNodeDataMap {
  start: StartNodeData
  approval: ApprovalNodeData
  copy: CopyNodeData
  condition: ConditionNodeData
}

/* 联合节点数据类型 */
export type NodeData = WorkflowNodeDataMap[NodeType]

/* 扩展 Vue Flow 的 Node 类型 */
interface WorkflowNodeBase {
  id: string
  position: {
    x: number
    y: number
  }
  selected?: boolean
  dragging?: boolean
  connectable?: boolean
  selectable?: boolean
  deletable?: boolean
  dragHandle?: string
  width?: number
  height?: number
  parentNode?: string
  zIndex?: number
  extent?: 'parent' | [[number, number], [number, number]]
  expandParent?: boolean
}

/** 默认覆盖所有节点，也可使用 WorkflowNode<'approval'> 描述具体节点。 */
export type WorkflowNode<T extends NodeType = NodeType> = {
  [K in T]: WorkflowNodeBase & { type: K; data: WorkflowNodeDataMap[K] }
}[T]

/** 组件公开实例；Vue 会自动解包 stats 的顶层计算引用。 */
export interface WorkflowExpose {
  validateWorkflow: () => ValidationError[]
  getCurrentWorkflowData: () => WorkflowData
  saveWorkflow: () => void
  previewWorkflow: () => void
  deleteNode: (nodeId: string) => void
  stats: Pick<
    WorkflowStats,
    'totalNodes' | 'approvalNodes' | 'copyNodes' | 'conditionNodes'
  >
}

/* 扩展 Vue Flow 的 Edge 类型 */
export interface WorkflowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  type?: string
  animated?: boolean
  hidden?: boolean
  deletable?: boolean
  selectable?: boolean
  data?: unknown
  style?: Record<string, string | number>
  label?: string
  labelStyle?: Record<string, string | number>
  labelShowBg?: boolean
  labelBgStyle?: Record<string, string | number>
  labelBgPadding?: [number, number]
  labelBgBorderRadius?: number
  markerStart?: string
  markerEnd?: string
}

/* 工作流数据接口 */
export interface WorkflowData {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  config?: {
    title?: string
    description?: string
    version?: string
    createdAt?: string
    updatedAt?: string
  }
}

/* 组件Props接口 */
export interface WorkflowProps {
  users?: User[]
  roles?: Role[]
  departments?: Department[]
  modelValue?: WorkflowData
  readonly?: boolean
  /** 是否允许循环连接，默认 true。无环审批流程应设为 false；执行规则由业务后端校验。 */
  allowCycles?: boolean
  theme?: 'light' | 'dark'
  /** 显式条件字段目录；未提供继续使用旧字段。 */
  conditionFields?: readonly WorkflowConditionField[]
  /** 可用节点工具；未传保留原菜单。 */
  allowedNodeTypes?: readonly NodeType[]
  /** 人员候选与组织来源，按需打开配置面板时加载。 */
  people?: WorkflowPeopleOptions
}

/* 组件Emits接口 */
export interface WorkflowEmits {
  'update:modelValue': [value: WorkflowData]
  change: [value: WorkflowData]
  'node-click': [node: WorkflowNode]
  'edge-click': [edge: WorkflowEdge]
  /** 已通过验证的保存请求。业务保存与成功反馈由宿主负责。 */
  save: [data: WorkflowData]
  'validate-error': [errors: ValidationError[]]
}

/* 验证错误接口 */
export interface ValidationError {
  nodeId: string
  nodeName: string
  field: string
  message: string
  type: ValidationErrorType
  details?: string
  severity?: 'low' | 'medium' | 'high'
  fixSuggestion?: string
}

/* 菜单位置接口 */
export interface MenuPosition {
  x: number
  y: number
}

/* 节点配置表单数据接口 */
export interface NodeConfigFormData {
  approval?: {
    selectedUsers: string[]
    approvalMode: ApprovalMode
  }
  copy?: {
    selectedUsers: string[]
  }
  condition?: {
    conditions: Condition[]
  }
}

/* 验证规则接口 */
export interface ValidationRule {
  field: string
  type: 'required' | 'min' | 'max' | 'pattern' | 'custom'
  message: string
  validator?: (value: unknown, data: unknown) => boolean
}

/* 工作流配置接口 */
export interface WorkflowConfig {
  title?: string
  description?: string
  version?: string
  allowedNodeTypes?: NodeType[]
  maxNodes?: number
  enableValidation?: boolean
  validationRules?: Record<string, ValidationRule[]>
  theme?: {
    primaryColor?: string
    backgroundColor?: string
    nodeColors?: Record<NodeType, string>
  }
}

/* 工作流统计信息接口 */
export interface WorkflowStats {
  totalNodes: number
  approvalNodes: number
  copyNodes: number
  conditionNodes: number
  totalEdges: number
  validationErrors: number
  lastModified?: string
}

/* 节点模板接口 */
export interface NodeTemplate {
  id: string
  name: string
  type: NodeType
  description?: string
  defaultData: Partial<NodeData>
  icon?: string
  category?: string
}

/* 工具函数类型 */
export interface WorkflowUtils {
  validateWorkflow: (data: WorkflowData) => ValidationError[]
  exportWorkflow: (data: WorkflowData, format?: 'json' | 'yaml') => string
  importWorkflow: (content: string, format?: 'json' | 'yaml') => WorkflowData
  generateNodeId: (type: NodeType) => string
  generateEdgeId: (sourceId: string, targetId: string) => string
  cloneWorkflow: (data: WorkflowData) => WorkflowData
  mergeWorkflows: (workflows: WorkflowData[]) => WorkflowData
}

/* API 响应接口 */
export interface WorkflowApiResponse<T = unknown> {
  success: boolean
  data?: T
  message?: string
  errors?: ValidationError[]
  timestamp?: string
}

/* 工作流历史记录接口 */
export interface WorkflowHistory {
  id: string
  workflowId: string
  version: number
  data: WorkflowData
  changes: {
    type: 'create' | 'update' | 'delete'
    nodeId?: string
    edgeId?: string
    description: string
  }[]
  createdBy: string
  createdAt: string
}

/* 导出所有类型的联合类型，方便使用 */
export type AllWorkflowTypes =
  | User
  | Role
  | Department
  | Condition
  | WorkflowNode
  | WorkflowEdge
  | WorkflowData
  | ValidationError
  | MenuPosition
  | NodeConfigFormData
  | WorkflowConfig
  | WorkflowStats
  | NodeTemplate
  | WorkflowHistory
