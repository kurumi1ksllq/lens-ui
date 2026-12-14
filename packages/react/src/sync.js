/**
 * 通用的「把 props 推回 core 控件」规则。
 *
 * 驱动方式：`rebuild.js` 的按组件能力表说「这个 prop 能热写」，这里就必须有
 * 对应的一行写入。**写不出来的 prop 不许登记为热写** —— 每个函数末尾的
 * `warnUnhandled()` 会把「登记了热写但没有任何写入」的 prop 报出来，
 * 避免下一个漏掉的 prop 继续静默死掉。
 */

/** 写文本，只在真的变了才写，避免无谓重排。 */
function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function setAttr(node, name, value) {
  if (!node) return;
  if (value === undefined || value === null) node.removeAttribute(name);
  else if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value));
}

/** 根元素本身就是原生表单控件时，`disabled` 属性才有效。 */
const FORM_ROOTS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);

/** 同一条告警只打印一次（每次 render 都刷屏没有意义）。 */
const warned = new Set();
function warnOnce(key, message) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[@lens/react] ${message}`);
}

/** 宿主的 className：按 token 增量同步，不覆盖 core 自己的类名。 */
const hostClasses = new WeakMap();
function syncClassName(el, className) {
  const next = new Set(String(className ?? '').split(/\s+/).filter(Boolean));
  const previous = hostClasses.get(el) ?? new Set();
  for (const token of previous) if (!next.has(token)) el.classList.remove(token);
  for (const token of next) el.classList.add(token);
  hostClasses.set(el, next);
}

/** 宿主的 style：逐个属性同步，删掉的属性要撤销。 */
const hostStyles = new WeakMap();
/** 数字不带单位会被 CSSOM 静默丢弃（React 自己对这批属性也不补 px）。 */
const UNITLESS = new Set([
  'zIndex',
  'opacity',
  'flex',
  'flexGrow',
  'flexShrink',
  'fontWeight',
  'lineHeight',
  'order',
  'zoom',
  'columnCount',
  'gridRow',
  'gridColumn',
  'aspectRatio',
]);
function syncStyle(el, style) {
  const next = style && typeof style === 'object' ? style : {};
  const previous = hostStyles.get(el) ?? new Set();
  for (const key of previous) if (!(key in next)) el.style[key] = '';
  for (const [key, value] of Object.entries(next)) {
    if (key.startsWith('--')) el.style.setProperty(key, String(value));
    else if (value === undefined || value === null) el.style[key] = '';
    else if (typeof value === 'number' && !UNITLESS.has(key)) el.style[key] = `${value}px`;
    else el.style[key] = String(value);
  }
  hostStyles.set(el, new Set(Object.keys(next)));
}

/** 可见 caption：core 的 lens 用的是 `:scope > span`，要排掉 portal 注入的 slot。 */
function captionNode(el) {
  const direct = el.querySelector(':scope > span:not([data-lens-slot])');
  if (direct) return direct;
  const spans = [...el.querySelectorAll('span:not([data-lens-slot])')];
  return spans[spans.length - 1] ?? null;
}

/**
 * 按 handle 的实际能力推送通用 props。
 *
 * 顺序很重要：先推送受控值（会触发 core 内部同步），再修正可见文本，
 * 否则 core 的 setValue 会把刚写好的文本覆盖掉。
 *
 * @param {object} handle core 工厂返回的 handle
 * @param {object} props 最新 props
 * @param {{name?: string, live?: Set<string>}} [context] 组件名与它的热写能力表
 */
export function applyCommon(handle, props, context = {}) {
  const el = handle.element;
  const name = context.name ?? el.dataset.lgComponent ?? 'unknown';
  const live = context.live ?? null;
  const handled = new Set();

  const handleProp = (key, run) => {
    if (props[key] === undefined) return;
    handled.add(key);
    run();
  };

  // 1. 受控值 —— 只有显式传入才写，undefined 保持非受控
  handleProp('checked', () => {
    if (typeof handle.setValue === 'function' && handle.value !== props.checked) {
      handle.setValue(props.checked, {emit: false});
    }
  });
  handleProp('value', () => {
    if (typeof handle.setValue !== 'function') return;
    const current = handle.value;
    const same =
      typeof current === 'object' && current !== null && typeof props.value === 'object' && props.value !== null
        ? current.x === props.value.x && current.y === props.value.y
        : current === props.value;
    if (!same) handle.setValue(props.value, {emit: false});
  });
  handleProp('pressed', () => {
    if (typeof handle.setValue === 'function' && handle.value !== props.pressed) {
      handle.setValue(Boolean(props.pressed), {emit: false});
    }
  });

  // 2. disabled —— 优先 setter；根元素不是表单控件时直写属性是无效的，要告警
  handleProp('disabled', () => {
    const next = Boolean(props.disabled);
    if (typeof handle.setDisabled === 'function') handle.setDisabled(next);
    else if (FORM_ROOTS.has(el.tagName)) el.toggleAttribute('disabled', next);
    else
      warnOnce(
        `disabled:${name}:${el.tagName}`,
        `${name} 的根元素是 <${el.tagName.toLowerCase()}> 且 handle 没有 setDisabled —— disabled 无法生效`,
      );
  });

  // 3. 无障碍名与提示
  handleProp('label', () => setAttr(el, 'aria-label', props.label));
  handleProp('title', () => {
    // notification 的 title 就是它的可见标题（core 写进 <strong> + aria-label）；
    // 其他组件的 title 是原生 tooltip，绝不能覆盖 aria-label。
    if (el.classList.contains('lg-notification')) {
      setAttr(el, 'aria-label', props.title);
      setText(el.querySelector('strong'), props.title);
    } else setAttr(el, 'title', props.title);
  });

  // 4. 能直写 DOM 的可见文本 / 属性
  handleProp('description', () => setText(el.querySelector('p'), props.description));
  handleProp('placeholder', () => {
    const input = el.querySelector('input');
    if (input && input.placeholder !== props.placeholder) input.placeholder = props.placeholder;
  });
  handleProp('caption', () => setText(captionNode(el), props.caption));

  // 5. 只有部分组件具备的能力
  handleProp('min', () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.min !== String(props.min)) input.min = String(props.min);
  });
  handleProp('max', () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.max !== String(props.max)) input.max = String(props.max);
  });
  handleProp('step', () => {
    const input = el.querySelector('input[type="range"]');
    if (input && input.step !== String(props.step)) input.step = String(props.step);
  });
  handleProp('variant', () => {
    if (typeof handle.setVariant === 'function') handle.setVariant(props.variant);
    else el.dataset.variant = String(props.variant);
  });
  handleProp('sound', () => {
    el.dataset.lgSound = String(props.sound);
  });
  handleProp('completionColor', () => {
    handle.setCompletionColor?.(props.completionColor);
  });
  handleProp('dismissLabel', () => {
    setAttr(el.querySelector('.lg-notification-close'), 'aria-label', props.dismissLabel);
  });
  handleProp('motion', () => {
    if (typeof handle.setMotion === 'function') handle.setMotion(props.motion);
    else if (el.hasAttribute('data-lg-lens')) {
      // panel 的 motion 是纯属性：'none' 表示移除拖拽。
      if (props.motion === 'none') el.removeAttribute('data-lg-drag');
      else el.setAttribute('data-lg-drag', props.motion);
    }
  });

  // 6. 宿主透传的布局能力（以前被 IGNORED 静默丢弃）
  handleProp('className', () => syncClassName(el, props.className));
  handleProp('style', () => syncStyle(el, props.style));

  // 7. 告警通道：登记为热写、却没有写入实现的 prop，不许再静默死掉。
  if (live) {
    for (const key of live) {
      if (props[key] === undefined || handled.has(key)) continue;
      warnOnce(
        `live:${name}:${key}`,
        `${name}.${key} 登记为热写，但 sync 里没有写入实现 —— 改了不会生效`,
      );
    }
  }

  return handle;
}

/**
 * 把 core 的回调改成读最新 props 转发 —— 内联箭头不会导致重建。
 */
export function wireCallbacks(name, props, latest) {
  const wired = {};
  const map = {
    onChange: 'onChange',
    onPress: 'onPress',
    onAction: 'onAction',
    onDismiss: 'onDismiss',
    onComplete: 'onComplete',
    onCommit: 'onCommit',
  };
  for (const [prop, coreKey] of Object.entries(map)) {
    wired[coreKey] = (...args) => latest()[prop]?.(...args);
  }
  return wired;
}
