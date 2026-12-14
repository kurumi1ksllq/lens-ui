/**
 * lens-ui 的仓库闸门：从 desktop-stack 的 `scripts/verify.mjs` 移植来的规则。
 *
 * 规则清单以 `desktop-stack/docs/LENS-UI.md` §7.1（16 行 / 17 个规则名）与
 * §7.3（4 条演示页规则）为准，共 21 条。与旧实现的关系：
 *
 *   - CSS 类规则的对象从 `styles/liquid-glass.css` 改成 `packages/core/*.css`
 *     （tokens / components / catalog / showcase / showcase-records / optical-demo）。
 *   - 演示页类规则的对象从 `examples/glass-demo.html` 改成 `dist/css/demo.html`；
 *     其中 `demo-no-script` 按「demo 已改成外链脚本」的新形态重写：不再禁止 <script>，
 *     而是禁止**内联**脚本，并要求外链的 ./demo.js 真的存在。
 *   - 变量规则 `required-css-vars` 改成验 `--lg-*`：必需集齐全、被引用的都已声明
 *     （运行时注入的走白名单）、且与 `packages/core/index.d.ts` 双向零差集。
 *
 * 输出是结构化 finding 列表：{rule, file, line, msg}，line 为 0 表示文件级（没有具体行）。
 *
 * 注意：本文件自己会被 `no-local-paths` 扫描 —— 所以本机路径的「泄漏词」用拼接写，
 * 不要在这里出现字面量。
 */
import {readFileSync, existsSync, readdirSync, statSync} from 'node:fs';
import {join, relative, extname} from 'node:path';

/** 21 条规则的 id（顺序即 §7.1 的 17 条 + §7.3 的 4 条）。 */
export const RULES = [
  'no-transition-all',
  'css-braces-balanced',
  'css-known-properties',
  'no-svg-filter-url',
  'outline-color-not-hardcoded',
  'theme-block-no-hardcoded-color',
  'required-css-vars',
  'required-files',
  'repo-only-files',
  'no-local-paths',
  'readme-no-line-counts',
  'readme-image-exists',
  'readme-image-shipped',
  'license-consistency',
  'scripts-files-consistency',
  'no-shell-string-exec',
  'readme-single-electron-version',
  'demo-references-css',
  'demo-no-script',
  'demo-no-hardcoded-text-color',
  'demo-no-hardcoded-color',
];

/** core 的六份样式表（顺序固定）。 */
const CORE_CSS = ['tokens.css', 'components.css', 'catalog.css', 'showcase.css', 'showcase-records.css', 'optical-demo.css'];

/**
 * 本仓库当前用到的全部标准 CSS 属性（已去掉 -webkit- 等厂商前缀）。
 * 新增属性需要在这里登记 —— 这是一次有意识的动作，也是拦住 `backdrop-filtr`
 * 这类拼写错误的方式（沿用旧 verify.mjs 的做法）。
 */
const KNOWN_PROPERTIES = new Set(
  (
    'accent-color align-content align-items align-self animation animation-duration animation-play-state ' +
    'appearance aspect-ratio backdrop-filter background background-color background-size border border-block ' +
    'border-bottom border-collapse border-color border-radius border-spacing border-top box-orient box-shadow ' +
    'box-sizing clip-path color content cursor display fill filter flex flex-basis flex-direction flex-shrink ' +
    'flex-wrap font font-family font-size font-variant-numeric font-weight gap grid-area grid-auto-columns ' +
    'grid-auto-flow grid-column grid-row grid-template-areas grid-template-columns height inset isolation ' +
    'justify-content justify-self left letter-spacing line-clamp line-height list-style margin margin-bottom ' +
    'margin-inline margin-left margin-right margin-top mask mask-composite max-width min-height min-width ' +
    'mix-blend-mode object-fit opacity order outline outline-color outline-offset overflow overflow-anchor ' +
    'overflow-wrap overflow-x overflow-y overscroll-behavior-x padding padding-block padding-bottom ' +
    'padding-inline padding-left padding-right padding-top place-items pointer-events position right ' +
    'scroll-behavior scroll-margin-top scroll-padding-inline scroll-snap-type scrollbar-color scrollbar-width ' +
    'stroke stroke-linecap stroke-linejoin stroke-width tab-size table-layout text-align text-decoration ' +
    'text-decoration-thickness text-shadow text-underline-offset text-wrap top touch-action transform ' +
    'transform-origin transition transition-duration user-select vertical-align visibility white-space width ' +
    'will-change z-index'
  ).split(/\s+/),
);

