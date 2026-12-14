/**
 * 闸门的反例自测：逐条注入违规，确认**每一条规则**真的会红，且报错行号指得准。
 *
 * 做法照 desktop-stack 的 `verify.selftest.mjs`：每个用例把 lens-ui 复制到一个全新的临时目录，
 * 注入一处违规，然后对该目录跑 `runGate(dir, {rules:[期望的规则]})`。仓库本身不会被改动。
 *
 * 三条断言：
 *   1. 结果里必须出现 `rule === 期望的规则 id` 且 `msg` 含期望文本的条目
 *   2. 若用例给了 marker，报出的 `file:line` 那一行必须**真的包含 marker**（抓行号算错）
 *   3. 覆盖率：21 条规则每一条都至少有一个注入用例（缺一条就 FAIL）
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {RULES, runGate, formatFinding} from './lib/gate.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['node_modules', '.git']);
// 前缀带 pid：同时有两个 `pnpm test` 在跑（例如复验与开发并行）时，退出清理
// 只能清自己的临时目录，否则会把另一个进程正在用的副本删掉（ENOENT 竞态）。
const PREFIX = `lens-gate-${process.pid}-`;

const tempDirs = new Set();
function removeTemp(dir) {
  tempDirs.delete(dir);
  try {
    rmSync(dir, {recursive: true, force: true});
  } catch {}
}
function cleanupAll() {
  for (const d of [...tempDirs]) removeTemp(d);
  try {
    for (const name of readdirSync(tmpdir())) {
      if (!name.startsWith(PREFIX)) continue;
      try {
        rmSync(join(tmpdir(), name), {recursive: true, force: true});
      } catch {}
    }
  } catch {}
}
process.on('exit', cleanupAll);

/** 把仓库复制到临时目录（跳过 node_modules / .git）。 */
function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), PREFIX));
  tempDirs.add(dir);
  cpSync(root, dir, {recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop())});
  return dir;
}

const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const write = (dir, rel, text) => writeFileSync(join(dir, rel), text);
const patch = (dir, rel, from, to) => {
  const before = read(dir, rel);
  if (!before.includes(from)) throw new Error(`${rel} 里找不到注入锚点：${from.slice(0, 60)}`);
  write(dir, rel, before.replace(from, to));
};
const append = (dir, rel, text) => write(dir, rel, read(dir, rel) + text);

// 注入用的字符串要拼接出来：直接写死的话，本文件自己会被 no-local-paths 命中
const drive = (letter) => letter + ':' + '\\';
const LEAK_LOCAL = drive('D') + 'Documents' + '\\' + 'gate' + '_PWNEDPATH';
const LEAK_WORD = 'default' + '-workspace';

const CSS = 'packages/core/components.css';
const CATALOG_CSS = 'packages/core/catalog.css';
const TOKENS_CSS = 'packages/core/tokens.css';
const SHOWCASE_CSS = 'packages/core/showcase.css';
const RECORDS_CSS = 'packages/core/showcase-records.css';
const README = 'README.md';
const DEMO = 'dist/css/demo.html';
const DTS = 'packages/core/index.d.ts';

/**
 * 每个用例：rule = 期望命中的规则 id；expect = finding.msg 必须包含的片段；
 * marker = 报出的那一行必须包含的字符串（null = 文件级条目，跳过行号断言）；
 * invert = 反向用例（这条规则**不该**被触发，expect 是「不该出现」的片段）。
 */
