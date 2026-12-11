<template>
  <ElDrawer
    :model-value="show"
    :size="300"
    title="属性设置"
    @update:model-value="emit('update:show', $event)"
  >
    <div
      v-if="editingElement"
      class="property-panel"
    >
      <div class="property-item">
        <div class="property-label">名称</div>
        <ElInput
          v-model="editingElement.label"
          placeholder="请输入名称"
          size="small"
        />
      </div>
      <div class="property-item">
        <div class="property-label">类型</div>
        <ElInput
          :model-value="typeName"
          readonly
          size="small"
        />
      </div>
      <div
        class="property-item"
        v-if="editingElement.shape === 'activity'"
      >
        <div class="property-label">描述</div>
        <ElInput
          v-model="editingElement.description"
          type="textarea"
          :rows="3"
          placeholder="请输入活动描述"
          size="small"
        />
      </div>
      <div
        class="property-item"
        v-if="editingElement.shape === 'activity'"
      >
        <div class="property-label">执行人</div>
        <ElInput
          v-model="editingElement.assignee"
          placeholder="请输入执行人"
          size="small"
        />
      </div>
      <div class="form-actions">
        <ElSpace>
          <ElButton
            @click="emit('save')"
            type="primary"
            size="small"
          >
            保存
          </ElButton>
          <ElButton
            @click="emit('update:show', false)"
            size="small"
          >
            取消
          </ElButton>
          <ElButton
            @click="emit('delete')"
            type="danger"
            size="small"
          >
            删除
          </ElButton>
        </ElSpace>
      </div>
    </div>
  </ElDrawer>
</template>

<script setup lang="ts">
  import { ElButton, ElDrawer, ElInput, ElSpace } from 'element-plus'

  import { computed } from 'vue'
  import { elementTypeNames } from '../data'

  interface BPMNElement {
    id: string
    shape: string
    label?: string
    description?: string
    assignee?: string
    [key: string]: any
  }

  defineProps<{
    show: boolean
  }>()

  const editingElement = defineModel<BPMNElement>('editingElement')

  const emit = defineEmits<{
    'update:show': [value: boolean]
    save: []
    delete: []
  }>()

  const typeName = computed(
    () =>
      elementTypeNames[
        editingElement.value?.shape as keyof typeof elementTypeNames
      ] ||
      editingElement.value?.shape ||
      ''
  )
</script>
