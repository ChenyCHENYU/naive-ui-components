/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-08-09
 * @LastEditors: ChenYu ycyplus@gmail.com
 * @LastEditTime: 2026-08-09
 * @FilePath: \naive-ui-components\src\resolver.ts
 * @Description: 组件库按需导入解析器
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
 */

/**
 * @robot-admin/element-plus-components Resolver
 * 用于 unplugin-vue-components 的自动导入解析器
 *
 * @example
 * ```ts
 * // vite.config.ts
 * import Components from 'unplugin-vue-components/vite'
 * import { RobotElementPlusResolver } from '@robot-admin/element-plus-components/resolver'
 *
 * export default defineConfig({
 *   plugins: [
 *     Components({
 *       resolvers: [RobotElementPlusResolver()]
 *     })
 *   ]
 * })
 * ```
 */

const PKG_NAME = '@robot-admin/element-plus-components'

/** 组件库包含的所有组件名称 */
export const componentNames = [
  'C_ActionBar',
  'C_AntV',
  'C_ApprovalViewer',
  'C_Attachments',
  'C_AudioPlayer',
  'C_AutoComplete',
  'C_AvatarGroup',
  'C_Barcode',
  'C_BatchResult',
  'C_Breadcrumb',
  'C_Captcha',
  'C_Cascade',
  'C_ChangeReview',
  'C_Chat',
  'C_City',
  'C_Code',
  'C_CollapsePanel',
  'C_ContextMenu',
  'C_Cron',
  'C_DataPicker',
  'C_Date',
  'C_Density',
  'C_Descriptions',
  'C_Draggable',
  'C_Editor',
  'C_ErrorSummary',
  'C_FilePreview',
  'C_FilterBuilder',
  'C_Form',
  'C_FormModal',
  'C_FormSearch',
  'C_FormulaEditor',
  'C_FullCalendar',
  'C_GlobalSearch',
  'C_Guide',
  'C_Icon',
  'C_ImageAnnotator',
  'C_ImageCropper',
  'C_ImportWizard',
  'C_Language',
  'C_Login',
  'C_Loading',
  'C_Map',
  'C_Markdown',
  'C_Menu',
  'C_NotificationCenter',
  'C_NotificationInbox',
  'C_OrgChart',
  'C_PageLoading',
  'C_Progress',
  'C_QRCode',
  'C_RecurrenceEditor',
  'C_RecordList',
  'C_RelationshipExplorer',
  'C_ResourceSchedule',
  'C_ScanInput',
  'C_SectionNav',
  'C_Select',
  'C_Signature',
  'C_Skeleton',
  'C_SplitPane',
  'C_Steps',
  'C_Table',
  'C_Tabs',
  'C_TagsView',
  'C_TaskBoard',
  'C_TaskPanel',
  'C_Theme',
  'C_Time',
  'C_Timeline',
  'C_Transfer',
  'C_Tree',
  'C_Upload',
  'C_VideoPlayer',
  'C_VtableGantt',
  'C_WaterFall',
  'C_WorkFlow',
  'C_UserPicker',
] as const

/** 组件名称类型 */
export type ComponentName = (typeof componentNames)[number]

/** Component style loading strategy. `true` is kept as an alias of `full`. */
export type ComponentStyleMode = boolean | 'base' | 'full'

/** 组件名称集合（快速查找） */
const componentSet = new Set<string>(componentNames)

