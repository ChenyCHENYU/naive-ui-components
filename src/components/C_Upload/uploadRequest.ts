import type { UploadRequestOptions } from './types'

/** 普通队列与分片共用传输格式，调用方负责取消后的状态与通知。 */
export function sendUploadRequest(
  options: UploadRequestOptions,
  onAbort?: () => void
) {
  const xhr = new XMLHttpRequest()
  xhr.open('POST', options.action)
  for (const [key, value] of Object.entries(options.headers ?? {}))
    xhr.setRequestHeader(key, value)

  xhr.upload.addEventListener('progress', event => {
    if (event.lengthComputable)
      options.onProgress?.(Math.round((event.loaded / event.total) * 100))
  })
  xhr.addEventListener('load', () => {
    if (xhr.status < 200 || xhr.status >= 300) {
      options.onError?.(new Error(`上传失败: HTTP ${xhr.status}`))
      return
    }
    let response: unknown = xhr.responseText
    try {
      response = JSON.parse(xhr.responseText)
    } catch {
      // 不要求服务端为普通文本响应增加 JSON 包装。
    }
    options.onSuccess?.(response)
  })
  xhr.addEventListener('error', () => options.onError?.(new Error('网络错误')))
  if (onAbort) xhr.addEventListener('abort', onAbort)

  const body = new FormData()
  body.append('file', options.file, options.filename)
  for (const [key, value] of Object.entries(options.data ?? {}))
    body.append(key, String(value))
  xhr.send(body)
  return { abort: () => xhr.abort() }
}
