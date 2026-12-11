<template>
  <ElDropdown
    ref="dropdown"
    trigger="click"
    :disabled
    :tabindex
    :persistent="false"
    @command="select"
  >
    <slot />
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem
          v-for="option in options"
          :key="option.key"
          :command="option.key"
          :disabled="option.disabled"
          :text-value="option.label"
        >
          <component
            v-if="option.icon"
            :is="MenuIcon"
            class="action-menu__icon"
            :name="option.icon"
          />
          {{ option.label }}
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { ElDropdown, ElDropdownMenu, ElDropdownItem } from 'element-plus'
  import { renderActionIcon } from './actionIcon'

  const props = defineProps<{
    options: readonly {
      key: string
      label: string
      icon?: string
      disabled?: boolean
    }[]
    disabled?: boolean
    tabindex?: number
  }>()
  const emit = defineEmits<{ select: [key: string] }>()
  const dropdown = ref<InstanceType<typeof ElDropdown>>()
  watch(
    () => props.disabled,
    disabled => {
      if (disabled) dropdown.value?.handleClose()
    }
  )

  const MenuIcon = ({ name }: { name: string }) => renderActionIcon(name, 14)
  function select(key: unknown) {
    if (typeof key === 'string') emit('select', key)
  }
</script>

<style scoped>
  .action-menu__icon {
    flex: none;
    margin-inline-end: 6px;
  }
</style>
