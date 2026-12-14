/**
 * LensStage —— WebGL 舞台。
 *
 * 材质、折射、光源全部由 @lens/core 的 createGlassSystem 提供，
 * 和 React 无关。这个组件只负责：创建、销毁、把变更推下去。
 */
import {createContext, createElement, useContext, useEffect, useRef, useState} from 'react';
import {createGlassSystem} from '@lens/core';
import {useLatest} from './core.js';

const StageContext = createContext(null);

/** 拿到最近的舞台实例（setMaterial / setScene / sound）。 */
export function useLensStage() {
  return useContext(StageContext);
}

export function LensStage({
  children,
  material = 'thick',
  scene = 'aurora',
  elasticity,
  motion = false,
  padding = 28,
  minHeight = 220,
  opaque = false,
  artwork,
  brightness,
  onFallback,
  className,
  style,
}) {
  const hostRef = useRef(null);
  const [system, setSystem] = useState(null);
  const latest = useLatest({material, scene, elasticity, motion, artwork, brightness, onFallback});

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const options = latest();
    const created = createGlassSystem(host, {
      material: options.material,
      scene: options.scene,
      elasticity: options.elasticity,
      motion: options.motion,
      artwork: options.artwork,
      brightness: options.brightness,
      onFallback: options.onFallback,
    });
    setSystem(created);

    // M-05 / G4：音频上下文**不在挂载时**建。
    // 以前在 effect 里就 ensureContext() + resume()，没有用户手势的页面会被
    // Chromium 拒绝，控制台留下 `AudioContext was not allowed to start`；而且
    // 那一下在主线程阻塞约 100ms，正好落在首帧上。改成等第一次真实交互
    // （pointerdown/pointerenter/keydown）再预热，把开销从"首屏"移到"首次操作"。
    const sound = created.sound;
    let disposed = false;
    const warm = () => {
      if (disposed || !sound?.enabled) return;
      try {
        if (sound.ensureContext?.()) {
          // resume() 在没有手势的情况下可能永不 settle，用超时兜住这条链。
          const settled = sound.context?.resume?.();
          const timeout = new Promise((resolve) => setTimeout(resolve, 400));
          void Promise.race([settled, timeout]).catch(() => {});
        }
      } catch {
        /* 音频可选，浏览器拒绝就保持静音 */
      }
    };
    const once = {passive: true, once: true};
    host.addEventListener('pointerdown', warm, once);
    host.addEventListener('pointerenter', warm, once);
    host.addEventListener('keydown', warm, once);

    return () => {
      disposed = true;
      host.removeEventListener('pointerdown', warm);
      host.removeEventListener('pointerenter', warm);
      host.removeEventListener('keydown', warm);
      setSystem(null);
      created.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 只在控件集合变化时重扫。
  // mount() 要遍历所有 data-lg-drag / switch / slider / segment，成本不低；
  // 每次 render 都跑会变成长任务，吞掉过渡动画的首帧。
  useEffect(() => {
    const host = hostRef.current;
    if (!system || !host) return;
    let queued = false;
    const scan = () => {
      queued = false;
      system.mount(host);
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(scan);
    };

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) return schedule();
        }
      }
    });
    observer.observe(host, {childList: true, subtree: true});

    // React 的 effect 顺序是「子先父后」，所以这里可能已经有控件进来了 ——
    // observer 建好之前发生的变更它看不到。补一次初始扫描。
    scan();

    return () => observer.disconnect();
  }, [system]);

  useEffect(() => {
    system?.setMaterial(material);
  }, [system, material]);

  useEffect(() => {
    system?.setScene(scene);
  }, [system, scene]);

  // 场景/画面变化才重烘背景（canvas + 4 条 blur bezier）。
  // 以前亮度变化也走 setScene，等于每改一次亮度整幅重烘，而且绕过了
  // renderer.set() 里 `next.scene !== previousScene` 的那个守卫。
  useEffect(() => {
    if (!system) return;
    const renderer = system.renderer;
    if (!renderer) return;
    renderer.artwork = artwork ?? null;
    renderer.setScene?.(scene);
  }, [system, artwork, scene]);

  // 亮度只是着色参数，走 set() 的增量路径，不触发重烘。
  useEffect(() => {
    if (!system || typeof brightness !== 'number') return;
    system.renderer?.set({brightness});
  }, [system, brightness]);

  // settings.motion 被渲染循环读取，但系统没有 setter，直接推给 renderer。
  useEffect(() => {
    system?.renderer?.set({motion});
  }, [system, motion]);

  // 不传 explicit，否则会清掉 reduced 标志、无视用户的减少动效偏好。
  useEffect(() => {
    if (!system || typeof elasticity !== 'number') return;
    system.jelly?.setIntensity?.(elasticity);
  }, [system, elasticity]);

  return createElement(
    'div',
    {
      ref: hostRef,
      className: ['lg-stage', opaque ? 'opaque' : null, className].filter(Boolean).join(' '),
      style: {padding, minHeight, ...style},
      'data-scene': scene,
    },
    createElement(StageContext.Provider, {value: system}, children),
  );
}
