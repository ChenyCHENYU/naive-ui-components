import { computed, type ComputedRef } from 'vue'
import type { OptionSource, OptionValue } from '../core/optionSource'

type Source = OptionSource<object, OptionValue, object>
type SourceFactory<T extends object> = (model: Readonly<T>) => Source

/** 联动来源只订阅工厂实际读取的模型字段，普通重渲染复用同一组回调。 */
export function createFieldSourceResolver<T extends object>(getModel: () => T) {
  const factories = new WeakMap<
    SourceFactory<T>,
    Map<string, ComputedRef<Source>>
  >()

  return (field: string, source?: Source | SourceFactory<T>) => {
    if (typeof source !== 'function') return source
    let fields = factories.get(source)
    if (!fields) {
      fields = new Map()
      factories.set(source, fields)
    }
    let resolved = fields.get(field)
    if (!resolved) {
      resolved = computed(() => source(getModel()))
      fields.set(field, resolved)
    }
    return resolved.value
  }
}
