/**
 * @lens/css —— 零框架版本。
 *
 * 设计目标：**不重复任何样式或行为**。所有材质、样式、交互都来自 @lens/core。
 * 这个文件只做一件事：把 HTML 上的 `data-lens-*` 属性翻译成 core 的组件工厂调用。
 *
 *   <div class="lg-stage" data-lens-stage data-scene="aurora">
 *     <button data-lens="button" data-label="保存">保存</button>
 *     <button data-lens="switch" data-label="专注" data-checked="false"></button>
 *   </div>
 *
 * 用法：
 *   import {mount} from '@lens/css';
 *   const app = mount(document);
 *   // app.destroy()
 *
 * 这样新增组件时只需要在 core 里加一个工厂，这里加一行映射；
 * React 版加一个薄壳。样式和交互永远只有一份。
 */
import {createComponent, createGlassSystem, bindKeyboardFocus} from '@lens/core';

/** 每个控件从元素上读哪些 data-* 属性作为 props。 */
export const READERS = {
  button: (el) => ({
    label: el.dataset.label || el.textContent.trim(),
    variant: el.dataset.variant || 'default',
    disabled: el.hasAttribute('disabled'),
    sound: el.dataset.sound,
  }),
  'icon-button': (el) => ({
    label: el.dataset.label,
    icon: el.dataset.icon || 'heart',
    pressed: el.dataset.pressed === 'true' ? true : el.dataset.pressed === 'false' ? false : undefined,
    disabled: el.hasAttribute('disabled'),
  }),
  switch: (el) => ({
    label: el.dataset.label,
    checked: el.dataset.checked === 'true',
  }),
  'toggle-tile': (el) => ({
    label: el.dataset.label,
    icon: el.dataset.icon,
    checked: el.dataset.checked === 'true',
    onLabel: el.dataset.onLabel,
    offLabel: el.dataset.offLabel,
    disabled: el.hasAttribute('disabled'),
  }),
  choices: (el) => ({
    label: el.dataset.label,
    options: readOptions(el),
    value: el.dataset.value,
    selectionColor: el.dataset.selectionColor,
  }),
  tabs: (el) => ({label: el.dataset.label, options: readOptions(el), value: el.dataset.value}),
  dock: (el) => ({label: el.dataset.label, options: readOptions(el, true), value: el.dataset.value}),
  menu: (el) => ({label: el.dataset.label, options: readOptions(el, true)}),
  slider: (el) => ({
    label: el.dataset.label,
    min: num(el.dataset.min, 0),
    max: num(el.dataset.max, 100),
    step: num(el.dataset.step, 1),
    value: num(el.dataset.value, 50),
  }),
  stepper: (el) => ({
    label: el.dataset.label,
    min: num(el.dataset.min, 5),
    max: num(el.dataset.max, 60),
    step: num(el.dataset.step, 5),
    value: num(el.dataset.value, 25),
    unit: el.dataset.unit,
  }),
  notification: (el) => ({
    title: el.dataset.title,
    description: el.dataset.description,
    dismissLabel: el.dataset.dismissLabel,
  }),
  search: (el) => ({label: el.dataset.label, placeholder: el.dataset.placeholder}),
  // panel 的子节点是它唯一的内容载体：不搬过去，replaceWith 之后文字就没了。
  panel: (el) => ({
    label: el.dataset.label,
    motion: el.dataset.motion || 'tether',
    children: [...el.childNodes].filter((node) => node.nodeType === 3 || node.nodeType === 1),
  }),
  lens: (el) => ({label: el.dataset.label, caption: el.dataset.caption}),
  progress: (el) => ({
    label: el.dataset.label,
    value: num(el.dataset.value, 0),
    max: num(el.dataset.max, 100),
    completionColor: el.dataset.completionColor,
    wave: el.dataset.wave !== 'false',
  }),
  'drop-select': (el) => ({
    label: el.dataset.label,
    options: readOptions(el, true),
    value: el.dataset.value,
    variant: el.dataset.variant,
    selectionColor: el.dataset.selectionColor,
    disabled: el.hasAttribute('disabled'),
  }),
  'xy-slider': (el) => ({
    label: el.dataset.label,
    xLabel: el.dataset.xLabel,
    yLabel: el.dataset.yLabel,
    min: num(el.dataset.min, -100),
    max: num(el.dataset.max, 100),
    step: num(el.dataset.step, 1),
    // data-x / data-y 是初始值的唯一写法：不读就永远从 0,0 开始。
    value:
      el.dataset.x === undefined && el.dataset.y === undefined
        ? undefined
        : {x: num(el.dataset.x, 0), y: num(el.dataset.y, 0)},
    variant: el.dataset.variant,
  }),
  'card-list': (el) => ({label: el.dataset.label, items: readCards(el)}),
};

