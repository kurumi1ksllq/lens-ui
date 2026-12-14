/**
 * @lens/react —— Lens 的 React 适配层。
 *
 * 只做「生命周期 + props 映射」。样式、行为、WebGL 全部来自 @lens/core，
 * 所以效果和原生版完全一致，不存在两套实现。
 *
 *   import {LensStage, LensButton, LensSwitch} from '@lens/react';
 *   import '@lens/react/styles.css';
 *
 * 注意：**这里不 import 任何 .css 文件**。以前顶层有
 * `import '@lens/core/tokens.css'` / `components.css` 两条副作用 import：
 * 产物拿到纯 Node ESM 里加载会直接 ERR_UNKNOWN_FILE_EXTENSION，浏览器里
 * 还会和宿主按文档再 import 的 styles.css 重复加载同一份 23KB core 样式。
 * 样式只有一个入口：`@lens/react/styles.css`。
 */
export {components, componentNames} from './components.js';
export {LensStage, useLensStage} from './stage.js';
export {LensPortal} from './portal.js';
export {useLensComponent, useLatest, structuralKey} from './core.js';
export {keyFor, rebuildSignature, OVERRIDES} from './rebuild.js';
export {applyCommon} from './sync.js';

// 组件具名导出：保持 <LensButton> 这种书写方式，同时保留自动发现的能力。
export {
  LensButton,
  LensIconButton,
  LensSwitch,
  LensToggleTile,
  LensChoices,
  LensTabs,
  LensDock,
  LensMenu,
  LensSlider,
  LensStepper,
  LensNotification,
  LensSearch,
  LensPanel,
  LensDragSurface,
  LensCardList,
  LensProgress,
  LensDropSelect,
  LensXYSlider,
} from './named.js';

// core 的原样转出，宿主可以脱离 React 直接用
export {
  tokens,
  materialPresets,
  resolveMaterial,
  componentCatalog,
  createComponent,
  defineComponent,
  listComponents,
  createGlassSystem,
  GlassSound,
  soundCues,
  synthesizeCue,
  synthesizeFriction,
  bindControlSounds,
  bindKeyboardFocus,
  GlassRenderer,
  JellyController,
} from '@lens/core';
