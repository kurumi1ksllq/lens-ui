/**
 * `@lens/css` 的 data-* 映射覆盖率。
 *
 * 为什么需要：漏掉一个 `READERS` 条目时，`pnpm build` 通过、`pnpm test` 全绿，
 * 浏览器里只打印一条 `[@lens/css] 未知组件：rating`，占位元素原样留在 DOM ——
 * 完全静默。这条断言把「漏映射」变成红色测试。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {componentCatalog} from '@lens/core';
import {READERS} from '@lens/css';

const components = componentCatalog.filter((entry) => entry.kind === 'component');

test('catalog 里的每个组件都有 data-* reader', () => {
  const missing = components.filter((entry) => typeof READERS[entry.name] !== 'function');
  assert.deepEqual(
    missing.map((entry) => entry.name),
    [],
    `@lens/css 缺少 READERS 映射：${missing.map((entry) => entry.name).join(', ')}`,
  );
});

test('READERS 里没有 catalog 之外的多余条目', () => {
  const known = new Set(components.map((entry) => entry.name));
  const extra = Object.keys(READERS).filter((name) => !known.has(name));
  assert.deepEqual(extra, [], `READERS 有 catalog 里不存在的组件：${extra.join(', ')}`);
});
