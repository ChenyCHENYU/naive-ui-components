<!--
  ERTableEditor — ER 表编辑器抽屉
  负责：表名/注释编辑 + 字段 CRUD + 主键处理
-->
<template>
  <ElDrawer
    :model-value="show"
    :size="600"
    direction="rtl"
    @update:model-value="$emit('update:show', $event)"
    :title="`编辑表: ${editingTable?.name || '新表'}`"
  >
    <div
      class="table-editor"
      v-if="editingTable"
    >
      <ElForm
        :model="editingTable"
        label-position="top"
      >
        <ElFormItem label="表名">
          <ElInput
            v-model="editingTable.name"
            placeholder="请输入表名"
          />
        </ElFormItem>
        <ElFormItem label="表注释">
          <ElInput
            v-model="editingTable.comment"
            placeholder="表注释"
          />
        </ElFormItem>

        <ElDivider>字段列表</ElDivider>

        <div class="fields-container">
          <ElCard
            shadow="never"
            v-for="(field, index) in editingTable.fields"
            :key="index"
            class="field-card"
          >
            <template #header>
              <div class="field-header">
                <span>#{{ index + 1 }} {{ field.name || '新字段' }}</span>
                <ElButton
                  @click="removeField(index)"
                  size="small"
                  type="danger"
                  text
                  :disabled="editingTable.fields.length <= 1"
                >
                  删除
                </ElButton>
              </div>
            </template>

            <div class="field-inputs">
              <div>
                <ElFormItem label="字段名">
                  <ElInput
                    v-model="field.name"
                    placeholder="字段名"
                    size="small"
                  />
                </ElFormItem>
              </div>
              <div>
                <ElFormItem label="类型">
                  <LocalSelect
                    v-model="field.type"
                    :options="fieldTypes"
                    size="small"
                    filterable
                    placeholder="选择类型"
                  />
                </ElFormItem>
              </div>
            </div>

            <ElSpace style="margin-top: 12px">
              <ElCheckbox
                v-model="field.isPrimaryKey"
                @update:model-value="handlePrimaryKey(field, $event === true)"
              >
                主键
              </ElCheckbox>
              <ElCheckbox v-model="field.isRequired">必填</ElCheckbox>
              <ElCheckbox v-model="field.isForeignKey">外键</ElCheckbox>
            </ElSpace>

            <ElFormItem
              label="注释"
              style="margin-top: 12px"
            >
              <ElInput
                v-model="field.comment"
                placeholder="字段注释"
                size="small"
              />
            </ElFormItem>
          </ElCard>

          <ElButton
            class="w-full"
            @click="addField"
            data-ui-block
            type="primary"
            plain
            style="margin-top: 16px"
          >
            <template #icon>
              <C_Icon
                name="mdi:plus"
                :size="16"
              />
            </template>
            添加字段
          </ElButton>
        </div>
      </ElForm>
    </div>

    <template #footer>
      <ElSpace style="justify-content: end">
        <ElButton @click="$emit('update:show', false)">取消</ElButton>
        <ElButton
          @click="$emit('save')"
          type="primary"
          >保存</ElButton
        >
      </ElSpace>
    </template>
  </ElDrawer>
</template>

<script setup lang="ts">
  import {
    ElButton,
    ElCard,
    ElCheckbox,
    ElDivider,
    ElDrawer,
    ElForm,
    ElFormItem,
    ElInput,
    ElSpace,
  } from 'element-plus'
  import LocalSelect from '../../../../C_Select/index.vue'
  import type { ERTable, ERField } from '../../../types'
  import { fieldTypes } from '../data'
  import C_Icon from '../../../../C_Icon/index.vue'

  defineProps<{
    show: boolean
  }>()

  const editingTable = defineModel<ERTable>('editingTable')

  const emit = defineEmits<{
    'update:show': [value: boolean]
    save: []
    'add-field': []
    'remove-field': [index: number]
    'handle-primary-key': [field: ERField, isPrimaryKey: boolean]
  }>()

  const handlePrimaryKey = (field: ERField, isPrimaryKey: boolean) =>
    emit('handle-primary-key', field, isPrimaryKey)

  const addField = () => emit('add-field')

  const removeField = (index: number) => emit('remove-field', index)
</script>

<style scoped>
  .field-inputs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
</style>
