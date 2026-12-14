/**
 * 从 @lens/core 的 componentCatalog 自动生成 React 组件。
 *
 * 为什么这样写：手写 18 个 wrapper 意味着每次 core 加组件都要动 React 侧。
 * 改成遍历 catalog 后，core 里新增一个 `defineComponent('xxx', …)`，
 * React 侧自动多出 `<LensXxx>` —— 除非它需要特殊同步规则，否则零改动。
 *
 * 组件名由 catalog 的 `reactName` 决定（不是本地拼的）：
 * `lens` → `<LensDragSurface>`、`xy-slider` → `<LensXYSlider>` 这类历史名字
 * 必须和 README 的映射表一致，否则用户照抄就是 `undefined`。
 */
import {Children, createElement, isValidElement} from 'react';
import {createComponent, componentCatalog} from '@lens/core';
import {useLensComponent, useLatest} from './core.js';
import {LensPortal} from './portal.js';
import {keyFor, liveProps} from './rebuild.js';
import {applyCommon, wireCallbacks} from './sync.js';

/** 有 React 子节点、需要 portal 的组件。其余控件的 children 由 core 自己建。 */
const WITH_PORTAL = new Set(['button', 'panel']);

/**
 * 从 React 子节点里取出纯文本，用于推导 accessible label。
 *
 * 必须能穿透 React 元素：`<LensButton><b>Save</b></LensButton>` 以前返回 ''，
 * 于是 core 抛 "A non-empty accessible label is required"，整棵子树白屏。
 */
function asText(children) {
  if (typeof children === 'string') return children.trim();
  if (typeof children === 'number') return String(children);
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (isValidElement(children)) return asText(children.props?.children);
  return Children.toArray(children).map(asText).filter(Boolean).join(' ').trim();
}

/**
 * 生成一个组件。
 *
 * 返回的函数完全由数据驱动：名字来自 catalog，props 直接透传给 core，
 * 只有 `children` 走 portal。
 */
function makeComponent(name, displayName) {
  const live = liveProps(name);

  function LensControl(props) {
    const {children, apiRef, ...rest} = props;
    const latest = useLatest(props);
    const portalled = WITH_PORTAL.has(name);

    const handle = useLensComponent({
      create: () => {
        const wired = wireCallbacks(name, props, latest);
        // core 要求 label 非空，但宿主更自然的是把文字写在 children 里。
        // 这里补一次推导，避免调用方为了满足 runtime 而重复写 label。
        const resolved = {...rest};
        if (resolved.label === undefined) {
          const text = asText(children);
          if (text) resolved.label = text;
        }
        if (resolved.label === undefined && resolved.title === undefined && !asText(children)) {
          console.warn(
            `[@lens/react] <Lens${name}> 没有 label / title / 文本子节点 —— core 很可能直接抛错`,
          );
        }
        // 构造时传完整 props（core 只在此时读它们），回调接上最新值。
        const created = createComponent(name, {...resolved, ...wired});
        // 需要 portal 的组件，core 会自己写 textContent，要先清掉占位文本。
        if (portalled) {
          for (const node of [...created.element.childNodes]) {
            if (node.nodeType === 3) node.remove();
          }
        }
        return created;
      },
      rebuildKey: keyFor(name, {...rest, label: rest.label ?? asText(children)}),
      sync: (control) => applyCommon(control, latest(), {name, live}),
      ready: (control) => {
        if (!apiRef) return;
        apiRef.current = control;
      },
      // L-01：卸载时把 apiRef 置空，宿主不会拿到已经 destroy 的 handle。
      destroy: () => {
        if (apiRef) apiRef.current = null;
      },
    });

    return createElement(LensPortal, {handle}, children);
  }

  LensControl.displayName = displayName;
  return LensControl;
}

/** 全部组件：{LensButton, LensSwitch, LensDragSurface, …}（键来自 catalog.reactName）。 */
export const components = Object.fromEntries(
  componentCatalog
    .filter((entry) => entry.kind === 'component')
    .map((entry) => [entry.reactName, makeComponent(entry.name, entry.reactName)]),
);

/** 供测试/文档用：React 组件名 → core 名 */
export const componentNames = Object.fromEntries(
  componentCatalog
    .filter((entry) => entry.kind === 'component')
    .map((entry) => [entry.reactName, entry.name]),
);
