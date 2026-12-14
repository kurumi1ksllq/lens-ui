/**
 * 单一源校验（release 闸门）。
 *
 * 之前这里比的是「两个产物」—— 而两个产物都由同一段代码从 core 拼出，
 * 等于自己比自己：css 包偷偷定义样式、或者往产物里塞一行带 `/* @lens∕`
 * 前缀的规则，都能通过。现在改成比**源**：
 *
 *   1. `readCoreCss()`        —— 唯一期望值 = core 的 tokens.css + components.css
 *   2. `stripGeneratedHeader()` —— 只按**行数**剥掉生成器的注释头（不按前缀匹配）
 *   3. `verifyProducts()`     —— 每个产物都逐字节等于上面的期望值
 *   4. `assertNoLocalStyles()` —— 两个适配包（css / react）的源码里
 *                                既不许有 CSS 声明块，也不许运行时注入样式表
 */
import {readFile, readdir} from 'node:fs/promises';
import {join, relative, resolve} from 'node:path';

/** 生成器写的注释头固定 2 行。 */
export const HEADER_LINES = 2;

/** 产物相对仓库根的路径。 */
export const PRODUCTS = ['dist/css/lens.css', 'dist/react/styles.css'];

/** 读 core 的两份样式，算出唯一期望值。 */
export async function readCoreCss(root) {
  const core = resolve(root, 'packages/core');
  const tokens = await readFile(resolve(core, 'tokens.css'), 'utf8');
  const components = await readFile(resolve(core, 'components.css'), 'utf8');
  // 期望值 = 一个空行 + tokens + 空行 + components（注释头之外的全部内容）
  const body = ['', tokens, '', components].join('\n');
  return {tokens, components, body};
}

/**
 * 剥掉生成器注释头。
 *
 * 关键：按**行数**剥，且只接受真正的注释行。任何把规则塞进头部行的写法
 * （`/* @lens/css *∕ .lg-button{…}`）都会在这里被判定为非法，而不是被静默丢弃。
 */
export function stripGeneratedHeader(text, label) {
  const lines = text.split('\n');
  if (lines.length < HEADER_LINES) {
    throw new Error(`${label}：产物行数少于注释头 ${HEADER_LINES} 行，无法校验`);
  }
  const head = lines.slice(0, HEADER_LINES);
  const bad = head.find((line) => {
    const trimmed = line.trim();
    // 头部行必须是一条完整的注释：/* … */，且不含声明块
    return !trimmed.startsWith('/*') || !trimmed.endsWith('*/') || trimmed.includes('{');
  });
  if (bad) throw new Error(`${label}：注释头含非法内容 ${JSON.stringify(bad)}（样式只能来自 core）`);
  return lines.slice(HEADER_LINES).join('\n');
}

/** 找出第一个差异，给出可复现的上下文。 */
export function firstDifference(expected, actual) {
  const length = Math.min(expected.length, actual.length);
  let index = 0;
  while (index < length && expected[index] === actual[index]) index += 1;
  const context = (text) => JSON.stringify(text.slice(Math.max(0, index - 60), index + 80));
  const line = expected.slice(0, index).split('\n').length;
  return {index, line, expected: context(expected), actual: context(actual)};
}

/**
 * 校验产物。
 *
 * @param {string} root 仓库根
 * @param {{requireAll?: boolean, products?: string[]}} [options]
 */
export async function verifyProducts(root, {requireAll = false, products = PRODUCTS} = {}) {
  const {body} = await readCoreCss(root);
  const problems = [];

  for (const product of products) {
    const path = resolve(root, product);
    let text;
    try {
      text = await readFile(path, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' && !requireAll) {
        console.log(`· ${product} 不存在，跳过（先跑 build-css / build-react）`);
        continue;
      }
      problems.push(`${product}：读取失败（${error.message}）`);
      continue;
    }
    let stripped;
    try {
      stripped = stripGeneratedHeader(text, product);
    } catch (error) {
      problems.push(error.message);
      continue;
    }
    if (stripped !== body) {
      const diff = firstDifference(body, stripped);
      problems.push(
        `${product} 与 core 源头不一致（第 ${diff.line} 行，偏移 ${diff.index}）\n` +
          `    源: ${diff.expected}\n` +
          `    产物: ${diff.actual}`,
      );
    } else {
      console.log(`✓ ${product} 逐字节等于 packages/core/{tokens,components}.css`);
    }
  }

  return problems;
}

const COMMENT = /\/\*[\s\S]*?\*\//g;
const IMPORT_STATEMENT = /@import\b[^;]*;/g;

/** 适配包里出现这些模式，就说明它在运行时造样式表。 */
const STYLE_INJECTION = [
  {pattern: /createElement\(\s*['"]style['"]/, hint: '运行时创建 <style> 元素'},
  {pattern: /new\s+CSSStyleSheet\b/, hint: '构造 CSSStyleSheet'},
  {pattern: /adoptedStyleSheets/, hint: '写入 adoptedStyleSheets'},
  {pattern: /\.insertRule\s*\(/, hint: '调用 insertRule'},
  {pattern: /\.replaceSync\s*\(/, hint: '调用 replaceSync'},
];

async function* walk(directory) {
  let entries;
  try {
    entries = await readdir(directory, {withFileTypes: true});
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

/**
 * 适配包源码不许包含任何样式定义。
 *
 * `.css`：只允许注释与 `@import`。
 * `.js`：不允许运行时造样式表（`document.head.append(<style>)` 一类）。
 */
export async function assertNoLocalStyles(root) {
  const problems = [];
  for (const dir of ['packages/css/src', 'packages/react/src']) {
    for await (const file of walk(resolve(root, dir))) {
      const rel = relative(root, file).replaceAll('\\', '/');
      const source = await readFile(file, 'utf8');
      if (file.endsWith('.css')) {
        const rest = source.replace(COMMENT, '').replace(IMPORT_STATEMENT, '').trim();
        if (rest) problems.push(`${rel} 含声明块：${JSON.stringify(rest.slice(0, 140))}`);
      } else if (/\.(?:js|jsx|mjs|cjs)$/.test(file)) {
        for (const {pattern, hint} of STYLE_INJECTION) {
          if (pattern.test(source)) problems.push(`${rel} 含 ${hint}（${pattern}）`);
        }
      }
    }
  }
  return problems;
}

/** 跑完整闸门：源码 lint + 产物比对。返回问题列表（空 = 通过）。 */
export async function runSingleSourceGate(root, options) {
  const problems = [...(await assertNoLocalStyles(root)), ...(await verifyProducts(root, options))];
  if (problems.length) {
    console.error('\n✗ 单一源被破坏 —— 样式只能来自 packages/core');
    for (const problem of problems) console.error(`  - ${problem}`);
  } else {
    console.log('✓ 单一源校验通过（源无本地样式 + 产物逐字节等于 core）');
  }
  return problems;
}
