/**
 * 仓库闸门（从 desktop-stack `scripts/verify.mjs` 移植的 21 条规则）在 lens-ui 上的现行结果。
 *
 * 规则清单：`desktop-stack/docs/LENS-UI.md` §7.1（16 行 / 17 个规则名）+ §7.3（4 条演示页规则）。
 * 引擎在 `tests/lib/gate.mjs`；每条规则的反例注入在 `tests/gate.selftest.test.mjs`。
 *
 * 说明：规则本身没有放宽。`KNOWN_DEFECTS` 是「已知缺陷基线」——规则测试按
 * 「命中数 ≤ 已登记缺陷数」断言（没有登记就要求零违规）：
 *   - 新增违规 → 命中数超过登记数 → 红
 *   - 已登记的缺陷被修好 → 命中数下降，测试仍绿（diagnostic 提示把 KNOWN_DEFECTS 改小）
 * 其余 17 条规则要求零命中。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {RULES, runGate, formatFinding} from './lib/gate.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * 已被现有代码触发的真缺陷（规则没有放宽；这是「已知缺陷基线」）。
 * 修好对应缺陷后请把条目删掉 —— 删除后该规则的测试就变回「零违规」。
 */
/**
 * D-01（outline 写死 ×4）/ D-02（@media 块写死色 ×1）/ D-03（d.ts 缺 `--lg-*` 声明 ×27）/
 * D-04（README 行数说法 ×6）已全部修掉（见 `.tmp/lens-review/FIX-4.md`），基线清空。
 * 再出现命中就是新违规 → 对应规则的测试直接红。
 */
const KNOWN_DEFECTS = {};

test('gate：21 条规则注册齐全且无重复', () => {
  assert.equal(RULES.length, 21);
  assert.equal(new Set(RULES).size, 21);
});

for (const rule of RULES) {
  test(`gate/${rule}`, (t) => {
    const findings = runGate(root, {rules: [rule]});
    const known = KNOWN_DEFECTS[rule];
    if (!known) {
      assert.deepEqual(findings, [], `规则 ${rule} 有违规：\n` + findings.map(formatFinding).join('\n'));
      return;
    }
    t.diagnostic(`已登记真缺陷 ${known.note}`);
    // 只允许「不超过已登记的缺陷数」：新增违规 → 命中数超过登记数 → 红。
    // 已登记的缺陷被修好时命中数会下降（测试仍绿），届时请把 KNOWN_DEFECTS 里的数字改小/删掉条目。
    assert.ok(
      findings.length <= known.count,
      `规则 ${rule} 新增了违规：登记 ${known.count} 处，实际 ${findings.length} 处。\n` +
        findings.map(formatFinding).join('\n'),
    );
    if (findings.length < known.count) {
      t.diagnostic(`已登记缺陷从 ${known.count} 处降到 ${findings.length} 处 —— 修好了就把 KNOWN_DEFECTS 里的数字改掉`);
    }
  });
}

test('gate：全量运行时不允许任何规则命中（已知缺陷基线已清空）', () => {
  const findings = runGate(root);
  const hitRules = [...new Set(findings.map((f) => f.rule))].sort();
  for (const r of hitRules) assert.ok(KNOWN_DEFECTS[r], `未登记的规则命中了：${r}`);
  const total = Object.values(KNOWN_DEFECTS).reduce((n, v) => n + v.count, 0);
  assert.ok(findings.length <= total, `总命中 ${findings.length} 超过已登记上限 ${total}`);
});

test('gate：formatFinding 输出 文件:行: 说明 [rule:id] 的稳定格式', () => {
  // 仓库已零违规，这里用合成 finding 验证格式（不再依赖"仓库里恰好有违规"）。
  const line = formatFinding({
    rule: 'outline-color-not-hardcoded',
    file: 'packages/core/components.css',
    line: 12,
    msg: 'outline 颜色写死（#49709b75）',
  });
  assert.match(line, /^packages\/core\/components\.css:12: .+ \[rule:outline-color-not-hardcoded\]$/);
});
