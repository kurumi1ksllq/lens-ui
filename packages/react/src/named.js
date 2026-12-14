/**
 * 具名导出。
 *
 * 组件本体由 `components.js` 从 @lens/core 的 componentCatalog 自动生成，
 * 这里只是把生成的 map 拆成具名 export，让宿主能写 `<LensButton>` 而不是
 * `components.LensButton`。
 *
 * 名字来自 catalog 的 `reactName`（唯一源）。**新增组件时这里要同步加一行**
 * —— 这是 ESM 静态导出的硬限制，所以 `tests/named-exports.test.mjs` 会断言
 * 「catalog 每一项都有具名导出、且指向同一个组件」，漏加会直接测试失败，
 * 而不是运行时 `undefined`。
 */
import {components} from './components.js';

export const {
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
} = /** @type {Record<string, any>} */ (components);