const CASES = [
  // ---------------- 1. no-transition-all
  {
    rule: 'no-transition-all',
    name: 'transition: all',
    expect: '不应使用 transition',
    marker: 'transition:all',
    apply: (d) => append(d, CSS, '\n.gate-x{transition:all .2s}\n'),
  },
  {
    rule: 'no-transition-all',
    name: 'transition-property: all',
    expect: '不应使用 transition',
    marker: 'transition-property:all',
    apply: (d) => append(d, CSS, '\n.gate-y{transition-property:all}\n'),
  },

  // ---------------- 2. css-braces-balanced
  {
    rule: 'css-braces-balanced',
    name: '多余的 }',
    expect: '多余的 }',
    marker: '}',
    apply: (d) => append(d, CATALOG_CSS, '\n}\n'),
  },
  {
    rule: 'css-braces-balanced',
    name: '{ 没有闭合',
    expect: '{ 没有闭合',
    marker: '{',
    apply: (d) => append(d, TOKENS_CSS, '\n.gate-x{color:red\n'),
  },

  // ---------------- 3. css-known-properties
  {
    rule: 'css-known-properties',
    name: '属性拼写错误（backdrop-filtr）',
    expect: '未知属性 backdrop-filtr',
    marker: 'backdrop-filtr',
    apply: (d) => append(d, CSS, '\n.gate-x{backdrop-filtr:blur(2px)}\n'),
  },
  {
    rule: 'css-known-properties',
    name: '块的最后一条声明（无分号）也要被检查',
    expect: '未知属性 backdrop-filtr',
    marker: 'backdrop-filtr',
    apply: (d) => append(d, CSS, '\n.gate-x{padding:0;backdrop-filtr:blur(2px)}'),
  },
  {
    rule: 'css-known-properties',
    name: '选择器里的 input:focus 不能被当成未知属性（不该误报）',
    expect: '未知属性',
    marker: null,
    invert: true,
    apply: (d) => append(d, CSS, '\n.gate-x input:focus{color:inherit}\n'),
  },

  // ---------------- 4. no-svg-filter-url
  {
    rule: 'no-svg-filter-url',
    name: 'url(#f) 的 SVG filter 引用',
    expect: '不应使用 url(#',
    marker: 'url(#f)',
    apply: (d) => append(d, CSS, '\n.gate-x{filter:url(#f)}\n'),
  },

  // ---------------- 5. outline-color-not-hardcoded
  {
    rule: 'outline-color-not-hardcoded',
    name: 'outline 写死 hex 颜色',
    expect: 'outline 颜色写死',
    marker: '#3e3e3e',
    apply: (d) => append(d, CSS, '\n.gate-x{outline:2px solid #3e3e3e}\n'),
  },
  {
    rule: 'outline-color-not-hardcoded',
    name: 'outline-color 写死 hex 颜色',
    expect: 'outline 颜色写死',
    marker: '#3e3e3e',
    apply: (d) => append(d, CSS, '\n.gate-x{outline-color:#3e3e3e}\n'),
  },
  {
    rule: 'outline-color-not-hardcoded',
    name: 'var(--x, #fallback) 的回退值不算写死（不该误报）',
    expect: 'outline 颜色写死',
    marker: null,
    invert: true,
    apply: (d) => append(d, CSS, '\n.gate-x{outline-color:var(--lg-color-focus,#52bb83)}\n'),
  },

  // ---------------- 6. theme-block-no-hardcoded-color
  {
    rule: 'theme-block-no-hardcoded-color',
    name: '@media 块里写死颜色，行号必须准确',
    expect: '块里出现写死的颜色',
    marker: '#333333',
    apply: (d) => append(d, SHOWCASE_CSS, '\n@media (prefers-color-scheme: dark){.gate-x{border-color:#333333}}\n'),
  },
  {
    rule: 'theme-block-no-hardcoded-color',
    name: '.dark 块里写死颜色',
    expect: '块里出现写死的颜色',
    marker: '#444444',
    apply: (d) => append(d, SHOWCASE_CSS, '\n.dark .gate-x{color:#444444}\n'),
  },
  {
    rule: 'theme-block-no-hardcoded-color',
    name: '@media 块里的自定义属性定义是合法的（不该误报）',
    expect: '块里出现写死的颜色',
    marker: null,
    invert: true,
    apply: (d) => append(d, SHOWCASE_CSS, '\n@media (max-width:1px){.gate-x{--gate-c:#123456}}\n'),
  },

  // ---------------- 7. required-css-vars
  {
    rule: 'required-css-vars',
    name: '必需变量缺失（--lg-color-focus 被改名）',
    expect: '缺少必需变量 --lg-color-focus',
    marker: null,
    apply: (d) => write(d, TOKENS_CSS, read(d, TOKENS_CSS).replaceAll('--lg-color-focus:', '--lg-color-focu:')),
  },
  {
    rule: 'required-css-vars',
    name: '引用了未声明的 --lg-* 变量',
    expect: '引用了未声明的变量 --lg-does-not-exist',
    marker: '--lg-does-not-exist',
    apply: (d) => append(d, CSS, '\n.gate-x{color:var(--lg-does-not-exist)}\n'),
  },
  {
    rule: 'required-css-vars',
    name: 'index.d.ts 声明了 core CSS 里没有的变量',
    expect: '声明了未在 core CSS 定义的变量 --lg-ghost-var',
    marker: '--lg-ghost-var',
    apply: (d) => append(d, DTS, "\nexport type _GateGhost = '--lg-ghost-var';\n"),
  },
  {
    rule: 'required-css-vars',
    name: 'CSS 里新增了 index.d.ts 没声明的变量（双向零差集）',
    expect: 'index.d.ts 未声明 CSS 变量 --lg-brand-new',
    marker: null,
    apply: (d) => append(d, CSS, '\n.gate-x{--lg-brand-new:1px}\n'),
  },
  {
    rule: 'required-css-vars',
    name: '运行时注入的变量在白名单里（不该误报）',
    expect: '未声明的变量 --jelly-matrix',
    marker: null,
    invert: true,
    apply: (d) => append(d, CSS, '\n.gate-x{background:var(--jelly-matrix)}\n'),
  },

  // ---------------- 8. required-files
  {
    rule: 'required-files',
    name: '必需文件缺失（component-catalog.js）',
    expect: '缺失',
    marker: null,
    apply: (d) => rmSync(join(d, 'packages/core/component-catalog.js')),
  },

  // ---------------- 9. repo-only-files
  {
    rule: 'repo-only-files',
    name: '源码仓库里缺 repo-only 资产（preview/dist.html）',
    expect: '源码仓库里缺失',
    marker: null,
    apply: (d) => rmSync(join(d, 'preview/dist.html')),
  },

  // ---------------- 10. no-local-paths
  {
    rule: 'no-local-paths',
    name: '泄漏本机绝对路径',
    expect: '疑似本机绝对路径',
    marker: 'PWNEDPATH',
    apply: (d) => append(d, README, '\n本机路径：' + LEAK_LOCAL + '\n'),
  },
  {
    rule: 'no-local-paths',
    name: '泄漏本机路径片段（LEAK_WORD）',
    expect: '泄漏本机路径片段',
    marker: LEAK_WORD,
    apply: (d) => append(d, README, '\n' + LEAK_WORD + '\n'),
  },

  // ---------------- 11. readme-no-line-counts
  {
    rule: 'readme-no-line-counts',
    name: 'README 写死行数',
    expect: '行数声明',
    marker: '321 行',
    apply: (d) => append(d, README, '\n这个文件 321 行。\n'),
  },

  // ---------------- 12. readme-image-exists
  {
    rule: 'readme-image-exists',
    name: 'README 图片不存在',
    expect: '图片不存在',
    marker: 'docs/missing.png',
    apply: (d) => append(d, README, '\n![x](docs/missing.png)\n'),
  },

  // ---------------- 13. readme-image-shipped
  {
    rule: 'readme-image-shipped',
    name: 'README 相对图片不在 package.json 的 files 里',
    expect: '不在 package.json 的 files 里',
    marker: 'docs/gate-pic.png',
    apply: (d) => {
      const pkg = JSON.parse(read(d, 'package.json'));
      pkg.files = ['scripts'];
      write(d, 'package.json', JSON.stringify(pkg, null, 2) + '\n');
      mkdirSync(join(d, 'docs'), {recursive: true});
      writeFileSync(join(d, 'docs/gate-pic.png'), Buffer.alloc(16));
      append(d, README, '\n![y](docs/gate-pic.png)\n');
    },
  },

  // ---------------- 14. license-consistency
  {
    rule: 'license-consistency',
    name: '子包 license 与其它包不一致（GPL-2.0 vs MIT）',
    expect: 'license 为 GPL-2.0',
    marker: 'GPL-2.0',
    apply: (d) => patch(d, 'packages/css/package.json', '"license": "MIT"', '"license": "GPL-2.0"'),
  },
  {
    rule: 'license-consistency',
    name: 'LICENSE 首行与 package.json 声明不一致',
    expect: 'LICENSE 首行是',
    marker: 'GNU GENERAL PUBLIC LICENSE',
    apply: (d) => write(d, 'LICENSE', 'GNU GENERAL PUBLIC LICENSE\nVersion 2, June 1991\n'),
  },

  // ---------------- 15. scripts-files-consistency
  {
    rule: 'scripts-files-consistency',
    name: 'scripts 指向不存在的文件',
    expect: '指向不存在的',
    marker: 'no-such-build.mjs',
    apply: (d) => patch(d, 'package.json', '"node scripts/build-css.mjs"', '"node scripts/no-such-build.mjs"'),
  },
  {
    rule: 'scripts-files-consistency',
    name: '发布包 exports 目标不在 files 里',
    expect: '不在 files 里',
    marker: null,
    apply: (d) => {
      const p = 'dist/css/package.json';
      const j = JSON.parse(read(d, p));
      j.files = ['lens.js'];
      write(d, p, JSON.stringify(j, null, 2) + '\n');
    },
  },

  // ---------------- 16. no-shell-string-exec
  {
    rule: 'no-shell-string-exec',
    name: '脚本里用了 execSync',
    expect: '用了 execSync',
    marker: 'execSync',
    apply: (d) => write(d, 'scripts/_gate_probe.mjs', "import {execSync} from 'node:child_process';\nexecSync('x');\n"),
  },
  {
    rule: 'no-shell-string-exec',
    name: '脚本里显式开了 shell: true',
    expect: '显式开启了 shell 选项',
    marker: 'shell: true',
    apply: (d) => write(d, 'scripts/_gate_probe2.mjs', "import {spawnSync} from 'node:child_process';\nspawnSync('x', [], {shell: true});\n"),
  },

  // ---------------- 17. readme-single-electron-version
  {
    rule: 'readme-single-electron-version',
    name: 'README 里出现第二个 Electron 版本',
    expect: '与选型口径',
    marker: 'Electron 99.9.9',
    apply: (d) => {
      const cur = read(d, README);
      const has = /Electron\s+(\d+\.\d+\.\d+)/.exec(cur);
      const lines = has
        ? '\n在 Electron 99.9.9 中实测过。\n'
        : '\n在 Electron 45.7.0 中实测过。\n在 Electron 99.9.9 中实测过。\n';
      append(d, README, lines);
    },
  },
  {
    rule: 'readme-single-electron-version',
    name: '标了「当时为」的历史实测版本不算漂移（不该误报）',
    expect: '与选型口径',
    marker: null,
    invert: true,
    apply: (d) => append(d, README, '\n> 当时为 Electron 45.3.2，实测通过。\n'),
  },

  // ---------------- 18. demo-references-css
  {
    rule: 'demo-references-css',
    name: 'demo 没有引用 ./lens.css',
    expect: '没有引用 ./lens.css',
    marker: null,
    apply: (d) => patch(d, DEMO, 'href="./lens.css"', 'href="./gate-x.css"'),
  },
  {
    rule: 'demo-references-css',
    name: 'demo 内联 <style>',
    expect: '不应内联 <style>',
    marker: '<style>',
    apply: (d) => append(d, DEMO, '\n<style>.gate-x{color:red}</style>\n'),
  },

  // ---------------- 19. demo-no-script（外链脚本新形态）
  {
    rule: 'demo-no-script',
    name: 'demo 出现内联脚本（无 src）',
    expect: '内联脚本',
    marker: '<script>1</script>',
    apply: (d) => append(d, DEMO, '\n<script>1</script>\n'),
  },
  {
    rule: 'demo-no-script',
    name: 'demo 的外链脚本指向不存在的文件',
    expect: '引用的外部脚本不存在',
    marker: 'gate-missing.js',
    apply: (d) => patch(d, DEMO, 'src="./demo.js"', 'src="./gate-missing.js"'),
  },
  {
    rule: 'demo-no-script',
    name: 'demo 引用了 ./demo.js 但文件被删',
    expect: '引用的外部脚本不存在',
    marker: 'demo.js',
    apply: (d) => rmSync(join(d, 'dist/css/demo.js')),
  },

  // ---------------- 20. demo-no-hardcoded-text-color
  {
    rule: 'demo-no-hardcoded-text-color',
    name: 'demo 文字色写死为 hex',
    expect: '文字颜色写死',
    marker: '#3e3e3e',
    apply: (d) => append(d, DEMO, '\n<div style="color: #3e3e3e">x</div>\n'),
  },

  // ---------------- 21. demo-no-hardcoded-color
  {
    rule: 'demo-no-hardcoded-color',
    name: 'demo 在 box-shadow 里写死 rgba',
    expect: '处写死的颜色',
    marker: 'rgba(0,0,0,.3)',
    apply: (d) => append(d, DEMO, '\n<div style="box-shadow:0 0 6px rgba(0,0,0,.3)">x</div>\n'),
  },
  {
    rule: 'demo-no-hardcoded-color',
    name: 'demo 写死 hsl() 颜色',
    expect: '处写死的颜色',
    marker: 'hsl(0, 0%, 100%)',
    apply: (d) => append(d, DEMO, '\n<div style="background:hsl(0, 0%, 100%)">x</div>\n'),
  },
  {
    rule: 'demo-no-hardcoded-color',
    name: 'var() 的回退值不算写死颜色（不该误报）',
    expect: '处写死的颜色',
    marker: null,
    invert: true,
    apply: (d) => append(d, DEMO, '\n<div style="color:var(--lg-color-text, #000)">x</div>\n'),
  },
];

