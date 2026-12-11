import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'vue/compiler-sfc'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = path.join(root, 'src')
const componentNames = process.argv.slice(2)
const isNaiveImport = name => /^naive-ui(?:\/|$)/.test(name)
const visited = new Set()
const remaining = new Set()
const parseErrors = []

function resolveSource(from, name) {
  if (!name.startsWith('.')) return undefined
  const target = path.resolve(path.dirname(from), name)
  return [target, `${target}.ts`, path.join(target, 'index.ts')].find(
    filename => /\.(?:ts|vue)$/.test(filename) && fs.existsSync(filename)
  )
}

function typeOnlyImports(code, filename) {
  const parsed = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest)
  const typeOnly = new Set()
  const runtime = new Set()
  for (const statement of parsed.statements) {
    if (
      !ts.isImportDeclaration(statement) &&
      !ts.isExportDeclaration(statement)
    )
      continue
    const name = statement.moduleSpecifier
    if (!name || !ts.isStringLiteral(name)) continue
    const types = ts.isImportDeclaration(statement)
      ? statement.importClause?.isTypeOnly
      : statement.isTypeOnly
    if (types) typeOnly.add(name.text)
    else runtime.add(name.text)
  }
  for (const name of runtime) typeOnly.delete(name)
  return typeOnly
}

function inspect(filename) {
  if (visited.has(filename)) return
  visited.add(filename)
  const text = fs.readFileSync(filename, 'utf8')
  const relative = path.relative(root, filename)
  let code = text
  if (filename.endsWith('.vue')) {
    const { descriptor, errors } = parse(text, { filename })
    for (const error of errors) parseErrors.push(`${relative} ${String(error)}`)
    if (/<N[A-Z]/.test(descriptor.template?.content ?? ''))
      remaining.add(relative)
    code = [descriptor.script?.content, descriptor.scriptSetup?.content].join(
      '\n'
    )
  }
  const typeOnly = typeOnlyImports(code, filename)
  for (const { fileName } of ts.preProcessFile(code, true, true)
    .importedFiles) {
    if (isNaiveImport(fileName)) remaining.add(relative)
    if (typeOnly.has(fileName)) continue
    const dependency = resolveSource(filename, fileName)
    if (dependency) inspect(dependency)
  }
}

if (componentNames.length) {
  for (const name of componentNames) {
    if (!/^C_\w+$/.test(name)) throw new Error(`Invalid component name ${name}`)
    const directory = path.join(source, 'components', name)
    for (const relative of fs.readdirSync(directory, { recursive: true }))
      if (/\.(?:ts|vue)$/.test(relative))
        inspect(path.join(directory, relative))
  }
} else {
  for (const relative of fs.readdirSync(source, { recursive: true })) {
    if (/\.(?:ts|vue)$/.test(relative)) inspect(path.join(source, relative))
  }
  const pkg = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
  )
  for (const section of [
    'dependencies',
    'peerDependencies',
    'devDependencies',
  ]) {
    if (pkg[section]?.['naive-ui']) remaining.add(`package.json ${section}`)
  }
}

if (remaining.size || parseErrors.length) {
  if (remaining.size) {
    console.error('Naive UI references still present')
    for (const filename of [...remaining].sort()) console.error(filename)
  }
  for (const message of parseErrors) console.error(message)
  process.exitCode = 1
} else {
  console.log(`Element Plus dependency check passed (${visited.size} sources)`)
}
