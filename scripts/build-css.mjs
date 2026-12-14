/**
 * 构建 @lens/css 产物：一份自包含的 CSS + 一份打包好的 JS。
 *
 * 输入全部来自 @lens/core，本脚本**不生成也不修改任何控件样式**，
 * 只是把 core 的 tokens.css + components.css 合成一个文件，
 * 并把 core 的 ES 模块 + 这段 data-* 映射一起打包。
 *
 * 顺序很重要：**先 esbuild，后写 CSS**。esbuild 的 `outfile` 是
 * `dist/css/lens.js`，一旦入口里混进 `import './x.css'`，它会把 CSS 输出到
 * 同目录同名的 `lens.css` —— 以前先写 CSS 再 esbuild，整份 core 样式会被
 * 悄悄覆盖成那几行，而 "✓ 22.6 KB" 早在覆盖之前就打印完了。
 */
import {build} from 'esbuild';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readCoreCss, runSingleSourceGate} from './lib/single-source.mjs';
import {writeDistManifest} from './lib/dist-manifest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const core = resolve(root, 'packages/core');
const out = resolve(root, 'dist/css');

await mkdir(out, {recursive: true});

// 1. JS：打包入口，core 内联进去（零依赖产物）。
//    放在写 CSS 之前：它有可能（被误加）吐出 CSS，必须让我们的 CSS 后写。
await build({
  entryPoints: [resolve(root, 'packages/css/src/index.js')],
  bundle: true,
  format: 'esm',
  outfile: resolve(out, 'lens.js'),
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  alias: {'@lens/core': core},
  // 同 build-react：注释里的模块路径相对 cwd，锚死仓库根才能逐字节可复现。
  absWorkingDir: root,
});
console.log('✓ dist/css/lens.js');

// 2. CSS：core 的两份样式直接拼接，顺序固定（tokens 先，组件后）
const {tokens, components} = await readCoreCss(root);
const css = [
  '/* @lens/css —— 由 scripts/build-css.mjs 从 @lens/core 生成，请勿手改。 */',
  '/* 样式唯一源：packages/core/tokens.css + packages/core/components.css */',
  '',
  tokens,
  '',
  components,
].join('\n');
const lensCssPath = resolve(out, 'lens.css');
await writeFile(lensCssPath, css);

// 写后回读：报告的是文件里真实的大小，不是内存里的字符串。
const written = await readFile(lensCssPath, 'utf8');
if (written !== css) throw new Error('dist/css/lens.css 写入后回读不一致');
console.log(`✓ dist/css/lens.css  ${(written.length / 1024).toFixed(1)} KB（回读一致）`);

// 3. 一个最小示例，证明产物可用
//    E-01：脚本必须**外链**（./demo.js），不能写内联 <script> ——
//    生产 CSP `script-src 'self'` 会拦掉内联脚本，页面看起来像"库坏了"。
const demo = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<link rel="icon" href="data:,">
<title>@lens/css 产物示例</title>
<link rel="stylesheet" href="./lens.css">
<link rel="stylesheet" href="./demo.css">
</head>
<body>
<div class="lg-stage demo-stage" data-lens-stage data-scene="aurora">
  <div class="demo-controls">
    <button data-lens="button" data-label="保存">保存</button>
    <button data-lens="switch" data-label="专注" data-checked="false"></button>
    <label data-lens="slider" data-label="亮度" data-value="70"></label>
  </div>
</div>
<script type="module" src="./demo.js"></script>
</body>
</html>
`;
const demoScript = `// 由 scripts/build-css.mjs 生成 —— 外链脚本，兼容 script-src 'self' 的 CSP。
import {mount} from './lens.js';
mount(document);
`;
// E-01 的配套：demo 页自己的版式也放到外部样式表 —— 页面里没有任何内联 style 属性，
// 所以 `style-src 'self'`（不带 unsafe-inline）下也零违规。
const demoCss = `/* 由 scripts/build-css.mjs 生成 —— demo 页自身的版式，不是控件样式（控件样式全在 lens.css）。 */
body{margin:0;padding:24px;background:#f5f7f5;font-family:system-ui}
.demo-stage{padding:24px;min-height:320px}
.demo-controls{display:grid;gap:16px;justify-items:start}
`;
await writeFile(resolve(out, 'demo.html'), demo);
await writeFile(resolve(out, 'demo.js'), demoScript);
await writeFile(resolve(out, 'demo.css'), demoCss);
console.log('✓ dist/css/demo.html + demo.js + demo.css');

// 3b. dist 也要能当包用：写一份指向产物的 package.json（以前 dist 里没有）
const manifest = await writeDistManifest(root, 'css');
console.log(`✓ ${manifest.replace(root + '\\', '').replaceAll('\\', '/')}`);

// 4. 单一源闸门：单独跑 build-css 也要拦得住（以前只有 build-react 末尾校验）。
//    只校验**本脚本拥有的产物** —— dist/react/styles.css 由 build-react 负责，
//    在这里查它会在「刚改完 core CSS、还没重建 react」时报假警。
//    两个产物的联合校验在 build-react 里（pnpm build 的最后一步）。
const problems = await runSingleSourceGate(root, {products: ['dist/css/lens.css']});
if (problems.length) process.exitCode = 1;

// 5. 大小报告
const js = await readFile(resolve(out, 'lens.js'), 'utf8');
console.log(`\n产物合计 ${((written.length + js.length) / 1024).toFixed(1)} KB`);