// ---------------------------------------------------------------- 基线
test('selftest/基线：未注入时，临时副本与真实仓库的闸门结果一致', () => {
  const dir = copyRepo();
  try {
    assert.deepEqual(runGate(dir), runGate(root));
  } finally {
    removeTemp(dir);
  }
});

// ---------------------------------------------------------------- 覆盖率
test('selftest/覆盖率：21 条规则每一条都至少有一个注入用例', () => {
  const covered = new Set(CASES.filter((c) => !c.invert).map((c) => c.rule));
  const uncovered = RULES.filter((r) => !covered.has(r));
  assert.deepEqual(uncovered, [], `没有反例用例的规则：${uncovered.join(', ')}`);
});

// ---------------------------------------------------------------- 逐个用例
//
// 注意：仓库当前已经有 4 条规则命中「已登记的真缺陷」（见 gate.test.mjs 的 KNOWN_DEFECTS）。
// 所以每个用例先对未注入的副本取一次基线，再注入、再取一次，只看**注入后新增的** finding。
const key = (f) => `${f.rule}|${f.file}|${f.line}|${f.msg}`;

for (const c of CASES) {
  test(`selftest/${c.rule}：${c.name}`, () => {
    const dir = copyRepo();
    try {
      const before = runGate(dir, {rules: [c.rule]});
      c.apply(dir);
      const after = runGate(dir, {rules: [c.rule]});
      const beforeKeys = new Set(before.map(key));
      const added = after.filter((f) => !beforeKeys.has(key(f)));
      const hits = added.filter((f) => f.rule === c.rule && f.msg.includes(c.expect));

      if (c.invert) {
        assert.equal(hits.length, 0, `不该命中却命中了：${hits.map(formatFinding).join(' | ')}`);
        return;
      }

      assert.ok(
        hits.length > 0,
        `期望新增 [rule:${c.rule}] 且含「${c.expect}」的 finding，实际新增：\n${added.map(formatFinding).join('\n') || '(无)'}`,
      );

      if (c.marker) {
        const hit = hits.find((h) => {
          if (!h.line) return false;
          const lines = readFileSync(join(dir, h.file), 'utf8').split('\n');
          return (lines[h.line - 1] ?? '').includes(c.marker);
        });
        assert.ok(
          hit,
          `没有任何一条命中的报错行包含 marker「${c.marker}」：\n${hits.map(formatFinding).join('\n')}`,
        );
      }
    } finally {
      removeTemp(dir);
    }
  });
}
