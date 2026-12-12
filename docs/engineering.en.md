[← English README](../README_EN.md) · [中文](./engineering.md)

# Development and build

## Build Architecture

### Six-stage Build Pipeline

```
bun run build
  ├── 1. tsdown          → Multi-entry bundling (78 components ESM/CJS/DTS)
  ├── 2. sass CLI        → Compile the shared-variable entry → global-scss.css
  ├── 3. merge-css.js    → Merge Vue-compiled SFC CSS + global variables → style.css
  ├── 4. gen-exports.js  → Auto-generate package.json exports map
  ├── 5. check:dist      → Validate root, subpath, SSR, and DTS public exports
  └── 6. check:size      → Enforce full/base CSS and package-size budgets
```

### Key Technical Details

- **Build engine**: [tsdown](https://github.com/rolldown/tsdown) (Rolldown-based), 78 component entries plus the root entry and resolver
- **SCSS processing**: Custom `scssTransformPlugin` compiles SFC SCSS within the Rolldown pipeline; standalone Sass CLI only compiles the shared-variable entry
- **CSS merging**: Post-build merges Vue scoped-compiled per-chunk CSS with shared variables into a single `style.css`, avoiding duplicate styles and leaked raw `:deep()` selectors
- **Type exports**: Unified `export *` barrel pattern with auto-generated `.d.ts`
- **Subpath exports**: `gen-exports.js` auto-scans `dist/` and writes the `exports` field in `package.json`
- **Export conflict detection**: `check-export-conflicts.js` ensures no naming collisions between components
- **Artifact entry validation**: `check-dist-entries.js` prevents internal chunks from replacing root declarations and verifies component utility subpath types
- **Package contract validation**: blocks Naive UI internal type paths, hidden optional installs, and plugin console side effects
- **Size budgets**: `check-size-budget.js` prevents accidental growth of global, C_Form/C_Table, and total dist output
- **Consumer budgets**: `check-consumer-size.js` builds isolated minimal component consumers, sums gzip bytes along the emitted static import graph, and checks heavy dependencies and first-open increments.
- **Type quality budgets**: scripts, template bindings/interpolations, slot parameters and SFC generic attributes contribute to explicit `any` counts. Comments, strings and static HTML do not. Regression tests cover the counting boundaries, and current measured baselines prevent increases.

### Build Output

```
dist/
├── index.js / index.cjs / index.d.ts     # Main entry
├── C_Form.js / C_Form.cjs / C_Form.d.ts  # Subpath entries (78 components)
├── C_Form.base.css / C_Form.css         # Base/full style tiers
├── C_Table.base.css / C_Table.css       # Base/full style tiers
├── style.css                             # Merged full styles
└── [chunk].js                            # Shared code chunks
```

## Consumer environment matrix

| Profile          | Peers                                         | Coverage                                                                                              |
| ---------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Locally verified | Vue 3.5.42, Element Plus 2.14.9, Node 24.19.0 | Packaged ESM/CJS imports and declaration consumption, SSR, build budgets, and Chromium interactions   |
| `minimum`        | Vue 3.5.3, Element Plus 2.14.9                | Optional fresh registry installation profile with browser bundling, both declaration formats, and SSR |
| `latest`         | Current registry peer versions                | Optional fresh registry installation profile with the same consumer checks                            |

Local consumer checks link the installed peers into a separate project and unpack the distribution tarball. Fresh installations run through `bun run check:consumer-contracts minimum` or `bun run check:consumer-contracts latest`.

### TypeScript build and consumption

Source type checks and declaration builds use **TypeScript 5.9.3** from the repository lockfile. CI's `consumer-types-ts58` job builds with that compiler first, then switches to **TypeScript 5.8.3** and runs `check:consumer-types` and `check:consumer-contracts` against the resulting declarations and packaged-consumer fixtures.

Version 5.8.3 is therefore an additionally verified **consumer compiler**, not the repository build compiler. Checks retain the fixtures' `skipLibCheck` setting: they validate public API usage and inference without claiming a full check of every third-party declaration or support for every TypeScript release. See the [CI configuration](../.github/workflows/ci.yml).

## Development

The maintenance environment uses Node.js 20.19.0+ and pinned Bun 1.4.2. `.node-version`, `packageManager` and the frozen lockfile align local and CI installs. The minimum Bun version for consumers remains 1.3.14; maintenance checks verify that conditional overrides affect actual resolutions.

```bash
bun install --frozen-lockfile # Install exactly from the lockfile
bun run dev              # Dev mode (SCSS watch + tsdown watch)
bun run build            # Full build
bun run build:scss       # Compile global SCSS only
bun run build:css        # Merge fresh tsdown CSS chunks; safely skips a finalized dist
bun run build:exports    # Generate exports map only
bun run check:exports    # Check export naming conflicts
bun run check:dist       # Validate built JS / DTS public entries
bun run check:consumer-contracts # Tarball consumer types and optional peer boundaries
bun run check:package    # Validate dependencies, exports, and public source boundaries
bun run check:quality    # Prevent any, console, and type-suppression debt regressions
bun run check:audit      # Audit direct and transitive dependency vulnerabilities
bun run check:size       # Enforce publish artifact size budgets
bun run check:consumer-size # Check initial consumer bundles after building
bun run type-check       # TypeScript type checking
bun run test             # Run Bun unit tests
bun run lint:check       # Oxlint + ESLint (check only)
bun run lint:eslint      # Audit the existing ESLint rule backlog
bun run verify           # Type, test, export, and build verification
```

Consumer budgets include Vue and Element Plus. Entry measurements are independent and cannot be added to estimate one application's size. `C_Form/base` renders one input; `C_Table/base` renders one row and column. Search, actions, trees, organization charts, pickers and workflows also have minimal consumer scenarios. Base CSS excludes built-in rich-text editor styles. Dynamic JS is built and checked but excluded from initial bytes; DataPicker, UserPicker and AntV also have first-open increment gates. This measures transfer size, not browser interaction performance. Both `verify` and the pre-publish lifecycle include this gate.

### Project Structure

```
naive-ui-components/
├── src/
│   ├── index.ts                     # Library entry (global registration + export * barrel)
│   ├── styles/
│   │   ├── variables.scss           # CSS variables (--c-*)
│   │   └── global.scss              # Auto-generated shared-variable entry
│   ├── components/
│   │   └── C_[Name]/
│   │       ├── index.vue            # Main component file
│   │       ├── index.ts             # Barrel export
│   │       ├── index.scss           # Component styles
│   │       ├── types.ts             # Type definitions
│   │       ├── constants.ts         # Constants
│   │       ├── data.ts              # Static data
│   │       ├── composables/         # Composable functions
│   │       ├── components/          # Sub-components
│   │       └── layouts/             # Layout variants (C_Form/C_AntV)
│   ├── plugins/                     # highlight.js and other plugins
│   └── utils/                       # Utility functions
├── scripts/
│   ├── gen-global-scss.js           # Generate global.scss (shared variables only)
│   ├── watch-global-scss.js         # Dev mode SCSS watcher
│   ├── merge-css.js                 # Merge CSS artifacts
│   ├── gen-exports.js               # Auto-generate package.json exports
│   └── check-export-conflicts.js    # Export naming conflict detection
├── types/
│   └── env.d.ts                     # .vue / .scss module declarations
├── tsdown.config.ts                 # Build config (multi-entry + SCSS plugin + Vue plugin)
└── tsconfig.json
```

### Adding a New Component

1. Create `src/components/C_NewComponent/` directory
2. Write `index.vue`, `index.ts` (barrel), `types.ts`
3. Add `export * from './components/C_NewComponent'` in `src/index.ts`
4. Add the component import and registration to the `components` array in `src/index.ts`
5. Add the name to `componentNames` in `src/resolver.ts`
6. Run `bun run verify` — build scripts will auto-generate subpath entries and exports mapping

### Publishing

Publish `@robot-admin/element-plus-components` from the `element-plus-components` branch. Update the package version, both READMEs and the changelog on the development branch. After merging, run the dependency audit and full verification on the merge commit before packing it.

```bash
npm whoami
bun run check:element-plus
bun run check:audit
bun run verify
bun pm pack --ignore-scripts --filename ./robot-element-plus.tgz
npm publish ./robot-element-plus.tgz --access public --tag latest
```

Check the published version, integrity and `latest` dist-tag on npm. Git release tags for this package use `element-plus-v<version>`, such as `element-plus-v0.43.8`.

## Documentation assets

Brand sources and exported PNGs are in [`assets/`](./assets/). See the [asset guide](./assets/README.md) for colors, logo usage and export instructions.

## Architecture boundaries

See [architecture and isolation](./architecture.en.md) for dependency direction, app-level ownership.
