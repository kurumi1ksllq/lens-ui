/**
 * 单一源闸门的回归测试。
 *
 * 这里测的是**闸门本身**（它以前比错了对象、还能被一行注释前缀绕过），
 * 以及「两个适配包不许定义样式」这条架构承诺。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PRODUCTS, assertNoLocalStyles, readCoreCss, stripGeneratedHeader, verifyProducts} from '../scripts/lib/single-source.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('packages/css 与 packages/react 的源码里没有任何样式定义', async () => {
  assert.deepEqual(await assertNoLocalStyles(root), []);
});

test('注释头按行数剥离，且不接受把规则藏在头部行里', async () => {
  const {body} = await readCoreCss(root);
  const product = `/* @lens/css —— 生成物 */\n/* 注释头第二行 */\n${body}`;
  assert.equal(stripGeneratedHeader(product, 'fixture'), body);

  // 旧实现用 startsWith('/* @lens/') 逐行过滤 → 这一行会被"洗白"
  const injected = `/* @lens/css —— 生成物 */\n/* 注释头第二行 */\n${body}\n/* @lens/css */ .lg-button{background:hotpink!important}`;
  assert.notEqual(stripGeneratedHeader(injected, 'fixture'), body);

  // 头部行本身带规则也要拒绝
  const smuggledHeader = `/* @lens/css */ .lg-button{background:hotpink!important}\n/* ok */\n${body}`;
  assert.throws(() => stripGeneratedHeader(smuggledHeader, 'fixture'), /注释头含非法内容/);
});

test('两个产物（若已构建）逐字节等于 core 的两份 CSS', async (t) => {
  let built = 0;
  for (const product of PRODUCTS) {
    try {
      await readFile(new URL(`../${product}`, import.meta.url));
      built += 1;
    } catch {
      t.diagnostic(`${product} 不存在（未构建），跳过产物比对`);
    }
  }
  if (built === 0) return;
  assert.deepEqual(await verifyProducts(root, {requireAll: false}), []);
});

test('core CSS 的选择器没被注释截断（焦点环那条 `.lg-stage/* … */` 事故）', async () => {
  const css = await readFile(new URL('../packages/core/components.css', import.meta.url), 'utf8');
  // `.lg-stage` 紧跟注释块 → 浏览器会把它和下一行的 `.lg-stage[data-lg-input=…]`
  // 拼成两层后代组合，单层舞台永不匹配。
  assert.ok(!/\.lg-stage\s*\/\*/.test(css), 'components.css 里出现了被注释截断的选择器');
  assert.ok(css.includes('.lg-stage[data-lg-input=keyboard]'), '键盘焦点环规则丢了');
});
