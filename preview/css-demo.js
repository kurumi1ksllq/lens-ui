/**
 * 原生版演示：只写 data-* 属性，不碰 JS API。
 *
 * 样式由本文件显式引入：`@lens/css` 只是适配层，它和 `@lens/react` 一样
 * **不带** CSS 副作用 import（否则产物在纯 Node ESM 下无法加载，浏览器里
 * 还会重复加载同一份 core 样式）。两个 demo 引的是同一份 core CSS。
 */
import '@lens/core/tokens.css';
import '@lens/core/components.css';
import {mount} from '@lens/css';

const app = mount(document.getElementById('css-root'));
window.addEventListener('pagehide', () => app.destroy());

// 把冒泡的 DOM 事件写进日志，证明回调通路是通的
const log = document.getElementById('log');
document.getElementById('css-root').addEventListener('lens:change', (e) => {
  const line = `[css] ${e.type} → ${JSON.stringify(e.detail)}\n`;
  log.textContent = line + log.textContent;
});

window.__cssApp = app;
