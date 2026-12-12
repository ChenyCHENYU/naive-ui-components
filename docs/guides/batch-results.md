# 批量操作结果

`C_BatchResult` 呈现成功、失败、冲突、跳过及失败原因，支持筛选、分页与显式重试。组件不提交请求，也不自行重试。

```vue
<script setup lang="ts">
  import { C_BatchResult } from '@robot-admin/element-plus-components/C_BatchResult'
  import type { BatchOperationResult } from '@robot-admin/element-plus-components/data'
  import '@robot-admin/element-plus-components/C_BatchResult/style.css'

  const results: BatchOperationResult<string>[] = [
    { key: 'ORDER-1', status: 'success' },
    {
      key: 'ORDER-2',
      status: 'conflict',
      message: '版本已改变，请核对后重试',
      retryable: true,
    },
    {
      key: 'ORDER-3',
      status: 'failure',
      message: '当前状态不允许操作',
      retryable: false,
    },
  ]
  function retry(keys: string[]) {
    // 使用应用已有的命令适配器；后端仍须再次校验权限、状态、版本和幂等令牌。
    orderActions.retry(keys)
  }
</script>

<template>
  <C_BatchResult
    :results="results"
    title="下达结果"
    @retry="retry"
  />
</template>
```

`retry` 从 `results` 推断键类型。字符串键得到 `string[]`，数字键得到 `number[]`。同一 `key` 以最后一条结果为准，事件只包含最终状态为 `failure` 或 `conflict` 且标记为 `retryable: true` 的去重键。

默认每页 20 条，可通过 `pageSize` 调整。表格只接收当前页，当前页超过 20 行时启用虚拟滚动。切换状态筛选时回到第一页，结果数量缩小会修正页码。

只读结果可设置 `:show-retry="false"` 隐藏重试按钮和重试列。[导入向导](./import-wizard.md)的默认视图和[后台任务面板](./task-panel.md)使用这一配置。

原因按文本显示。不要把HTML、Vue节点或后端原始异常堆栈塞进 `message`；业务应提供可以行动的原因，并决定是否保留失败行的编辑草稿、是否刷新成功行以及如何处理冲突。

`locale` 支持应用默认和组件局部中英文配置，统计、筛选、列头与重试文案会随配置更新；显式 `title` 优先。