// Element Plus 的公开入口管理各原生控件自身的 CSS 依赖。
const elementStyles: Readonly<Record<string, readonly string[] | undefined>> = {
  C_DataPicker: [
    'empty',
    'radio',
    'virtual-list',
    'button',
    'card',
    'dialog',
    'input',
    'pagination',
    'popover',
    'tag',
    'checkbox',
    'popconfirm',
    'select',
    'select-v2',
    'tooltip',
  ],
  C_UserPicker: [
    'empty',
    'radio',
    'virtual-list',
    'avatar',
    'button',
    'pagination',
    'text',
    'card',
    'dialog',
    'input',
    'popover',
    'tag',
    'checkbox',
    'popconfirm',
    'select',
    'select-v2',
    'tooltip',
  ],
  C_Form: [
    'form',
    'form-item',
    'button',
    'button-group',
    'space',
    'input',
    'input-number',
    'switch',
    'checkbox',
    'checkbox-group',
    'radio',
    'radio-group',
    'tooltip',
    'slider',
    'rate',
    'date-picker',
    'time-picker',
    'cascader',
    'tree-select',
    'color-picker',
    'upload',
    'card',
    'badge',
    'tag',
    'alert',
    'empty',
    'progress',
    'steps',
    'step',
    'tabs',
    'tab-pane',
    'select',
    'select-v2',
    'autocomplete',
  ],
  C_FormModal: [
    'dialog',
    'form',
    'form-item',
    'button',
    'button-group',
    'space',
    'input',
    'input-number',
    'switch',
    'checkbox',
    'checkbox-group',
    'radio',
    'radio-group',
    'tooltip',
    'slider',
    'rate',
    'date-picker',
    'time-picker',
    'cascader',
    'tree-select',
    'color-picker',
    'upload',
    'card',
    'badge',
    'tag',
    'alert',
    'empty',
    'progress',
    'steps',
    'step',
    'tabs',
    'tab-pane',
    'select',
    'select-v2',
    'autocomplete',
  ],
  C_Table: [
    'form',
    'form-item',
    'alert',
    'message',
    'button',
    'button-group',
    'checkbox',
    'date-picker',
    'dialog',
    'drawer',
    'empty',
    'input',
    'input-number',
    'pagination',
    'popover',
    'radio',
    'space',
    'switch',
    'tag',
    'tooltip',
    'dropdown',
    'select',
    'select-v2',
    'autocomplete',
  ],
  C_AntV: [
    'alert',
    'button',
    'card',
    'checkbox',
    'divider',
    'drawer',
    'dropdown',
    'form',
    'input',
    'radio',
    'radio-group',
    'space',
  ],
  C_Attachments: [
    'button',
    'dialog',
    'divider',
    'empty',
    'pagination',
    'result',
    'select',
    'tabs',
    'tag',
  ],
  C_AudioPlayer: ['slider'],
  C_BatchResult: [
    'empty',
    'popover',
    'button',
    'pagination',
    'select',
    'select-v2',
    'tag',
  ],
  C_Chat: ['button', 'input'],
  C_Code: ['button', 'dialog', 'tooltip'],
  C_Cron: ['button', 'input', 'input-number', 'tag'],
  C_FilterBuilder: [
    'button',
    'date-picker',
    'input',
    'input-number',
    'select',
    'select-v2',
  ],
  C_FormulaEditor: [
    'button',
    'empty',
    'input',
    'input-number',
    'scrollbar',
    'switch',
    'tag',
  ],
  C_FullCalendar: ['button', 'checkbox', 'date-picker', 'dialog', 'input'],
  C_Guide: ['button', 'tooltip'],
  C_ImageAnnotator: ['button', 'input', 'input-number'],
  C_ImageCropper: [
    'button',
    'button-group',
    'dialog',
    'divider',
    'space',
    'tooltip',
  ],
  C_ImportWizard: [
    'alert',
    'button',
    'pagination',
    'select',
    'select-v2',
    'tag',
  ],
  C_Login: [
    'button',
    'checkbox',
    'divider',
    'form',
    'input',
    'text',
    'tooltip',
  ],
  C_Menu: ['menu'],
  C_NotificationCenter: [
    'avatar',
    'button',
    'popover',
    'scrollbar',
    'skeleton',
    'tag',
    'tooltip',
  ],
  C_NotificationInbox: [
    'avatar',
    'button',
    'popover',
    'scrollbar',
    'skeleton',
    'tag',
    'tooltip',
  ],
  C_RelationshipExplorer: ['button', 'select', 'select-v2'],
  C_Signature: ['button', 'button-group', 'color-picker', 'input-number'],
  C_TagsView: ['dropdown', 'tag'],
  C_TaskBoard: ['button', 'dropdown'],
  C_TaskPanel: ['button', 'empty', 'tag'],
  C_Tree: ['virtual-list', 'button', 'checkbox', 'input', 'popconfirm', 'tag'],
  C_Upload: ['button', 'progress', 'tag'],
  C_VideoPlayer: [
    'badge',
    'button',
    'checkbox',
    'checkbox-group',
    'popover',
    'radio',
    'radio-group',
  ],
  C_VtableGantt: ['button', 'result'],
  C_WorkFlow: [
    'avatar',
    'button',
    'card',
    'checkbox',
    'date-picker',
    'drawer',
    'dialog',
    'input',
    'input-number',
    'radio',
    'radio-group',
    'select',
    'select-v2',
    'space',
    'switch',
    'tag',
  ],
  C_ActionBar: ['dropdown', 'tooltip', 'divider'],
  C_ApprovalViewer: ['button', 'dialog', 'empty', 'tag', 'timeline'],
  C_AutoComplete: ['autocomplete'],
  C_AvatarGroup: ['tooltip'],
  C_Breadcrumb: ['popover'],
  C_Cascade: ['select'],
  C_ChangeReview: ['button', 'checkbox', 'empty', 'tag'],
  C_City: ['popover', 'radio-group', 'radio-button', 'select-v2'],
  C_Date: ['date-picker'],
  C_Descriptions: ['button'],
  C_ErrorSummary: ['alert', 'button'],
  C_FilePreview: [
    'button',
    'dialog',
    'divider',
    'empty',
    'loading',
    'pagination',
    'result',
    'tabs',
    'tag',
    'text',
  ],
  C_FormSearch: [
    'autocomplete',
    'button',
    'card',
    'cascader',
    'checkbox',
    'date-picker',
    'form',
    'input-number',
    'message',
    'popover',
    'select',
    'select-v2',
    'time-picker',
    'tooltip',
    'tree-select',
  ],
  C_Language: ['dropdown'],
  C_Progress: ['progress'],
  C_RecordList: ['tag'],
  C_ResourceSchedule: ['button'],
  C_ScanInput: ['button', 'input'],
  C_Select: ['select', 'select-v2'],
  C_Tabs: ['tabs', 'badge'],
  C_Theme: ['button', 'tooltip'],
  C_Time: ['time-picker'],
  C_Transfer: ['checkbox', 'input'],
  C_WaterFall: ['button'],
}

