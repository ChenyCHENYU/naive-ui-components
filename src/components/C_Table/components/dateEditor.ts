import { createVNode, defineComponent, type PropType } from 'vue'
import { ElDatePicker } from 'element-plus'
import { bindElementTemporalField } from '../../../adapters/element-plus/temporalField'
import {
  resolveSingleTemporalInput,
  type TemporalValueMode,
} from '../../../core/temporalField'

/** 日期格式解析随编辑器一起加载，浏览普通表格时无需下载。 */
export default defineComponent({
  name: 'TableDateEditor',
  inheritAttrs: false,
  props: {
    modelValue: null,
    valueMode: {
      type: String as PropType<TemporalValueMode>,
      default: 'timestamp',
    },
  },
  emits: ['update:modelValue'],
  setup(props, { attrs, emit }) {
    return () =>
      createVNode(ElDatePicker, {
        ...attrs,
        type: 'date',
        ...bindElementTemporalField(
          resolveSingleTemporalInput(props.modelValue, props.valueMode),
          attrs,
          'yyyy-MM-dd',
          value => emit('update:modelValue', value)
        ),
      })
  },
})
