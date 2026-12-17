/**
 * 构建 @lens/react 产物。
 *
 * React 层只包含「生命周期 + props 映射」，core 内联进产物：
 * 本仓库不发 npm，宿主拿不到 @lens/core；dist/css 本来就是自包含的，
 * 两边口径一致 —— clone 下来就能用。
 */
import {build} from 'esbuild';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PRODUCTS, readCoreCss, runSingleSourceGate} from './lib/single-source.mjs';
import {writeDistManifest} from './lib/dist-manifest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const core = resolve(root, 'packages/core');
const out = resolve(root, 'dist/react');

await mkdir(out, {recursive: true});

await build({
  entryPoints: [resolve(root, 'packages/react/src/index.js')],
  bundle: true,
  format: 'esm',
  outfile: resolve(out, 'index.js'),
  target: 'es2022',
  minify: false,
  legalComments: 'none',
  jsx: 'automatic',
  // React 保持 external（宿主提供，保证单实例）；core 内联进产物：
  // 不发 npm，宿主拿不到 @lens/core；dist/css 本来就是自包含的，两边口径一致。
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  alias: {'@lens/react': resolve(root, 'packages/react/src')},
  loader: {'.js': 'jsx'},
  // esbuild 会把模块路径写进产物注释（minify:false 才有），而路径是相对 **cwd** 的：
  // 从仓库父目录构建会得到 `// lens-ui/packages/...`，从 lens-ui 构建得到
  // `// packages/...` —— 同一 commit 两种字节。锚死工作目录，产物才可复现。
  absWorkingDir: root,
});
console.log('✓ dist/react/index.js');

// 样式：与 @lens/css 完全相同的两份 core CSS
const {tokens, components} = await readCoreCss(root);
const css = [
  '/* @lens/react —— 由 scripts/build-react.mjs 生成，请勿手改。 */',
  '/* 与 @lens/css 完全相同：两边读同一份 core 样式。 */',
  '',
  tokens,
  '',
  components,
].join('\n');
await writeFile(resolve(out, 'styles.css'), css);
console.log(`✓ dist/react/styles.css  ${(css.length / 1024).toFixed(1)} KB`);

const js = await readFile(resolve(out, 'index.js'), 'utf8');
console.log(`\n@lens/react 产物 ${(js.length / 1024).toFixed(1)} KB（core 已内联，不含 React）`);

// dist 也要能当包用：写一份指向产物的 package.json
const manifest = await writeDistManifest(root, 'react');
console.log(`✓ ${manifest.replace(root + '\\', '').replaceAll('\\', '/')}`);

// 单一源闸门：比的是**源**（core 的两份 CSS），不是两个产物互相印证。
// requireAll：完整构建时两个产物都必须存在，避免"少一个就静默跳过"。
const problems = await runSingleSourceGate(root, {requireAll: true});
if (problems.length) process.exitCode = 1;
else console.log(`✓ 两个产物都等于同一份源（${PRODUCTS.join('、')}）`);
