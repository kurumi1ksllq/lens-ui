/**
 * LensPortal —— 把 React 子节点放进 core 创建的元素里。
 *
 * 为什么需要：core 的控件是命令式构建的，会调用 `replaceChildren()` 和写
 * `textContent`。如果 React 也直接往同一个元素里塞节点，两边会互相覆盖。
 *
 * 做法：React 侧渲染一个隐藏锚点 + 一个 `createPortal`。锚点负责把 core
 * 元素挪到 React 树里的正确位置，portal 把内容交给 core 元素。
 *
 * **只有真的有 children 才注入 slot span**：以前无条件插一个
 * `<span data-lens-slot>`，18 个组件全中 —— 它是元素里最后一个 span，
 * 于是 sync 的 caption 永远写在这个隐藏容器上，可见文本永不更新。
 */
import {createElement, useEffect, useLayoutEffect, useRef} from 'react';
import {createPortal} from 'react-dom';

// 服务端没有 DOM，useLayoutEffect 会告警；退化成 useEffect（本来也不会执行）。
const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function LensPortal({handle, children, className, contentStyle}) {
  const anchor = useRef(null);

  // L-07：以前只依赖 [handle]。锚点被 React 换到新的父节点（条件渲染/换父）
  // 后，core 元素会留在旧父节点里。这里每次提交都核对一次位置（代价是一次
  // 引用比较），发现父节点变了就搬过去。
  useIsoLayout(() => {
    const element = handle?.element;
    const node = anchor.current;
    if (!element || !node) return;
    const parent = node.parentNode;
    if (parent && element.parentNode !== parent) parent.insertBefore(element, node);
    element.style.display = '';
  });

  const hasChildren = children !== undefined && children !== null && children !== false;

  return createElement(
    'span',
    {ref: anchor, style: {display: 'none'}, 'data-lens-anchor': ''},
    handle && hasChildren
      ? createPortal(
          createElement(
            'span',
            {className, style: {display: 'contents', ...contentStyle}, 'data-lens-slot': ''},
            children,
          ),
          handle.element,
        )
      : null,
  );
}
