<template>
  <C_FormModal
    :editor="editor"
    :options="options"
    :config="config"
    :before-close="({ signal }) => !signal.aborted"
    :session-key="model?.id"
  >
    <template #after-form="{ model: draft, update, disabled }">
      <button
        type="button"
        :disabled="disabled"
        @click="update({ note: draft.name.trim() })"
      >
        Use name as note
      </button>
      <!-- @vue-expect-error The inferred business draft is read-only. -->
      <button @click="draft.note = ''">Mutate draft directly</button>
      <!-- @vue-expect-error Supplemental updates retain field value types. -->
      <button @click="update({ note: 123 })">Apply numeric note</button>
    </template>
  </C_FormModal>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import {
    C_FormModal,
    defineFormConfig,
    defineFormOptions,
    type FormModalEditor,
  } from '@robot-admin/naive-ui-components'

  interface RecordForm {
    id: string
    name: string
    note: string
  }

  const model = ref<RecordForm | null>(null)
  const editor: FormModalEditor<RecordForm> = {
    visible: ref(false),
    mode: ref('create'),
    model,
    title: ref('Create record'),
    loading: computed(() => false),
    setModel: value => {
      model.value = value
    },
    close: () => undefined,
    submit: async () => true,
  }
  const options = defineFormOptions<RecordForm>([
    { type: 'input', prop: 'name', label: 'Name' },
  ])
  const config = defineFormConfig<RecordForm>({
    layout: 'grid',
    density: 'compact',
  })
</script>
