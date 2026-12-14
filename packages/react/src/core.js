/**
 * React 适配层的核心。
 *
 * 设计原则：**React 不拥有任何样式、行为或 WebGL**。它只做三件事：
 *   1. 在挂载时调用 @lens/core 的工厂
 *   2. 在 props 变化时把值推下去（setter 或重建）
 *   3. 在卸载时 destroy
 *
 * 所以新增组件时，React 侧只需要在 `REBUILD_KEYS` 里登记"哪些 prop 改不了"，
 * 其余全部自动工作 —— 组件名、props 名单都从 core 的 componentCatalog 读。
 */
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createComponent} from '@lens/core';

/**
 * SSR 安全的 layout effect。
 *
 * 服务端没有 DOM，`useLayoutEffect` 每渲染一个控件就打印一条
 * "useLayoutEffect does nothing on the server"（19 个控件 = 19 条警告）。
 * 服务端退化成 `useEffect`（本来也不会执行），客户端仍是 layout effect。
 */
export const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/* ------------------------------------------------------------------ *
 * 结构性签名：用于判断「props 变了但控件必须重建」
 * ------------------------------------------------------------------ */

/**
 * 把值编码成稳定字符串。对象按 key 排序，函数与 DOM 节点跳过。
 *
 * 为什么需要它：core 的组件工厂只在构造时读一次 props，之后只有少数
 * setter。凡是 runtime 事后改不了的 prop（label/icon/options/…）都必须
 * 通过「重建」生效，而这个签名决定何时重建。
 */
/** 无法序列化的 props 只告警一次（L-05）。 */
const warnedUnserializable = new Set();

export function structuralKey(value) {
  const encode = (input) => {
    if (input === null || typeof input !== 'object') {
      return typeof input === 'function' ? '[fn]' : input;
    }
    if (Array.isArray(input)) return input.map(encode);
    if (typeof Node !== 'undefined' && input instanceof Node) return '[node]';
    const out = {};
    for (const key of Object.keys(input).sort()) {
      const entry = input[key];
      if (typeof entry === 'function') continue;
      out[key] = encode(entry);
    }
    return out;
  };
  try {
    return JSON.stringify(encode(value)) ?? '';
  } catch (error) {
    // L-05：以前这里直接 `return ''` —— 而 '' 是合法的恒等 key，等于「这个 prop
    // 永远不会触发重建」，且完全没有提示。现在告警一次（按原因去重），
    // 并返回带哨兵的值，避免和"空签名"撞车。
    const label = error?.name === 'TypeError' ? 'circular-or-bigint' : (error?.message ?? 'unknown');
    if (!warnedUnserializable.has(label)) {
      warnedUnserializable.add(label);
      console.warn(`[@lens/react] structuralKey 无法序列化 props（${label}）：相关 prop 会按"每次都可能变"处理`);
    }
    return '__lens_unserializable__';
  }
}

/** 保持最新值可读，同时不进 effect 依赖 —— 内联箭头不会重建控件。 */
export function useLatest(value) {
  const ref = useRef(value);
  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });
  const read = useRef(() => ref.current);
  return read.current;
}

/* ------------------------------------------------------------------ *
 * 挂载
 * ------------------------------------------------------------------ */

/**
 * 挂载一个 core 控件。
 *
 * - `create` 在挂载时执行，`rebuildKey` 变化时重新执行
 * - `sync` 每次 render 后执行，把 props 推下去
 * - `ready` 元素进文档后执行一次（测量、聚焦）
 */
export function useLensComponent({create, sync, ready, destroy, rebuildKey = ''}) {
  const latest = useLatest({create, sync, ready, destroy});
  const [handle, setHandle] = useState(null);
  // L-06：重建那次 commit 里，layout effect 会先用**旧 handle + 新 props** 跑一次
  // sync（layout effect 先于 passive cleanup 执行）。把 handle 与它出生时的
  // rebuildKey 绑在一起，key 对不上就跳过这次多余写入。
  const keyRef = useRef(rebuildKey);
  keyRef.current = rebuildKey;

  useEffect(() => {
    const options = latest();
    const created = options.create();
    created.rebuildKey = rebuildKey;
    // 先隐藏放进文档，让 runtime 的 ResizeObserver 能测量；
    // portal 随后把它移到 React 树里的正确位置。
    created.element.style.display = 'none';
    document.body.append(created.element);
    setHandle(created);

    return () => {
      setHandle(null);
      created.element.remove();
      created.destroy?.();
      // L-01：卸载后 apiRef 不该继续指向已 destroy 的 handle。
      options.destroy?.(created);
    };
    // 只依赖 rebuildKey：控件身份由它决定。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebuildKey]);

  useIsomorphicLayoutEffect(() => {
    if (handle && handle.rebuildKey === keyRef.current) latest().sync?.(handle);
  });

  useEffect(() => {
    if (handle) latest().ready?.(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  return handle;
}

/* ------------------------------------------------------------------ *
 * Portal：React 内容进 core 元素
 * ------------------------------------------------------------------ */

/**
 * React 与 core 不能同时拥有同一批子节点 —— core 会 `replaceChildren()`
 * 和写 `textContent`。所以 React 内容用 portal 挂进 core 元素，
 * 并在原位留一个锚点把元素挪过来。
 */
export {LensPortal} from './portal.js';