const VENDOR = /^-(webkit|moz|ms|o)-/;

/** tokens.css 必须声明的语义 token 全集（`--lg-*` 的必需集）。 */
const REQUIRED_LG_VARS = [
  '--lg-color-accent', '--lg-color-focus', '--lg-color-muted', '--lg-color-page', '--lg-color-success',
  '--lg-color-text', '--lg-duration-fast', '--lg-duration-feedback', '--lg-duration-normal', '--lg-ease-spring',
  '--lg-font-body', '--lg-font-caption', '--lg-font-control', '--lg-font-family', '--lg-radius-chrome',
  '--lg-radius-lens', '--lg-radius-panel', '--lg-radius-pill', '--lg-space-lg', '--lg-space-md', '--lg-space-sm',
  '--lg-space-xl', '--lg-space-xs', '--lg-surface-fallback', '--lg-surface-shadow', '--lg-surface-solid',
];

/**
 * 运行时由 JS 注入（setProperty / style 赋值）的 `--lg-*` 变量白名单。
 * 每个都对应到一处真实写入点（见 GATE-PORT.md 的表格）：
 *   --lg-fallback-blur   runtime.js（setMaterial / createGlassSystem）
 *   --lg-range-fill      runtime.js（slider 同步）
 *   --jelly-matrix       internal/jelly-physics.js（弹簧矩阵）
 *   --lg-card-width      catalog.js（卡片宽度）
 *   --lg-segment-x       component-patterns.js（分段指示器）
 *   --lg-progress        optical-components.js（进度值）
 *   --lg-option-count    optical-components.js（drop-select 选项数）
 *   --lg-drop-visibility optical-components.js（drop-select 可见度）
 */
const RUNTIME_INJECTED_LG = new Set([
  '--lg-fallback-blur',
  '--lg-range-fill',
  '--jelly-matrix',
  '--lg-card-width',
  '--lg-segment-x',
  '--lg-progress',
  '--lg-option-count',
  '--lg-drop-visibility',
]);

/** 仓库必需文件（source 树里的东西；不含 dist 产物）。 */
const REQUIRED_FILES = [
  'package.json', 'README.md', 'pnpm-workspace.yaml',
  'packages/core/package.json', 'packages/core/index.js', 'packages/core/index.d.ts',
  'packages/core/tokens.css', 'packages/core/components.css', 'packages/core/catalog.css',
  'packages/core/showcase.css', 'packages/core/showcase-records.css', 'packages/core/optical-demo.css',
  'packages/core/tokens.js', 'packages/core/tokens.json', 'packages/core/build-tokens.mjs',
  'packages/core/component-catalog.js', 'packages/core/components.js', 'packages/core/runtime.js',
  'packages/core/optical-components.js', 'packages/core/component-patterns.js', 'packages/core/card-list.js',
  'packages/core/focus.js', 'packages/core/sound.js',
  'packages/css/package.json', 'packages/css/src/index.js', 'packages/css/src/lens.css',
  'packages/react/package.json', 'packages/react/src/index.js', 'packages/react/src/styles.css',
  'scripts/build-css.mjs', 'scripts/build-react.mjs', 'scripts/lib/single-source.mjs',
  'preview/index.html', 'preview/dist.html',
];

