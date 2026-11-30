/** 组件输入的单一类型来源，可直接用于共享配置。 */
export interface EditorProps {
  editorId?: string
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  height?: number
  theme?: 'light' | 'dark'
}

/** editor-mounted 提供的编辑器能力，可作为业务回调参数。 */
export interface RichTextEditorInstance {
  getHtml(): string
  setHtml(html: string): void
  disable(): void
  enable(): void
  destroy(): void
  isDestroyed: boolean
}

export interface EditorEmits {
  'update:modelValue': [value: string]
  'editor-mounted': [editor: RichTextEditorInstance]
  'editor-change': [html: string]
  error: [error: Error]
}
