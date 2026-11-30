/** 代码块标题和图标使用同一份语言元数据。 */
export const languagePresentation: Readonly<
  Record<string, { title: string; icon: string } | undefined>
> = {
  javascript: { title: 'JavaScript', icon: 'mdi:language-javascript' },
  typescript: { title: 'TypeScript', icon: 'mdi:language-typescript' },
  python: { title: 'Python', icon: 'mdi:language-python' },
  html: { title: 'HTML', icon: 'mdi:language-html5' },
  css: { title: 'CSS', icon: 'mdi:language-css3' },
  vue: { title: 'Vue', icon: 'mdi:vuejs' },
  react: { title: 'React', icon: 'mdi:react' },
  json: { title: 'JSON', icon: 'mdi:code-json' },
  java: { title: 'Java', icon: 'mdi:language-java' },
  cpp: { title: 'C++', icon: 'mdi:language-cpp' },
  go: { title: 'Go', icon: 'mdi:language-go' },
  rust: { title: 'Rust', icon: 'mdi:language-rust' },
  php: { title: 'PHP', icon: 'mdi:language-php' },
  csharp: { title: 'C#', icon: 'mdi:language-csharp' },
  sql: { title: 'SQL', icon: 'mdi:database' },
  yaml: { title: 'YAML', icon: 'mdi:file-code' },
  xml: { title: 'XML', icon: 'mdi:xml' },
  markdown: { title: 'Markdown', icon: 'mdi:language-markdown' },
  bash: { title: 'Bash', icon: 'mdi:bash' },
  shell: { title: 'Shell', icon: 'mdi:console' },
  powershell: { title: 'PowerShell', icon: 'mdi:powershell' },
  swift: { title: 'Swift', icon: 'mdi:language-swift' },
  kotlin: { title: 'Kotlin', icon: 'mdi:language-kotlin' },
  ruby: { title: 'Ruby', icon: 'mdi:language-ruby' },
}
