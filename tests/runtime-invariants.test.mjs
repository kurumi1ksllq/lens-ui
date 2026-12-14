/**
 * t11 新增能力的回归测试（node --test，无 DOM 依赖）。
 *
 * 覆盖：
 *   - M-23：非法数值不得进入弹簧/矩阵（clamp / requireFinite / jellyMatrix / Spring）
 *   - C3：GPU 槽位淘汰策略（viewport / insertion / 自定义比较器）
 *   - L-05：structuralKey 遇循环引用不再静默返回空 key
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {Spring, clamp, jellyMatrix, requireFinite, togglePose} from '../packages/core/internal/jelly-physics.js';
import {ContextBudget} from '../packages/core/internal/context-budget.js';
import {structuralKey} from '../packages/react/src/core.js';

test('M-23：clamp 对 NaN/Infinity 返回有限值', () => {
  assert.equal(clamp(Number.NaN, 0, 1), 0);
  assert.equal(clamp(Number.POSITIVE_INFINITY, -5, 5), 5);
  assert.equal(clamp(Number.NEGATIVE_INFINITY, -5, 5), -5);
  assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.ok(Number.isFinite(clamp(Number.NaN, Number.NaN, 1)));
});

test('M-23：jellyMatrix 永不产出 NaN（NaN 输入降级为无变形）', () => {
  for (const [stretch, angle, lift] of [[Number.NaN, 0, 1], [0, Number.NaN, 1], [0, 0, Number.NaN], [Number.NaN, Number.NaN, Number.NaN]]) {
    const matrix = jellyMatrix(stretch, angle, lift);
    assert.equal(matrix.length, 4);
    assert.ok(matrix.every(Number.isFinite), `matrix(${matrix}) 含非有限值`);
  }
  assert.deepEqual(jellyMatrix(0, 0, 1), [1, 0, 0, 1]);
});

test('M-23：Spring.step / snap 对非法输入不污染 value', () => {
  const spring = new Spring(2);
  spring.target = 5;
  assert.ok(Number.isFinite(spring.step(Number.NaN)));
  spring.step(1 / 60, Number.NaN, 20);
  assert.ok(Number.isFinite(spring.value) && Number.isFinite(spring.velocity));
  spring.snap(Number.NaN);
  assert.equal(spring.value, 5);
});

test('M-23：requireFinite 拦截非法值并只告警一次', () => {
  assert.equal(requireFinite(3, 'unit-test'), true);
  assert.equal(requireFinite(Number.NaN, 'unit-test'), false);
  assert.equal(requireFinite(Number.POSITIVE_INFINITY, 'unit-test'), false);
});

test('M-23：togglePose 对 NaN 也给有限结果', () => {
  const pose = togglePose(Number.NaN, 22, 30, Number.NaN, Number.NaN);
  assert.ok(Number.isFinite(pose.x) && Number.isFinite(pose.scaleX) && Number.isFinite(pose.scaleY));
});

/** 造一个只实现 priority() 的假 client。 */
function client(rank, name) {
  const calls = [];
  return {
    name,
    calls,
    // ContextBudget.add() 会包一层 entry（带 active/denied），测试必须拿返回的那个
    spec: {priority: () => rank, activate: () => calls.push('activate'), suspend: () => calls.push('suspend')},
    entry: null,
  };
}

test('C3：默认（viewport）按 priority 降序发牌', () => {
  const budget = new ContextBudget(2);
  const a = client(1, 'a'), b = client(3, 'b'), c = client(2, 'c');
  for (const item of [a, b, c]) item.entry = budget.add(item.spec);
  budget.update();
  assert.equal(a.entry.active, false);
  assert.equal(b.entry.active, true);
  assert.equal(c.entry.active, true);
});

test("C3：eviction='insertion' 保持注册顺序（先到先得）", () => {
  const budget = new ContextBudget(2);
  const a = client(1, 'a'), b = client(3, 'b'), c = client(2, 'c');
  for (const item of [a, b, c]) item.entry = budget.add(item.spec);
  budget.update('insertion');
  assert.equal(a.entry.active, true, '先注册的 a 应该拿到槽位');
  assert.equal(b.entry.active, true);
  assert.equal(c.entry.active, false);
});

test('C3：自定义比较器生效；抛错时回退到 viewport', () => {
  const budget = new ContextBudget(1);
  const a = client(1, 'a'), b = client(3, 'b');
  a.entry = budget.add(a.spec); b.entry = budget.add(b.spec);
  budget.update((x, y) => 0); // 稳定排序 → 保持插入顺序
  assert.equal(a.entry.active, true);
  assert.equal(b.entry.active, false);

  const broken = new ContextBudget(1);
  const c = client(1, 'c'), d = client(3, 'd');
  c.entry = broken.add(c.spec); d.entry = broken.add(d.spec);
  broken.update(() => { throw new Error('bad comparator'); });
  assert.equal(d.entry.active, true, '回退到 viewport：priority 更高的 d 拿槽位');
});

test('C3：不可见的 client（priority 非有限）不参与发牌', () => {
  const budget = new ContextBudget(2);
  const hidden = client(Number.NEGATIVE_INFINITY, 'hidden'), shown = client(2, 'shown');
  hidden.entry = budget.add(hidden.spec); shown.entry = budget.add(shown.spec);
  budget.update();
  assert.equal(hidden.entry.active, false);
  assert.equal(shown.entry.active, true);
});

test('L-05：structuralKey 遇循环引用返回哨兵并告警一次', () => {
  const circular = {name: 'x'};
  circular.self = circular;
  const warnings = [];
  const raw = console.warn;
  console.warn = (...args) => warnings.push(String(args[0]));
  const first = structuralKey(circular);
  const second = structuralKey(circular);
  console.warn = raw;
  assert.equal(first, '__lens_unserializable__');
  assert.equal(second, '__lens_unserializable__');
  assert.equal(warnings.length, 1, '同一条告警只打印一次');
  assert.match(warnings[0], /structuralKey/);
  // 正常值不受影响
  assert.equal(structuralKey({a: 1}), '{"a":1}');
});