const num = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));

/** 子元素 `data-value` / `data-icon` / `data-label` → 选项数组。 */
function readOptions(el, withIcon = false) {
  return [...el.querySelectorAll(':scope > [data-option]')].map((node) => ({
    value: node.dataset.value,
    label: node.dataset.label || node.textContent.trim(),
    disabled: node.hasAttribute('disabled') || node.dataset.disabled === 'true',
    ...(withIcon && node.dataset.icon ? {icon: node.dataset.icon} : {}),
  }));
}

/** 卡片列表：子元素 `data-card` 描述一张卡。 */
function readCards(el) {
  return [...el.querySelectorAll(':scope > [data-card]')].map((node) => ({
    id: node.dataset.card,
    label: node.dataset.label || node.textContent.trim(),
    title: node.dataset.title,
    description: node.dataset.description,
  }));
}

/** 组件派发的事件 → 冒泡的 DOM CustomEvent，供宿主页面监听。 */
const EVENTS = {
  onChange: 'lens:change',
  onAction: 'lens:action',
  onDismiss: 'lens:dismiss',
  onComplete: 'lens:complete',
  onPress: 'lens:press',
};

/**
 * 扫描 `root` 并把每个 `[data-lens]` 元素替换成真正的控件。
 *
 * 幂等：已经挂载过的元素会跳过。
 * 返回 `{destroy}`，销毁所有控件并恢复原始元素。
 */
export function mount(root = document) {
  const mounted = [];
  const teardown = [];
  /** [stage, system]：占位元素替换完还要再扫一次（见函数末尾）。 */
  const systems = [];

  // 每个舞台一个 GlassSystem —— WebGL 材质只能由它提供，和框架无关。
  for (const stage of root.querySelectorAll('[data-lens-stage]')) {
    const system = createGlassSystem(stage, {
      material: stage.dataset.material || 'thick',
      scene: stage.dataset.scene || 'aurora',
      motion: stage.dataset.motion === 'true',
    });
    teardown.push(bindKeyboardFocus(stage));
    mounted.push(system);
    systems.push([stage, system]);
    stage.dataset.lensSystem = 'ready';
  }

  for (const placeholder of root.querySelectorAll('[data-lens]')) {
    if (placeholder.dataset.lensMounted === 'true') continue;
    const name = placeholder.dataset.lens;
    const reader = READERS[name];
    if (!reader) {
      console.warn(`[@lens/css] 未知组件：${name}`);
      continue;
    }

    const props = reader(placeholder);
    // 事件转发：把 core 的回调变成冒泡 DOM 事件，宿主页面不必碰 JS API。
    // 派发目标必须是**挂载后**的元素 —— 占位元素在 replaceWith 之后就离开文档了，
    // 在它身上 dispatch 的 bubbles:true 事件永远到不了 document。
    const forward = {target: placeholder};
    for (const [key, eventName] of Object.entries(EVENTS)) {
      if (name === 'menu' && key !== 'onAction') continue;
      props[key] = (detail) => {
        forward.target.dispatchEvent(new CustomEvent(eventName, {bubbles: true, detail}));
      };
    }

    // 一个控件构造失败不该带走整页：记下来，继续挂下一个。
    let control;
    try {
      control = createComponent(name, props);
    } catch (error) {
      console.error(`[@lens/css] ${name} 挂载失败，已跳过：`, error);
      continue;
    }
    forward.target = control.element;
    placeholder.replaceWith(control.element);
    control.element.dataset.lensMounted = 'true';
    mounted.push(control);
  }

  // 占位元素换成真控件之后必须重扫一次：
  // createGlassSystem() 在**构造时**就 mount 过一次，那时 DOM 里还是
  // `[data-lens]` 占位元素，扫不到 [data-lg-component] / [data-lg-drag] /
  // input[type=range]。不补这一次，弹簧、开关拇指、滑杆填充全部不接线
  // ——（状态会变、界面不动）。
  for (const [stage, system] of systems) system.mount(stage);

  return {
    destroy() {
      for (const item of mounted.reverse()) item.destroy();
      for (const undo of teardown.reverse()) undo();
    },
  };
}

export {createComponent, createGlassSystem} from '@lens/core';
