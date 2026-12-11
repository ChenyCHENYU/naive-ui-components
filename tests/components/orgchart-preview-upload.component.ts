/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-10-19
 * @Description: 递归节点插槽、内嵌预览和上传队列状态的真实组件回归
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
 */
import { test, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import { C_OrgChart as OrgChart } from '../../src/components/C_OrgChart'
import FilePreview from '../../src/components/C_FilePreview/index.vue'
import Upload from '../../src/components/C_Upload/index.vue'
import type {
  UploadFileItem,
  UploadRequestOptions,
} from '../../src/components/C_Upload/types'

test('custom node slots reach every recursive level and survive collapse', async () => {
  const wrapper = mount(OrgChart, {
    props: {
      data: {
        id: 'root',
        label: 'Root',
        children: [
          {
            id: 'team',
            label: 'Team',
            children: [{ id: 'member', label: 'Member' }],
          },
        ],
      },
    },
    slots: {
      node: ({ node }) => h('span', { 'data-person': node.id }, node.label),
    },
  })
  expect(wrapper.findAll('[data-person]')).toHaveLength(3)
  await wrapper.get('button[aria-label="折叠 Team"]').trigger('click')
  expect(wrapper.findAll('[data-person]')).toHaveLength(2)
  await wrapper.get('button[aria-label="展开 Team"]').trigger('click')
  expect(wrapper.findAll('[data-person]')).toHaveLength(3)
})
test('inline PDF renders inside its host and releases its owned URL', async () => {
  const create = vi
    .spyOn(URL, 'createObjectURL')
    .mockReturnValue('blob:preview-test')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const wrapper = mount(FilePreview, {
    props: {
      inline: true,
      file: new File(['%PDF-1.4\n'], 'guide.pdf', { type: 'application/pdf' }),
    },
  })
  await flushPromises()
  expect(wrapper.find('.c-file-preview-inline iframe').exists()).toBe(true)
  expect(document.querySelector('.c-file-preview-dialog')).toBeNull()
  expect(wrapper.find('.c-file-preview-inline').text()).toContain(
    '翻页、缩放与打印由浏览器提供'
  )
  expect(create).toHaveBeenCalledTimes(1)
  wrapper.unmount()
  expect(revoke).toHaveBeenCalledWith('blob:preview-test')
})
test('upload change publishes independent snapshots for progress and pause', async () => {
  let request: UploadRequestOptions | undefined
  const abort = vi.fn()
  const wrapper = mount(Upload, {
    props: {
      customRequest: options => {
        request = options
        return { abort }
      },
      showFileList: false,
    },
  })
  const input = wrapper.get('input[type=file]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['hello'], 'hello.txt', { type: 'text/plain' })],
    configurable: true,
  })
  await input.trigger('change')
  await flushPromises()
  const initial = wrapper.emitted('change')![0][0] as Array<{
    status: string
    percent: number
  }>
  request!.onProgress!(50)
  await flushPromises()
  const progress = wrapper.emitted('change')!.at(-1)![0] as Array<{
    status: string
    percent: number
  }>
  expect(progress[0].status).toBe('uploading')
  expect(progress[0].percent).toBe(50)
  expect(initial[0].percent).toBe(0)
  wrapper.vm.pauseAll()
  await flushPromises()
  expect(
    (wrapper.emitted('change')!.at(-1)![0] as Array<{ status: string }>)[0]
      .status
  ).toBe('paused')
  expect(abort).toHaveBeenCalledTimes(1)
})

test('replacing a record cancels the current queue and ignores late upload callbacks', async () => {
  let request: UploadRequestOptions | undefined
  const abort = vi.fn()
  const wrapper = mount(Upload, {
    props: {
      customRequest: options => {
        request = options
        return { abort }
      },
    },
  })
  const input = wrapper.get('input[type=file]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['a'], 'old.txt', { type: 'text/plain' })],
  })
  await input.trigger('change')
  await flushPromises()
  const oldItem = wrapper.vm.getFileList()[0]!
  const stored: UploadFileItem = {
    uid: oldItem.uid,
    name: 'stored.txt',
    type: 'text/plain',
    size: 6,
    percent: 100,
    status: 'success',
  }
  const changesBefore = wrapper.emitted('change')?.length ?? 0
  wrapper.vm.replaceFileList([stored])
  request?.onSuccess?.({ url: '/old.txt' })
  await flushPromises()
  expect(abort).toHaveBeenCalledExactlyOnceWith()
  expect(wrapper.vm.getFileList()).toEqual([stored])
  expect(wrapper.emitted('change')?.slice(changesBefore)).toEqual([[[stored]]])
  expect(wrapper.emitted('success')).toBeUndefined()
  expect(wrapper.emitted('finish')).toBeUndefined()
  wrapper.unmount()
})

test.each(['text', 'image'] as const)(
  'disabled %s upload preserves attachments and only emits one change on a permitted removal',
  async listType => {
    const attachment: UploadFileItem = {
      uid: 'stored',
      name: 'example.png',
      type: 'image/png',
      size: 5,
      percent: 0,
      status: 'error',
    }
    const customRequest = vi.fn(() => ({ abort: vi.fn() }))
    const wrapper = mount(Upload, {
      props: {
        disabled: true,
        listType,
        defaultFileList: [attachment],
        customRequest,
      },
    })
    const retry = wrapper.get('button[aria-label="重试上传"]')
    const remove = wrapper.get('button[aria-label="移除文件"]')
    expect(retry.attributes('disabled')).toBeDefined()
    expect(remove.attributes('disabled')).toBeDefined()
    await retry.trigger('click')
    await remove.trigger('click')
    wrapper.vm.retryFile(attachment.uid)
    wrapper.vm.removeFile(attachment.uid)
    await flushPromises()
    expect(customRequest).not.toHaveBeenCalled()
    expect(wrapper.vm.getFileList()).toEqual([attachment])
    expect(wrapper.emitted('change')).toBeUndefined()

    await wrapper.setProps({ disabled: false })
    await remove.trigger('click')
    expect(wrapper.emitted('remove')).toEqual([[attachment]])
    expect(wrapper.emitted('change')).toEqual([[[]]])
    wrapper.unmount()
  }
)
