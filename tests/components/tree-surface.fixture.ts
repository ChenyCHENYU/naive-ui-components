import type { VueWrapper } from '@vue/test-utils'
import type { ComponentPublicInstance } from 'vue'
import TreeSurface from '../../src/components/C_Tree/TreeSurface.vue'
import type { TreeSurfaceProps } from '../../src/components/C_Tree/surfaceTypes'
import type { TreeNodeData } from '../../src/components/C_Tree/types'

type TreeWrapper = Pick<VueWrapper, 'getComponent'>

/** Recover slot-independent generic props erased by the test wrapper. */
export function getTreeSurface<T extends object = TreeNodeData>(
  wrapper: TreeWrapper
) {
  return wrapper.getComponent(TreeSurface) as VueWrapper<
    ComponentPublicInstance<TreeSurfaceProps<T>>
  >
}
