/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-10-08
 * @FilePath: \naive-ui-components\vitest.config.ts
 * @Description: 真实组件挂载测试，不加载整包构建插件
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
 */
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  plugins: [vue()],
  resolve: { dedupe: ['vue'] },
  test: {
    environment: 'happy-dom',
    // 限制并发挂载，避免密集交互回归被其他测试进程抢占而触发默认超时。
    maxWorkers: 2,
    // Router 与 SFC 共用 Vue。Element 表单使用与浏览器构建相同的验证器 ESM 入口。
    server: {
      deps: { inline: ['vue-router', 'element-plus', 'async-validator'] },
    },
    include: ['tests/components/**/*.component.ts'],
    setupFiles: ['tests/components/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
})
