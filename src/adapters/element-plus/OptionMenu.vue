<template>
  <ElDropdown
    ref="dropdown"
    :trigger="trigger"
    :virtual-triggering="atPoint"
    :virtual-ref="atPoint ? anchor : undefined"
    :persistent="false"
    @command="select"
    @visible-change="visibleChanged"
  >
    <slot />
    <template #dropdown>
      <ElDropdownMenu>
        <template
          v-for="item of items"
          :key="item.key"
        >
          <li
            v-if="item.type === 'divider'"
            class="el-dropdown-menu__item--divided"
            role="separator"
          />
          <ElDropdownItem
            v-else
            :command="item.key"
            :disabled="item.disabled"
          >
            <component
              v-if="item.icon"
              :is="item.icon"
            />
            {{ item.label }}
          </ElDropdownItem>
        </template>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<script setup lang="ts" generic="K extends string | number = string">
  import {
    computed,
    onMounted,
    useTemplateRef,
    watch,
    type VNodeChild,
  } from 'vue'
  import { ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'

  type MenuItem = {
    key: K
    type?: string
    label?: string
    disabled?: boolean
    icon?: () => VNodeChild
  }
  const props = withDefaults(
    defineProps<{
      options?: readonly MenuItem[]
      show?: boolean
      x?: number
      y?: number
      trigger?: 'hover' | 'click' | 'contextmenu'
    }>(),
    { options: () => [], trigger: 'hover' }
  )
  const emit = defineEmits<{ select: [key: K]; clickoutside: [] }>()
  const dropdown = useTemplateRef('dropdown')
  const atPoint = computed(() => props.x !== undefined && props.y !== undefined)
  const anchor = {
    getBoundingClientRect: () => new DOMRect(props.x ?? 0, props.y ?? 0, 0, 0),
  }
  const items = computed(() => props.options)
  function updateVisibility() {
    if (!atPoint.value) return
    if (props.show) dropdown.value?.handleOpen()
    else dropdown.value?.handleClose()
  }
  onMounted(updateVisibility)
  watch(() => [props.show, props.x, props.y], updateVisibility)
  function select(key: unknown) {
    const item = props.options.find(entry => entry.key === key)
    if (item && !item.disabled) emit('select', item.key)
  }
  function visibleChanged(visible: boolean) {
    if (atPoint.value && !visible && props.show) emit('clickoutside')
  }
</script>
