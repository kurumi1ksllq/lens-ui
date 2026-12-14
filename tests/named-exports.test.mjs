/**
 * 具名导出 / 组件名回归。
 *
 * 这组断言存在的理由：`named.js` 与 `component-catalog.js` 以前是两份手写名单，
 * 键对不上就是运行时 `undefined` —— `<LensDragSurface/>` / `<LensXYSlider/>`
 * 照 README 写就崩。现在名字的唯一源是 catalog 的 `reactName`，这里断言
 * 「catalog 每一项都有同名具名导出，且指向同一个组件」。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as LensReact from '@lens/react';
import {componentCatalog} from '@lens/core';

const components = componentCatalog.filter((entry) => entry.kind === 'component');

test('catalog 里的每个组件都有同名具名导出', () => {
  const missing = components.filter((entry) => typeof LensReact[entry.reactName] !== 'function');
  assert.deepEqual(
    missing.map((entry) => entry.reactName),
    [],
    `缺少具名导出：${missing.map((entry) => entry.reactName).join(', ')}`,
  );
});

test('components 映射的键与 catalog.reactName 完全一致', () => {
  assert.deepEqual(Object.keys(LensReact.components).sort(), components.map((entry) => entry.reactName).sort());
  assert.deepEqual(Object.keys(LensReact.componentNames).sort(), components.map((entry) => entry.reactName).sort());
});

test('reactName 唯一且以 Lens 开头', () => {
  const names = components.map((entry) => entry.reactName);
  assert.equal(new Set(names).size, names.length, 'reactName 不能重复');
  for (const name of names) assert.match(name, /^Lens[A-Z]/, `${name} 不符合 LensXxx 约定`);
});

test('两个历史名字必须可用（README 映射表的唯一用法）', () => {
  assert.equal(typeof LensReact.LensDragSurface, 'function');
  assert.equal(typeof LensReact.LensXYSlider, 'function');
  assert.equal(LensReact.componentNames.LensDragSurface, 'lens');
  assert.equal(LensReact.componentNames.LensXYSlider, 'xy-slider');
});

test('热写能力表只登记真实存在的组件', () => {
  const known = new Set(components.map((entry) => entry.name));
  for (const name of Object.keys(LensReact.OVERRIDES)) {
    assert.ok(known.has(name), `rebuild.js 里登记了不存在的组件：${name}`);
  }
});
