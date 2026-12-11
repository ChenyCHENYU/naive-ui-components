<template>
  <ElDrawer
    :model-value="show"
    :size="450"
    title="编辑类"
    @update:model-value="emit('update:show', $event)"
  >
    <div
      v-if="editingClass"
      class="class-editor"
    >
      <ElForm label-position="top">
        <ElFormItem label="类名">
          <ElInput
            v-model="editingClass.name"
            placeholder="请输入类名"
          />
        </ElFormItem>

        <ElDivider style="margin: 20px 0">属性</ElDivider>
        <div class="section">
          <div
            v-for="(attr, index) in editingClass.attributes"
            :key="index"
            class="item"
          >
            <ElCard
              shadow="never"
              style="margin-bottom: 12px"
            >
              <template #header>
                <div class="section-header">
                  <span style="font-size: 13px"
                    >#{{ index + 1 }} {{ attr.name || '新属性' }}</span
                  >
                  <ElButton
                    @click="editingClass!.attributes.splice(index, 1)"
                    size="small"
                    type="danger"
                    text
                    style="margin-left: auto"
                  >
                    删除
                  </ElButton>
                </div>
              </template>
              <ElSpace
                direction="vertical"
                size="small"
              >
                <ElSpace>
                  <ElFormItem
                    label="属性名"
                    style="margin: 0; flex: 1"
                  >
                    <ElInput
                      v-model="attr.name"
                      placeholder="属性名"
                      size="small"
                    />
                  </ElFormItem>
                  <ElFormItem
                    label="类型"
                    style="margin: 0; flex: 1"
                  >
                    <ElInput
                      v-model="attr.type"
                      placeholder="类型"
                      size="small"
                    />
                  </ElFormItem>
                </ElSpace>
                <ElFormItem
                  label="可见性"
                  style="margin: 0"
                >
                  <ElRadioGroup
                    v-model="attr.visibility"
                    size="small"
                  >
                    <ElRadio value="public">+ public</ElRadio>
                    <ElRadio value="private">- private</ElRadio>
                    <ElRadio value="protected"># protected</ElRadio>
                  </ElRadioGroup>
                </ElFormItem>
              </ElSpace>
            </ElCard>
          </div>
          <ElButton
            class="w-full"
            @click="
              editingClass!.attributes.push({
                name: 'newAttribute',
                type: 'string',
                visibility: 'private',
              })
            "
            data-ui-block
            type="primary"
            plain
            size="small"
          >
            <template #icon>
              <C_Icon
                name="mdi:plus"
                :size="16"
              />
            </template>
            添加属性
          </ElButton>
        </div>

        <ElDivider style="margin: 20px 0">方法</ElDivider>
        <div class="section">
          <div
            v-for="(method, index) in editingClass.methods"
            :key="index"
            class="item"
          >
            <ElCard
              shadow="never"
              style="margin-bottom: 12px"
            >
              <template #header>
                <div class="section-header">
                  <span style="font-size: 13px"
                    >#{{ index + 1 }} {{ method.name || '新方法' }}</span
                  >
                  <ElButton
                    @click="editingClass!.methods.splice(index, 1)"
                    size="small"
                    type="danger"
                    text
                    style="margin-left: auto"
                  >
                    删除
                  </ElButton>
                </div>
              </template>
              <ElSpace
                direction="vertical"
                size="small"
              >
                <ElSpace>
                  <ElFormItem
                    label="方法名"
                    style="margin: 0; flex: 1"
                  >
                    <ElInput
                      v-model="method.name"
                      placeholder="方法名"
                      size="small"
                    />
                  </ElFormItem>
                  <ElFormItem
                    label="返回类型"
                    style="margin: 0; flex: 1"
                  >
                    <ElInput
                      v-model="method.returnType"
                      placeholder="返回类型"
                      size="small"
                    />
                  </ElFormItem>
                </ElSpace>
                <ElFormItem
                  label="可见性"
                  style="margin: 0"
                >
                  <ElRadioGroup
                    v-model="method.visibility"
                    size="small"
                  >
                    <ElRadio value="public">+ public</ElRadio>
                    <ElRadio value="private">- private</ElRadio>
                    <ElRadio value="protected"># protected</ElRadio>
                  </ElRadioGroup>
                </ElFormItem>
              </ElSpace>
            </ElCard>
          </div>
          <ElButton
            class="w-full"
            @click="
              editingClass!.methods.push({
                name: 'newMethod',
                returnType: 'void',
                visibility: 'public',
              })
            "
            data-ui-block
            type="primary"
            plain
            size="small"
          >
            <template #icon>
              <C_Icon
                name="mdi:plus"
                :size="16"
              />
            </template>
            添加方法
          </ElButton>
        </div>

        <ElDivider style="margin: 20px 0"></ElDivider>
        <ElSpace style="justify-content: space-between">
          <ElButton
            @click="emit('delete')"
            type="danger"
            plain
          >
            <template #icon>
              <C_Icon
                name="mdi:delete"
                :size="16"
              />
            </template>
            删除类
          </ElButton>
          <ElSpace>
            <ElButton @click="emit('update:show', false)">取消</ElButton>
            <ElButton
              @click="emit('save')"
              type="primary"
            >
              保存
            </ElButton>
          </ElSpace>
        </ElSpace>
      </ElForm>
    </div>
  </ElDrawer>
</template>

<script setup lang="ts">
  import {
    ElButton,
    ElCard,
    ElDivider,
    ElDrawer,
    ElForm,
    ElFormItem,
    ElInput,
    ElRadio,
    ElRadioGroup,
    ElSpace,
  } from 'element-plus'

  import type { UMLClass } from '../../../types'
  import C_Icon from '../../../../C_Icon/index.vue'

  defineProps<{
    show: boolean
  }>()

  const editingClass = defineModel<UMLClass>('editingClass')

  const emit = defineEmits<{
    'update:show': [value: boolean]
    save: []
    delete: []
  }>()
</script>

<style lang="scss" scoped>
  .class-editor {
    padding: 20px;
    height: calc(100vh - 60px);
    overflow-y: auto;
  }

  .section {
    max-height: 300px;
    overflow-y: auto;
    padding-right: 4px;

    &::-webkit-scrollbar {
      width: 6px;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--c-border, var(--c-theme-border, #d4d4d4));
      border-radius: 3px;
    }
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .item {
    margin-bottom: 8px;
  }

  .section .el-card {
    border: 1px solid var(--c-border, var(--c-theme-border, #e8e8e8));
  }

  .section .el-card__header {
    padding: 8px 12px;
    background: var(--c-bg-muted, var(--c-theme-bg-muted, #fafafa));
    border-bottom: 1px solid var(--c-border, var(--c-theme-border, #e8e8e8));
  }

  .section .el-card__body {
    padding: 12px;
  }

  .section .el-form-item {
    margin-bottom: 0;
  }

  .section .el-form-item__label {
    font-size: 12px;
    margin-bottom: 4px;
    color: var(--c-text-2, var(--c-theme-text-2, #666));
  }
</style>
