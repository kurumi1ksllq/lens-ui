/**
 * 每个组件「哪些 prop 能热写」的能力表。
 *
 * **唯一规则**：一个 prop 只有在「本组件 + sync.js 真有对应写入」时才会登记为
 * 热写；没登记的 prop 一律进 rebuildKey，靠销毁重建生效。
 *
 * 为什么改成按组件登记：以前是一张全局 `HOT` 表，对所有 18 个组件都声称"能直写
 * DOM"。实际只有 slider 有 `input[type=range]`，`min/max/step` 对 stepper /
 * progress / xy-slider 全被烘进构造期闭包；`disabled` 对 12 个非表单根元素
 * 完全无效；`dismissLabel/onLabel/offLabel/xLabel/yLabel` 连一行写入代码都没有。
 * 于是这些 prop 改了既不重建、也不生效 —— 静默死掉。
 *
 * 现在的失败模式是**可见的**：要么重建（丢一次弹簧/焦点），要么 sync 告警
 * （见 sync.js 的 "live prop 没有写入实现" 通道）。
 */
import {structuralKey} from './core.js';

/**
 * 所有组件共有的热写能力（sync.js 里逐个实现）。
 *
 * 注意 `value`/`checked`/`pressed`：组件没有 setter 时它们本来就没意义，
 * sync 会跳过；有 setter 的组件就能真受控。
 */
const COMMON_LIVE = [
  'label',
  'title',
  'description',
  'placeholder',
  'caption',
  'value',
  'checked',
  'pressed',
  'disabled',
  'motion',
  'className',
  'style',
];

/**
 * 只有特定组件才具备的热写能力 —— 逐条对应 sync.js 里的一行写入。
 *
 *   slider      原生 input[type=range]，min/max/step 直接改属性
 *   button      variant/sound 写 dataset
 *   drop-select setVariant / setValue
 *   xy-slider   setVariant / setValue
 *   progress    setCompletionColor / setMotion
 *   notification dismissLabel 写关闭按钮的 aria-label
 */
const COMPONENT_LIVE = {
  slider: ['min', 'max', 'step'],
  button: ['variant', 'sound'],
  'drop-select': ['variant'],
  'xy-slider': ['variant'],
  progress: ['completionColor'],
  notification: ['dismissLabel'],
};

/** 事件与内部字段，不参与结构性签名（也不会被 sync 写）。 */
const IGNORED = new Set([
  'children',
  'apiRef',
  'onChange',
  'onPress',
  'onAction',
  'onDismiss',
  'onComplete',
  'onCommit',
  'ref',
  'key',
]);

/** 某组件能热写的全部 prop。 */
export function liveProps(name) {
  return new Set([...COMMON_LIVE, ...(COMPONENT_LIVE[name] ?? [])]);
}

/**
 * 从 props 里算出「需要重建」的那部分签名。
 *
 * 例：`<LensChoices options={[...]}/>` 里 options 进签名，
 * 因为 core 的按钮是一次性生成的，没有 setter 能改。
 */
export function rebuildSignature(props, live = COMMON_LIVE) {
  const liveSet = live instanceof Set ? live : new Set(live);
  const structural = {};
  for (const key of Object.keys(props)) {
    if (IGNORED.has(key) || liveSet.has(key)) continue;
    structural[key] = props[key];
  }
  return structuralKey(structural);
}

/** 计算某组件最终的 rebuildKey。 */
export function keyFor(name, props) {
  return rebuildSignature(props, liveProps(name));
}

/** @deprecated 旧名字。现在是「按组件的热写能力表」，不再是全局白名单。 */
export const OVERRIDES = COMPONENT_LIVE;

/** 供文档/测试生成「props 生效规则」表，避免 README 再和代码漂移。 */
export const LIVE_PROPS = Object.freeze({common: [...COMMON_LIVE], byComponent: COMPONENT_LIVE});