export interface RobotElementPlusResolverOptions {
  /**
   * 按需导入：从子路径解析单个组件，减少打包体积
   * - true (默认): `import { C_Form } from '@robot-admin/element-plus-components/C_Form'`
   * - false: `import { C_Form } from '@robot-admin/element-plus-components'`
   */
  importOnDemand?: boolean
  /**
   * 按需导入组件样式（仅在 importOnDemand 为 true 时生效）
   * - false (默认): 由项目管理 Element Plus 和业务组件的样式
   * - true / 'full': 导入组件所需的 Element Plus 样式及业务样式
   * - 'base': C_Form/C_Table 使用轻量基础样式，其他组件回退到完整样式
   */
  importStyle?: ComponentStyleMode
}

/**
 * @robot-admin/element-plus-components 组件自动导入解析器
 *
 * 匹配组件库中所有 C_ 前缀的组件，自动解析导入路径。
 * 类似于 NaiveUiResolver、ElementPlusResolver 等成熟解析器的设计。
 */
export function RobotElementPlusResolver(
  options: RobotElementPlusResolverOptions = {}
) {
  const { importOnDemand = true, importStyle = false } = options

  return {
    type: 'component' as const,
    resolve: (name: string) => {
      if (componentSet.has(name)) {
        const from = importOnDemand ? `${PKG_NAME}/${name}` : PKG_NAME
        const styleMode = importStyle === true ? 'full' : importStyle
        const supportsBaseStyle = name === 'C_Form' || name === 'C_Table'
        const styleEntry =
          styleMode === 'base' && supportsBaseStyle ? 'base.css' : 'style.css'
        const ownStyle = `${PKG_NAME}/${name}/${styleEntry}`
        const nativeStyles = elementStyles[name]
        const sideEffects =
          importOnDemand && styleMode
            ? nativeStyles
              ? [
                  ...nativeStyles.map(
                    widget => `element-plus/es/components/${widget}/style/css`
                  ),
                  ownStyle,
                ]
              : ownStyle
            : undefined
        return {
          name,
          from,
          sideEffects,
        }
      }
    },
  }
}