/** 只存在于源码仓库、不进任何发布包的资产：源码检出里必须齐全。 */
const REPO_ONLY = [
  'pnpm-workspace.yaml',
  'scripts/lib/single-source.mjs',
  'preview/index.html',
  'preview/dist.html',
  'tests/single-source.test.mjs',
];

const TEXT_EXT = new Set(['.css', '.html', '.md', '.mjs', '.js', '.json', '.ts', '.ps1', '.yml', '.yaml', '.txt']);
const SKIP_DIRS = new Set(['.git', 'node_modules']);
// 文档里的占位符（C:\path\to\…）与各平台默认安装路径不是"泄漏"
const PLACEHOLDER = /^[\\/]?(path[\\/]|Program|Windows[\\/])/i;
// 拆开写：否则本文件自己会被自己的规则命中
const LEAK_WORDS = ['default' + '-workspace', 'deepseek' + '-harness'];

const DEMO_REL = 'dist/css/demo.html';
const DTS_REL = 'packages/core/index.d.ts';
const README_REL = 'README.md';

// ---------------------------------------------------------------- 基础工具

/** 把字符串下标换算成 1 起始的行号 */
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** 注释替换成等长空格，保留偏移，方便回算行号 */
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

/**
 * 扫出所有「声明片段」：`{` 之后到 `;` 或 `}` 之前的文本，带绝对偏移。
 * 不进入选择器、也不把嵌套块的序言当声明。
 *
 * 与旧 verify.mjs 的差别：块的最后一条声明（`}` 前没有分号）也要收 ——
 * lens-ui 的 CSS 是压缩过的一行一条，`gap:8px}` 这种收尾很常见，漏掉它等于
 * 让 `css-known-properties` 放过每个块的最后一条拼写错误。
 */
function declarations(css) {
  const out = [];
  let depth = 0;
  let segStart = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') {
      depth++;
      segStart = i + 1;
    } else if (c === '}') {
      if (depth >= 1) {
        const text = css.slice(segStart, i);
        if (text.trim()) out.push({text, offset: segStart});
      }
      depth = Math.max(0, depth - 1);
      segStart = i + 1;
    } else if (c === ';' && depth >= 1) {
      out.push({text: css.slice(segStart, i), offset: segStart});
      segStart = i + 1;
    }
  }
  if (depth >= 1) {
    const text = css.slice(segStart);
    if (text.trim()) out.push({text, offset: segStart});
  }
  return out;
}

/** 找某个前导（如 @media 或 .dark）对应的块范围 */
function blockRange(css, openBrace) {
  let depth = 0;
  for (let i = openBrace; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return {start: openBrace, end: i};
  }
  return null;
}

/** 下标 idx 处的字符是否落在某个 `var(...)` 的回退值里（回退值是合法写法，不算写死）。 */
function insideVar(text, index) {
  let depth = 0;
  for (let i = index - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ')') depth++;
    else if (ch === '(') {
      if (depth === 0) {
        return /(?:^|[^\w-])var\s*$/.test(text.slice(Math.max(0, i - 8), i));
      }
      depth--;
    }
  }
  return false;
}

const COLOR_RE = /#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gi;
const HEX_RE = /#[0-9a-f]{3,8}\b/gi;

function walk(dir, out = []) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, out);
    else if (TEXT_EXT.has(extname(name))) out.push(full);
  }
  return out;
}

