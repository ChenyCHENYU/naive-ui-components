import { defineConfig } from 'tsdown'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import Vue from 'unplugin-vue/rolldown'
import Components from 'unplugin-vue-components/rolldown'
import { NaiveUiResolver } from 'unplugin-vue-components/resolvers'
import * as sass from 'sass'
import { componentUtilitiesPlugin } from './scripts/build/unocss-sfc.ts'
import { createComponentStyleCollector } from './scripts/build/component-style-manifest.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// ====== 动态生成多入口：主入口 + resolver + 每个组件独立入口 ======
function buildEntryMap(): Record<string, string> {
  const componentsDir = path.resolve(__dirname, 'src/components')
  const entries: Record<string, string> = {
    index: 'src/index.ts',
    config: 'src/public-config.ts',
    data: 'src/data.ts',
    workflows: 'src/workflows.ts',
    resolver: 'src/resolver.ts',
    // Vue reads the browser worker as a sibling URL. Share the reviewed SheetJS chunk.
    'excel-preview.worker':
      'src/components/C_FilePreview/excel-preview.worker.ts',
  }
  for (const dir of fs.readdirSync(componentsDir)) {
    if (!dir.startsWith('C_')) continue
    const fullDir = path.join(componentsDir, dir)
    if (!fs.statSync(fullDir).isDirectory()) continue
    const tsEntry = path.join(fullDir, 'index.ts')
    if (fs.existsSync(tsEntry)) {
      entries[dir] = `src/components/${dir}/index.ts`
    }
  }
  return entries
}

/**
 * 前置 SCSS 编译插件（在 Vue 之前运行）：
 * 将 SFC <style lang="scss"> 虚拟模块通过 dart-sass 编译为 CSS，
 * 供 Vue 插件做 scoped 属性注入。
 */
function scssPrePlugin() {
  return {
    name: 'scss-pre',
    transform(code: string, id: string) {
      const isScssVirtual = id.includes('lang.scss')
      const isScssFile = id.endsWith('.scss') && !id.includes('node_modules')
      if (!isScssVirtual && !isScssFile) return null

      const filePath = id.split('?')[0]
      const result = sass.compileString(code, {
        loadPaths: [path.resolve(__dirname, 'src'), path.dirname(filePath)],
        silenceDeprecations: ['legacy-js-api'],
      })
      const css = result.css.replace(/@charset "UTF-8";\n?/g, '')
      return { code: css }
    },
  }
}

/**
 * 后置 CSS 模块类型标记插件（在 Vue 之后运行）：
 * 确保所有 SFC 样式虚拟模块的 moduleType 为 "css"，
 * 使 Rolldown 正确提取到独立 CSS 文件。
 */
function cssPostPlugin() {
  const componentStyles = createComponentStyleCollector()
  return {
    name: 'css-post',
    transform(code: string, id: string) {
      const isStyleModule =
        id.includes('vue&type=style') ||
        id.includes('lang.scss') ||
        id.includes('lang.css')
      if (!isStyleModule) return null

      // 按编译模块的源目录归属最终 scoped CSS，不能依赖可变的 chunk 名称。
      componentStyles.add(id, code)
      return { code, moduleType: 'css' }
    },
    writeBundle() {
      fs.writeFileSync(
        path.resolve(__dirname, 'dist/component-styles.json'),
        JSON.stringify(componentStyles.manifest())
      )
    },
  }
}

const entries = buildEntryMap()

export default defineConfig({
  entry: entries,
  format: ['esm', 'cjs'],
  platform: 'neutral',
  outputOptions: (options, format) => ({
    ...options,
    // Never let CJS wrappers require ESM chunks in a type=module package.
    chunkFileNames: chunk => {
      // DTS facades and shared declaration chunks are emitted in the same pass.
      // Reserve every public entry name before Rolldown assigns numeric suffixes.
      const privateDeclaration =
        chunk.name.endsWith('.d') &&
        Object.hasOwn(entries, chunk.name.slice(0, -2))
      const name = privateDeclaration ? 'shared-[name]' : '[name]'
      return name + (format === 'cjs' ? '.cjs' : '.js')
    },
    exports: 'named',
    // Keep the reviewed SheetJS vendor budget independent of automatic chunk naming.
    codeSplitting: {
      groups: [{ name: 'xlsx', test: /node_modules[\\/]xlsx[\\/]/ }],
    },
  }),
  plugins: [
    // 工具类先进入 SFC，再由 Vue 注入作用域，发布包不依赖宿主的 UnoCSS。
    componentUtilitiesPlugin(),
    // ⚠️ 插件顺序关键（unplugin-vue 7.1.x 兼容）：
    // 1. scssPrePlugin：编译 SCSS → CSS（在 Vue 之前，避免 PostCSS 解析 SCSS 报错）
    // 2. Vue：编译模板 → 产生 resolveComponent()，处理 scoped 属性注入
    // 3. Components：将 resolveComponent() 替换为 naive-ui 静态导入
    // 4. cssPostPlugin：标记 moduleType: "css"（在 Vue 之后，防止被覆盖）
    scssPrePlugin(),
    Vue({
      isProduction: true,
      style: {
        preprocessOptions: {
          scss: {
            loadPaths: [path.resolve(__dirname, 'src')],
            silenceDeprecations: ['legacy-js-api'],
          },
        },
      },
    }),
    Components({
      resolvers: [NaiveUiResolver()],
      // 库构建模式：不生成 dts / 不写入 components.d.ts
      dts: false,
    }),
    cssPostPlugin(),
  ],
  dts: { vue: true },
  // 默认外部化 package.json 的依赖，只内联明确指定的 SheetJS。
  // 官方 SheetJS 无稳定 npm 分发；内置经过校验的原版运行时代码，消费端不再访问 CDN。
  noExternal: ['xlsx'],
  // CSS 内联图标是 URI，直接保留；无需进入 Node 依赖解析。
  external: [/^data:/],
  // 第三方声明的循环类型依赖由声明打包器处理；运行时按入口与体积门禁检查。
  inlineOnly: false,
  minify: true,
  // Published builds stay compact by default; opt in when debugging the library itself.
  sourcemap: process.env.ROBOT_COMPONENTS_SOURCEMAP === 'true',
  clean: true,
})