/** 把 `files` 里的一个模式（支持 `*` 与目录前缀）与相对路径比对。 */
function covers(patterns, rel) {
  return patterns.some((raw) => {
    const pat = String(raw).replace(/\/$/, '');
    if (pat === rel) return true;
    if (rel.startsWith(pat + '/')) return true;
    if (pat.includes('*')) {
      const re = new RegExp('^' + pat.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
      if (re.test(rel)) return true;
    }
    return false;
  });
}

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- 闸门主体

/**
 * 跑闸门。返回 findings 数组（空 = 通过）。
 *
 * @param {string} root 仓库根
 * @param {{rules?: string[]}} [options] 只跑指定规则（selftest 用）
 * @returns {{rule: string, file: string, line: number, msg: string}[]}
 */
export function runGate(root, {rules = RULES} = {}) {
  const want = new Set(rules);
  const findings = [];
  const add = (rule, file, line, msg) => {
    if (!RULES.includes(rule)) throw new Error(`未登记的规则 id: ${rule}`);
    if (!want.has(rule)) return;
    findings.push({rule, file, line: line || 0, msg});
  };

  // 一次性读入六份 core 样式（去注释、保偏移）
  const sheets = [];
  for (const name of CORE_CSS) {
    const rel = `packages/core/${name}`;
    const p = join(root, rel);
    if (!existsSync(p)) continue;
    const css = stripComments(readFileSync(p, 'utf8'));
    sheets.push({rel, css});
  }

  // ---------------- 1. no-transition-all
  {
    const re = /transition(?:-property)?\s*:\s*[^;]*\ball\b/gi;
    for (const {rel, css} of sheets) {
      let m;
      const r = new RegExp(re.source, re.flags);
      while ((m = r.exec(css))) {
        add('no-transition-all', rel, lineOf(css, m.index), '不应使用 transition(-property): all');
      }
    }
  }

  // ---------------- 2. css-braces-balanced
  for (const {rel, css} of sheets) {
    const stack = [];
    for (let i = 0; i < css.length; i++) {
      if (css[i] === '{') stack.push(i);
      else if (css[i] === '}') {
        if (!stack.length) add('css-braces-balanced', rel, lineOf(css, i), '多余的 }');
        else stack.pop();
      }
    }
    for (const open of stack) add('css-braces-balanced', rel, lineOf(css, open), '{ 没有闭合');
  }

  // ---------------- 3. css-known-properties（只扫声明区）
  for (const {rel, css} of sheets) {
    for (const d of declarations(css)) {
      const head = /^\s*([a-zA-Z-]+)\s*:/.exec(d.text);
      if (!head) continue;
      const prop = head[1];
      if (prop.startsWith('--')) continue; // 自定义属性
      const bare = prop.replace(VENDOR, '');
      if (!KNOWN_PROPERTIES.has(bare)) {
        add('css-known-properties', rel, lineOf(css, d.offset + d.text.indexOf(prop)),
          `未知属性 ${prop}（拼写错误？新增属性请登记到 KNOWN_PROPERTIES）`);
      }
    }
  }

  // ---------------- 4. no-svg-filter-url
  for (const {rel, css} of sheets) {
    const re = /url\(\s*['"]?\s*#/g;
    let m;
    while ((m = re.exec(css))) {
      add('no-svg-filter-url', rel, lineOf(css, m.index), '不应使用 url(#...)，SVG filter 方案实测无效');
    }
  }

  // ---------------- 5. outline-color-not-hardcoded
  for (const {rel, css} of sheets) {
    for (const d of declarations(css)) {
      const head = /^\s*([a-zA-Z-]+)\s*:/.exec(d.text);
      if (!head) continue;
      if (head[1] !== 'outline' && head[1] !== 'outline-color') continue;
      const re = new RegExp(HEX_RE.source, 'gi');
      let m;
      while ((m = re.exec(d.text))) {
        if (insideVar(d.text, m.index)) continue; // var(--x, #fallback) 是合法写法
        add('outline-color-not-hardcoded', rel, lineOf(css, d.offset + m.index),
          `outline 颜色写死（${m[0]}），应改用 var(--lg-color-focus) 等变量`);
      }
    }
  }

  // ---------------- 6. theme-block-no-hardcoded-color
  for (const {rel, css} of sheets) {
    const decls = declarations(css);
    const preludes = /@media[^{]*\{|\.dark(?![\w-])[^{]*\{/g;
    let m;
    while ((m = preludes.exec(css))) {
      const open = m.index + m[0].length - 1;
      const range = blockRange(css, open);
      if (!range) continue;
      const label = m[0].replace(/\{$/, '').trim();
      for (const d of decls) {
        if (d.offset <= range.start || d.offset >= range.end) continue;
        if (/^\s*--[\w-]+\s*:/.test(d.text)) continue; // 自定义属性就是在这里定义的
        const re = new RegExp(COLOR_RE.source, 'gi');
        let c;
        while ((c = re.exec(d.text))) {
          if (insideVar(d.text, c.index)) continue;
          add('theme-block-no-hardcoded-color', rel, lineOf(css, d.offset + c.index),
            `${label} 块里出现写死的颜色（${c[0]}），应改用变量`);
        }
      }
    }
  }

  // ---------------- 7. required-css-vars
  {
    const declared = new Map(); // --lg-* -> {rel, line}
    for (const {rel, css} of sheets) {
      const re = /(--lg-[a-z0-9-]+)\s*:/g;
      let m;
      while ((m = re.exec(css))) {
        if (!declared.has(m[1])) declared.set(m[1], {rel, line: lineOf(css, m.index)});
      }
    }
    for (const v of REQUIRED_LG_VARS) {
      if (!declared.has(v)) add('required-css-vars', 'packages/core/tokens.css', 0, `缺少必需变量 ${v}`);
    }
    const reported = new Set();
    for (const {rel, css} of sheets) {
      const re = /var\(\s*(--lg-[a-z0-9-]+)/g;
      let m;
      while ((m = re.exec(css))) {
        const v = m[1];
        if (declared.has(v) || RUNTIME_INJECTED_LG.has(v)) continue;
        if (reported.has(v)) continue;
        reported.add(v);
        add('required-css-vars', rel, lineOf(css, m.index), `引用了未声明的变量 ${v}（也不在运行时注入白名单里）`);
      }
    }
    const dtsPath = join(root, DTS_REL);
    const dts = existsSync(dtsPath) ? readFileSync(dtsPath, 'utf8') : '';
    const inDts = new Map();
    for (const m of dts.matchAll(/--lg-[a-z0-9-]+/g)) {
      if (!inDts.has(m[0])) inDts.set(m[0], lineOf(dts, m.index));
    }
    for (const [v, loc] of declared) {
      if (!inDts.has(v)) add('required-css-vars', DTS_REL, 0, `index.d.ts 未声明 CSS 变量 ${v}（声明在 ${loc.rel}:${loc.line}）`);
    }
    for (const [v, line] of inDts) {
      if (!declared.has(v)) add('required-css-vars', DTS_REL, line, `index.d.ts 声明了未在 core CSS 定义的变量 ${v}`);
    }
  }

  // ---------------- 8. required-files
  for (const rel of REQUIRED_FILES) {
    if (!existsSync(join(root, rel))) add('required-files', rel, 0, '缺失');
  }

  // ---------------- 9. repo-only-files（源码仓库里必须有的、不进发布包的资产）
  for (const rel of REPO_ONLY) {
    if (!existsSync(join(root, rel))) add('repo-only-files', rel, 0, '源码仓库里缺失');
  }

  // ---------------- 10. no-local-paths
  if (existsSync(root)) {
    for (const file of walk(root)) {
      const rel = relative(root, file).split('\\').join('/');
      let text;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      text.split('\n').forEach((line, i) => {
        const driveRe = /\b[A-Za-z]:[\\/]/g;
        let d;
        while ((d = driveRe.exec(line))) {
          const rest = line.slice(d.index + 3);
          if (!PLACEHOLDER.test(rest)) {
            add('no-local-paths', rel, i + 1, `疑似本机绝对路径 ${line.slice(d.index, d.index + 40).trim()}（文档示例请用占位路径）`);
          }
        }
        for (const word of LEAK_WORDS) {
          if (line.includes(word)) add('no-local-paths', rel, i + 1, `泄漏本机路径片段 "${word}"`);
        }
      });
    }
  }

  // ---------------- README 相关（11 ~ 13, 17）
  const pkgPath = join(root, 'package.json');
  const pkg = readJson(pkgPath) ?? {};
  const shipped = Array.isArray(pkg.files) ? pkg.files : null;
  const readmePath = join(root, README_REL);
  const readme = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : null;

  if (readme !== null) {
    // 11. readme-no-line-counts
    {
      const re = /\d+\s*行/g;
      let m;
      while ((m = re.exec(readme))) {
        add('readme-no-line-counts', README_REL, lineOf(readme, m.index), `行数声明「${m[0]}」必然过期，请删掉具体数字`);
      }
    }

    // 12 & 13. readme-image-exists / readme-image-shipped
    {
      const imgRe = /!\[[^\]]*\]\(([^)\s]+)\)/g;
      let im;
      while ((im = imgRe.exec(readme))) {
        const src = im[1];
        if (/^(?:https?:|data:)/i.test(src)) continue;
        const rel = src.replace(/^\.\//, '');
        const line = lineOf(readme, im.index);
        if (!existsSync(join(root, rel))) {
          add('readme-image-exists', README_REL, line, `图片不存在：${rel}`);
          continue;
        }
        if (shipped) {
          if (!covers(shipped, rel)) {
            add('readme-image-shipped', README_REL, line, `图片 ${rel} 不在 package.json 的 files 里，发布后会指向不存在的文件`);
          }
        }
      }
    }

    // 17. readme-single-electron-version
    {
      const docs = [README_REL];
      const coreDir = join(root, 'packages/core');
      if (existsSync(coreDir)) {
        for (const n of readdirSync(coreDir).filter((f) => f.endsWith('.md')).sort()) docs.push(`packages/core/${n}`);
      }
      let canonical = null;
      for (const rel of docs) {
        const p = join(root, rel);
        if (!existsSync(p)) continue;
        const lines = readFileSync(p, 'utf8').split('\n');
        lines.forEach((line, i) => {
          for (const m of line.matchAll(/Electron\s+(\d+\.\d+\.\d+)/g)) {
            if (canonical === null) canonical = m[1];
            if (m[1] === canonical) continue;
            if (/当时(为|实测)|历史实测/.test(line)) continue; // 合法的历史实测记录
            add('readme-single-electron-version', rel, i + 1,
              `Electron ${m[1]} 与选型口径 ${canonical} 不一致；若为历史实测请在同一行写明「当时为 Electron ${m[1]}」`);
          }
        });
      }
    }
  }

  // ---------------- 14. license-consistency
  {
    const manifests = [
      'package.json',
      'packages/core/package.json',
      'packages/css/package.json',
      'packages/react/package.json',
      'dist/css/package.json',
      'dist/react/package.json',
    ];
    const declared = [];
    for (const rel of manifests) {
      const p = join(root, rel);
      if (!existsSync(p)) continue;
      const j = readJson(p);
      if (!j || !j.license) continue;
      const raw = readFileSync(p, 'utf8');
      const idx = raw.indexOf('"license"');
      declared.push({rel, license: String(j.license).trim(), line: idx >= 0 ? lineOf(raw, idx) : 0});
    }
    const canonical = declared.length ? declared[0].license : null;
    for (const d of declared) {
      if (d.license !== canonical) {
        add('license-consistency', d.rel, d.line, `license 为 ${d.license}，与 ${declared[0].rel} 的 ${canonical} 不一致`);
      }
    }
    const licensePath = join(root, 'LICENSE');
    if (existsSync(licensePath) && canonical) {
      const first = readFileSync(licensePath, 'utf8').split('\n')[0].trim();
      const expect = canonical === 'MIT' ? /^MIT License$/i : canonical.startsWith('GPL') ? /^GNU GENERAL PUBLIC LICENSE$/i : null;
      if (expect && !expect.test(first)) {
        add('license-consistency', 'LICENSE', 1, `LICENSE 首行是「${first}」，与 package.json 声明的 ${canonical} 不一致`);
      }
    }
  }

  // ---------------- 15. scripts-files-consistency
  {
    const pkgRaw = existsSync(pkgPath) ? readFileSync(pkgPath, 'utf8') : '';
    const scriptLine = (name) => {
      const idx = pkgRaw.indexOf(`"${name}"`);
      return idx >= 0 ? lineOf(pkgRaw, idx) : 0;
    };
    for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
      const parts = String(cmd).split(/(?:&&|\|\||;)/);
      for (const part of parts) {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (!tokens.length) continue;
        if (tokens[0] === 'node') {
          let i = 1;
          while (i < tokens.length && tokens[i].startsWith('-')) i++;
          if (i >= tokens.length) continue;
          const target = tokens[i].replace(/^["']|["']$/g, '');
          if (target.includes('*')) {
            const dir = join(root, target.slice(0, target.lastIndexOf('/') + 1));
            const base = target.slice(target.lastIndexOf('/') + 1);
            const re = new RegExp('^' + base.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
            const ok = existsSync(dir) && readdirSync(dir).some((n) => re.test(n));
            if (!ok) add('scripts-files-consistency', 'package.json', scriptLine(name), `scripts.${name} 的 glob ${target} 匹配不到任何文件`);
          } else if (!existsSync(join(root, target))) {
            add('scripts-files-consistency', 'package.json', scriptLine(name), `scripts.${name} 指向不存在的 ${target}`);
          }
        } else {
          // 非 node 命令（vite 等）：检查 --config <path> 的文件存在
          const ci = tokens.indexOf('--config');
          if (ci >= 0 && tokens[ci + 1]) {
            const cfg = tokens[ci + 1].replace(/^["']|["']$/g, '');
            if (!existsSync(join(root, cfg))) add('scripts-files-consistency', 'package.json', scriptLine(name), `scripts.${name} 的 --config 指向不存在的 ${cfg}`);
          }
        }
      }
    }
    // 发布包自洽：main / types / exports 目标必须存在，且被 files 覆盖
    for (const rel of ['packages/core/package.json', 'packages/css/package.json', 'packages/react/package.json', 'dist/css/package.json', 'dist/react/package.json']) {
      const p = join(root, rel);
      if (!existsSync(p)) continue;
      const j = readJson(p);
      if (!j) continue;
      const dir = rel.slice(0, rel.lastIndexOf('/'));
      const filesField = Array.isArray(j.files) ? j.files : null;
      const targets = new Set();
      const collect = (v) => {
        if (typeof v === 'string') { if (v.startsWith('./')) targets.add(v.slice(2)); }
        else if (v && typeof v === 'object') for (const x of Object.values(v)) collect(x);
      };
      collect(j.main);
      collect(j.types);
      collect(j.exports);
      for (const t of targets) {
        if (!existsSync(join(root, dir, t))) {
          add('scripts-files-consistency', rel, 0, `main/types/exports 指向不存在的 ${t}`);
          continue;
        }
        if (filesField && t !== 'package.json' && !covers(filesField, t)) {
          add('scripts-files-consistency', rel, 0, `${t} 不在 files 里，发布后会缺文件`);
        }
      }
    }
  }

  // ---------------- 16. no-shell-string-exec
  {
    const scriptsDir = join(root, 'scripts');
    if (existsSync(scriptsDir)) {
      for (const file of walk(scriptsDir).filter((f) => /\.(mjs|js)$/.test(f))) {
        const rel = relative(root, file).split('\\').join('/');
        readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
          if (/^\s*(\*|\/\/)/.test(line)) return;
          if (/\bexecSync\s*\(/.test(line)) add('no-shell-string-exec', rel, i + 1, '用了 execSync（拼字符串走 shell）；改成 execFileSync/spawnSync 的数组参数');
          if (/shell\s*:\s*true/.test(line)) add('no-shell-string-exec', rel, i + 1, '显式开启了 shell 选项');
        });
      }
    }
  }

  // ---------------- 18 ~ 21. 演示页（dist/css/demo.html）
  {
    const demoPath = join(root, DEMO_REL);
    const demo = existsSync(demoPath) ? readFileSync(demoPath, 'utf8') : null;

    if (demo === null) {
      add('demo-references-css', DEMO_REL, 0, 'dist/css/demo.html 不存在（先跑 pnpm build）');
    } else {
      // 18. demo-references-css：必须引用 ./lens.css，且不许内联 <style>
      {
        if (!/href\s*=\s*["'][^"']*lens\.css["']/i.test(demo)) {
          add('demo-references-css', DEMO_REL, 0, '没有引用 ./lens.css');
        }
        const st = /<style\b[^>]*>/i.exec(demo);
        if (st) add('demo-references-css', DEMO_REL, lineOf(demo, st.index), '不应内联 <style>（样式只来自 lens.css）');
      }

      // 19. demo-no-script：按「外链脚本」的新形态 —— 不许内联脚本，必须外链 ./demo.js 且文件存在
      {
        const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
        let m;
        let externalDemo = false;
        while ((m = re.exec(demo))) {
          const attrs = m[1];
          const body = m[2];
          const src = /src\s*=\s*["']([^"']+)["']/i.exec(attrs);
          const line = lineOf(demo, m.index);
          if (!src) {
            add('demo-no-script', DEMO_REL, line, '内联脚本（<script> 没有 src）—— CSP script-src \'self\' 会拦掉');
            continue;
          }
          if (body.trim()) add('demo-no-script', DEMO_REL, line, '外链 <script> 里还有内联脚本体');
          const ref = src[1].replace(/^\.\//, '');
          if (ref === 'demo.js') externalDemo = true;
          if (!existsSync(join(root, 'dist/css', ref))) {
            add('demo-no-script', DEMO_REL, line, `引用的外部脚本不存在：${src[1]}`);
          }
        }
        if (!externalDemo) add('demo-no-script', DEMO_REL, 0, '没有引用外部脚本 ./demo.js');
      }

      // 20. demo-no-hardcoded-text-color
      {
        const re = /(?<![\w-])color\s*:\s*([^;"'<>]*)/gi;
        let m;
        while ((m = re.exec(demo))) {
          const value = m[1];
          const hre = new RegExp(HEX_RE.source, 'gi');
          let h;
          while ((h = hre.exec(value))) {
            if (insideVar(value, h.index)) continue;
            add('demo-no-hardcoded-text-color', DEMO_REL, lineOf(demo, m.index),
              `文字颜色写死（${h[0]}），应改用 var(--lg-color-text)`);
          }
        }
      }

      // 21. demo-no-hardcoded-color
      {
        const re = new RegExp(COLOR_RE.source, 'gi');
        const hits = [];
        let m;
        while ((m = re.exec(demo))) {
          if (insideVar(demo, m.index)) continue;
          hits.push(m);
        }
        if (hits.length) {
          const uniq = [...new Set(hits.map((h) => h[0]))].slice(0, 5).join(', ');
          add('demo-no-hardcoded-color', DEMO_REL, lineOf(demo, hits[0].index),
            `${hits.length} 处写死的颜色（${uniq}），应改用 var(--lg-*)。示例页是「使用样式」的地方`);
        }
      }
    }
  }

  return findings;
}

/** 把 finding 格式化成 `文件:行号: 说明 [rule:id]`（与旧 verify.mjs 的输出口径一致）。 */
export function formatFinding(f) {
  return f.line ? `${f.file}:${f.line}: ${f.msg} [rule:${f.rule}]` : `${f.file}: ${f.msg} [rule:${f.rule}]`;
}

/** 所有 21 条规则当前是否都还在注册表里（selftest 的覆盖率断言用）。 */
export function listRules() {
  return [...RULES];
}
