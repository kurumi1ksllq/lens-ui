# Lens UI

Lens 玻璃设计系统。**一份源码，两个产物**：

| 产物 | 入口 | 依赖 | 包含 WebGL |
| --- | --- | --- | --- |
| `@lens/css` | `data-lens="button"` 等属性 | 零依赖 | ✅ |
| `@lens/react` | `<LensButton>` 等组件 | react ≥18 | ✅ |

两者读同一份 `@lens/core` 的样式、行为和 WebGL 渲染器，**效果完全一致**。

```bash
pnpm install
pnpm dev         # 预览：http://127.0.0.1:5197
pnpm build       # 产出 dist/css 和 dist/react（末尾跑单一源校验）
pnpm build:css   # 只重建 @lens/css（单独跑也带单一源校验）
pnpm build:react # 只重建 @lens/react（校验两个产物都等于同一份源）
pnpm test        # 真实测试：具名导出 + 单一源闸门（node --test）
```

---

## 为什么这样分

之前有两套独立实现（`lens-react/` 和 `lens-css/`），问题是：每加一个组件要写两遍，样式会逐渐走偏。

现在 `packages/core` 是**唯一源**：

```
packages/
├─ core/          ← 唯一源：tokens.css + components.css + 各组件 JS + WebGL 渲染器
├─ css/           ← 只做 data-* → core 工厂 的翻译（薄胶水层）
└─ react/         ← 只做 生命周期 + props 映射（薄胶水层）
```

**关键点**：`css/` 和 `react/` 都不定义任何样式（`pnpm test` 会扫这两个包的源码：`.css` 里除了 `@import` 不许有声明块，`.js` 里不许运行时造 `<style>` / `CSSStyleSheet`）。所有视觉和交互都来自 core。

---

## 新增一个组件时

**实际是 6 处改动 / 6 个文件，其中 3 处在 `core/` 之外。** 说"只动 core"是错的 —— 下面是照着实测走完一遍的完整清单，请按这个来：

| # | 文件 | 改什么 | 漏了会怎样 |
| --- | --- | --- | --- |
| 1 | `packages/core/components.js` | `defineComponent('rating', …)` | 组件不存在，`createComponent` 抛错 |
| 2 | `packages/core/component-catalog.js` | catalog 加一行 | React 侧生成不出来；`pnpm test` 失败 |
| 3 | `packages/core/components.css` | `.lg-rating { … }` | 有行为没样式 |
| 4 | `packages/css/src/index.js` | `READERS.rating` | **`pnpm test` 失败**（见下） |
| 5 | `packages/react/src/named.js` | 解构加 `LensRating` | **`pnpm test` 失败**（具名导出断言） |
| 6 | `packages/react/src/index.js` | re-export 加 `LensRating` | `import {LensRating}` 是 `undefined`。`named-exports.test.mjs` 导入的就是包入口，所以第 1 条断言同时兜住这处和第 5 处 —— **但只有 `pnpm test` 跑过才算数** |

第 4/5/6 处的安全网是 `pnpm test` 里的两条断言：

- `tests/css-readers.test.mjs`：catalog 每项都有 `READERS` 映射（第 4 处）；
- `tests/named-exports.test.mjs`：从包入口 `import * as X from '@lens/react'` 后，catalog 每项都是同名函数 —— 它同时覆盖第 5 处（`named.js`）和第 6 处（`index.js` 的 re-export），因为 `@lens/react` 的 main 就是 `src/index.js`。

### 1. 在 core 里定义（唯一必做）

```js
// packages/core/components.js
defineComponent('rating', ({label, value = 0, max = 5, onChange = () => {}} = {}) => {
  const el = surface(node('div', 'lg-rating'), 'rating');
  el.setAttribute('aria-label', accessibleLabel(label));
  // ...构建 DOM、绑定事件
  return {element: el, get value() { return current; }, setValue, destroy};
});
```

加一行到 `component-catalog.js`：

```js
['rating', '星级评分', 'Star rating', "{label:'Rate', value:3, onChange:console.log}"],
```

### 2. React 侧：组件本体零改动，具名导出要加一行

`packages/react/src/components.js` 遍历 `componentCatalog` 自动生成组件，名字取自 catalog 的 `reactName`（`rating` → `LensRating`）。**组件实现不用写。**

唯一要动的两处：

1. catalog 里的那行写法加 `reactName` 覆盖（只有 `lens` → `LensDragSurface`、`xy-slider` → `LensXYSlider` 这类历史名字需要；其余自动派生）。
2. `packages/react/src/named.js` 的解构加一行 —— ESM 的静态具名导出没法从数据生成。**忘了加不会静默失败**：`pnpm test` 会断言「catalog 每一项都有同名具名导出」。

如果某个 prop 在 core 里**既没有 setter 也写不了 DOM**，不用登记 —— 没进 `rebuild.js` 能力表的 prop 默认走重建。

### 3. CSS+JS 侧：加一行映射

```js
// packages/css/src/index.js
const READERS = {
  // ...
  rating: (el) => ({label: el.dataset.label, value: num(el.dataset.value, 0), max: num(el.dataset.max, 5)}),
};
```

然后宿主就能写 `<div data-lens="rating" data-value="3"></div>`。

### 4. 样式写在 core 里（唯一一份）

```css
/* packages/core/components.css */
.lg-rating { display: flex; gap: 4px; }
```

---

## 用法

### 原生（@lens/css）

```html
<link rel="stylesheet" href="@lens/css/lens.css" />

<div class="lg-stage" data-lens-stage data-scene="aurora">
  <button data-lens="button" data-label="保存">保存</button>
  <button data-lens="switch" data-label="专注模式" data-checked="false"></button>
  <label data-lens="slider" data-label="亮度" data-value="70"></label>
</div>

<script type="module">
  import {mount} from '@lens/css';
  mount(document);
</script>
```

事件从**挂载后的控件元素**冒泡到 `document`：

```js
document.addEventListener('lens:change', (e) => console.log(e.target, e.detail));
```

`detail` 就是 core 回调收到的第一个参数，**各组件类型不同**（以前文档统一写成 `{value}`，是错的）：

| 事件 | 来源回调 | `detail` 实际类型 |
| --- | --- | --- |
| `lens:change` | `onChange` | 开关 `boolean`；滑杆/步进器 `number`；选项类 `string`；二维滑杆 `{x, y}`；搜索框 `string` |
| `lens:action` | `onAction` | 菜单项的 `value`（`string`） |
| `lens:dismiss` | `onDismiss` | 无参（`undefined`） |
| `lens:complete` | `onComplete` | 进度条的当前值（`number`） |
| `lens:press` | `onPress` | 原始 `PointerEvent` |

### React（@lens/react）

```jsx
import {LensStage, LensButton, LensSwitch, LensSlider} from '@lens/react';
import {useState} from 'react';
import '@lens/react/styles.css';

function Panel() {
  const [focus, setFocus] = useState(false);
  const [brightness, setBrightness] = useState(70);

  return (
    <LensStage material="thick" scene="aurora" minHeight={280}>
      <LensButton onPress={() => save()}>保存</LensButton>
      <LensSwitch label="专注模式" checked={focus} onChange={setFocus} />
      <LensSlider label="亮度" value={brightness} onChange={setBrightness} />
    </LensStage>
  );
}
```

`children` 会自动推导成 `label`，不用重复写。

### 从仓库直接用（未发布 npm）

两套产物都已提交在仓库的 `dist/` 里（clone 下来就有，不需要先 `pnpm build`），不发 npm，直接按本地路径安装：

```bash
# 纯 CSS+JS（自包含，零依赖）
pnpm add file:<repo>/dist/css

# React（core 已内联，peer 只要 react / react-dom）
pnpm add file:<repo>/dist/react react react-dom
```

装完按包名引用；样式用各自产物自带的 CSS（`@lens/react/styles.css` / `@lens/css/lens.css`），不要去 import 装不到的 `@lens/core/tokens.css`：

```js
// 原生
import '@lens/css/lens.css';
import {mount} from '@lens/css';

// React
import '@lens/react/styles.css';
import {LensStage, LensButton} from '@lens/react';
```

不装包也可以把 `dist/css/` 整个目录拷走：`lens.css` + `lens.js` 自包含、无依赖。

### 两个入口一起用（以及 SSR）

**样式二选一**：`dist/css/lens.css` 与 `dist/react/styles.css` 是**同一份 core 样式**，两者只差各自的两行生成器注释头（去掉注释头后逐字节相同）。同时用原生 + React 两个入口时各引一份，就是两份约 23 KB 的样式（≈ 46 KB）。选一个入口引样式即可。

**SSR 只吐锚点**：`renderToString(<LensButton label="Save"/>)` 输出的是
`<span style="display:none" data-lens-anchor></span>` —— 没有 label、没有占位、没有降级文本（真实 DOM 由客户端 effect 创建）。所以：

- 可以安全地做 SSR（import / render 不碰 `window`，布局 effect 在服务端退化成 `useEffect`，不会有 `useLayoutEffect does nothing on the server` 警告）；
- 但**服务端 HTML 里没有可用标记**：首屏/爬虫/无 JS 环境看到的是空白。需要 SEO 或首屏可见，请在宿主侧自己输出占位文本，或只用 `@lens/css` 的静态 HTML。

**两套产物都在仓库里、直接可用**：`pnpm build` 会在 `dist/css` 与 `dist/react` 里各写一份指向产物的 `package.json`（`exports` 映射到 `lens.js`/`lens.css`、`index.js`/`styles.css`），且 `dist/` 已入库（不再 gitignore），不发 npm：

- 纯 CSS+JS：`dist/css/lens.css` + `dist/css/lens.js`，自包含、无依赖；可整目录拷走，或 `pnpm add file:<repo>/dist/css`。
- React：`dist/react/index.js` + `dist/react/styles.css`，core 已内联进 `index.js`，peer 只要 `react` / `react-dom`；`pnpm add file:<repo>/dist/react`。

CI 在 `pnpm run build` 后跑 `git diff --exit-code -- dist` / `git status --porcelain dist`，产物与源码不一致就红 —— 改了源码记得重新 `pnpm build` 并提交 `dist/`。

**看真产物**：`preview/dist.html` 只用 `dist/css/lens.css` + `dist/css/lens.js`（不经打包器），页面里有挂载/样式/接线/初始值的自检日志。它需要**以仓库根为根**的静态服务器（任何静态服务器都行，例如 `pnpm dlx serve .` 后开 `/preview/dist.html`）；Vite 的 dev server 根是 `preview/`，所以那个入口不适用（`pnpm dev` 用来看 src 对比页 `/index.html`）。

---

## 组件

18 个组件全部来自 `componentCatalog`；`<LensStage>` / `data-lens-stage` 是舞台，不在 catalog 里：

| React | 原生 | 说明 |
| --- | --- | --- |
| `<LensStage>` | `data-lens-stage` | WebGL 舞台，必需 |
| `<LensButton>` | `data-lens="button"` | 玻璃按钮 |
| `<LensIconButton>` | `data-lens="icon-button"` | 图标按钮（传 `pressed` 才是开关） |
| `<LensSwitch>` | `data-lens="switch"` | 滑动开关 |
| `<LensToggleTile>` | `data-lens="toggle-tile"` | 连接开关 |
| `<LensChoices>` | `data-lens="choices"` | 选项胶囊 |
| `<LensTabs>` | `data-lens="tabs"` | 分段标签 |
| `<LensDock>` | `data-lens="dock"` | 浮动导航 |
| `<LensMenu>` | `data-lens="menu"` | 操作菜单 |
| `<LensSlider>` | `data-lens="slider"` | 光学滑杆 |
| `<LensStepper>` | `data-lens="stepper"` | 数值步进器 |
| `<LensNotification>` | `data-lens="notification"` | 玻璃通知 |
| `<LensSearch>` | `data-lens="search"` | 折射搜索框 |
| `<LensPanel>` | `data-lens="panel"` | 弹性面板 |
| `<LensDragSurface>` | `data-lens="lens"` | 自由透镜 |
| `<LensCardList>` | `data-lens="card-list"` | 透镜卡片列表 |
| `<LensProgress>` | `data-lens="progress"` | 光导进度条 |
| `<LensDropSelect>` | `data-lens="drop-select"` | 凹槽吸附选择 |
| `<LensXYSlider>` | `data-lens="xy-slider"` | 二维滤镜滑块 |

---

## 和 Tailwind CSS 一起用

**可以共存，基本互不干扰。** 实测版本：Tailwind **4.3.5**（`tailwindcss` + `@tailwindcss/vite`）。

### 为什么不会冲突

Lens 的 CSS 有两个关键设计：

1. **所有选择器都带 `.lg-` 前缀**，只匹配自己的元素
2. **没有任何元素级重置** —— 不碰 `body` / `html` / `*` / `button` / `input` / `a`

所以 Tailwind 的 preflight 和工具类不会影响 Lens，Lens 也不会影响 Tailwind。

### 接入

```bash
pnpm add -D tailwindcss@4 @tailwindcss/vite@4
```

```js
// vite.config.js
import tailwind from '@tailwindcss/vite';

export default {
  plugins: [react(), tailwind()],
};
```

```css
/* index.css —— Tailwind 先，Lens 后 */
@import 'tailwindcss';
@import '@lens/react/styles.css';   /* 或 @lens/css/lens.css */
```

```jsx
import {LensStage, LensButton} from '@lens/react';

<div className="grid gap-4 p-6">
  {/* 布局用 Tailwind */}
  <button className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
    纯 Tailwind
  </button>

  {/* 控件用 Lens */}
  <LensStage material="thick" scene="aurora">
    <LensButton onPress={save}>Lens 按钮</LensButton>
  </LensStage>
</div>
```

分工：**Tailwind 管布局和页面元素，Lens 管控件本身。**

### 实测数据（Tailwind 4.3.5）

| 检查项 | 结果 |
| --- | --- |
| `bg-blue-600` | `oklch(0.546 0.245 262.881)` ✓ |
| `rounded-lg` / `px-4 py-2` | `8px` / `8px 16px` ✓ |
| Lens 按钮高度 / 圆角 / 字号 | `44px` / `999px` / `14px` ✓ |
| Lens 开关宽 / 拇指位置 | `72px` / `left:6px width:30px` ✓ |
| 开关交互 | `false → true` ✓ |
| 无 WebGL 降级（`.fallback`） | `blur(9.76px)` + 0.85 白底，正常 ✓ |

### 踩过的坑（已修，且有断言）

`packages/core/components.css` 里原先有两条**没加作用域**的焦点规则：

```css
/* 修复前 —— 会污染整个宿主页面 */
[data-lg-input=keyboard] :is(button,input,…):focus { outline: 3px solid … }
[data-lg-input=pointer] :focus { outline: none !important }
```

一旦启用 `bindKeyboardFocus`，舞台元素会带上 `data-lg-input`，于是**宿主所有元素的焦点环被改写或抹掉** —— `!important` 直接压过 Tailwind 的 `focus:ring-*`。

实测现象：

```
设置 data-lg-input=pointer 后，宿主 Tailwind 按钮：
  outlineStyle: none      ← 焦点环没了
```

已加 `.lg-stage` 前缀，现在只作用于舞台内部：

```
宿主 Tailwind 按钮：outlineStyle: auto   ✓ 保住
舞台内按钮：outline: solid 3px           ✓ 仍生效
```

> 第一次改的时候这里还留了一个坑：`.lg-stage` 和注释块写在同一行，浏览器把整串解析成 `.lg-stage .lg-stage[data-lg-input=keyboard] …`（多了一层后代组合），单层舞台**永不匹配**。现在注释独立成块，`pnpm test` 里有一条不变量断言：core 的 CSS 不许出现 `.lg-stage/*`（选择器被注释截断的形态）。

### 两个使用注意

**1. 别用 Tailwind 改 Lens 控件自身的尺寸**

```jsx
// ✗ 不建议：className 现在会透传到控件根元素（会和 core 的材质尺寸打架）
<LensButton className="h-10 px-2">保存</LensButton>

// ✓ 尺寸由 core 的 CSS 决定，要改就覆盖变量
<LensStage style={{'--lg-space-lg': '20px'}}>…</LensStage>
```

`className` / `style` 会增量同步到控件根元素（core 自己的类名不会被覆盖，删掉的属性也会撤销）—— 用于外部布局定位可以，改控件本身的尺寸请走 CSS 变量。

**2. `backdrop-blur-*` 到底会不会改材质？实测结论：普通工具类不会，`!important` 会叠加**

材质模糊有两条通路，先把它们分开：

| 通路 | 模糊从哪来 | 谁管它 |
| --- | --- | --- |
| WebGL（正常） | 着色器里的 `material.blur`（`thick`/`soft`/`clear`） | `.webgl-ready .lg-surface{backdrop-filter:none}` 把 CSS 侧关掉 |
| 降级（无 WebGL） | `--lg-fallback-blur`（由 `material` 算出，`thick` = `9.76px`） | `.fallback .lg-surface{backdrop-filter:blur(var(--lg-fallback-blur))}` |

实测（Edge + 真 WebGL，`preview/dist.html` 同源探针）：

| 场景 | `getComputedStyle(btn).backdropFilter` | 结论 |
| --- | --- | --- |
| WebGL 通路 + `.backdrop-blur-lg` | `none` | 1 个类的工具类被 2 类选择器压住，**不影响材质** |
| 降级通路 + `.backdrop-blur-lg` | `blur(10px)`（= `--lg-fallback-blur: 9.76px` 的取整） | 同上，材质值仍是 `material` 算出来的 |
| 降级通路 + `.backdrop-blur-lg` **带 `!important`** | `blur(16px)` | **真的覆盖**（Tailwind 的 `!backdrop-blur-lg` 或内联 `style`） |
| WebGL 通路 + 同一条 `!important` | `blur(16px)` | **会给 WebGL 画面上再叠一层 CSS 模糊** —— 这才是要避开的坑 |

所以：改模糊请换 `material`；在 Lens 控件上写 `backdrop-blur-*` 要么无效（普通类），要么和 WebGL 材质叠加（`!important`/内联）。需要额外的背景模糊，请包一层宿主自己的容器，不要加在 `.lg-surface` 上。

### 验证页

`preview/tw-test.html` —— 左栏纯 Tailwind、右栏 Lens 控件，`pnpm dev` 后访问 `/tw-test.html`。

---

## props 生效规则

core 的 `createComponent(name, props)` **只在构造时读一次 props**，之后只有少数 setter。所以每个 prop 只有两种命运：

| 类别 | props | 处理 |
| --- | --- | --- |
| 有 setter（受控值） | `value` `checked` `pressed` `disabled` | `sync` 调 handle 的 setter，不重建 |
| 能直写 DOM | `label` `title` `description` `placeholder` `caption` `motion` `className` `style` | 直接改属性/文本，不重建 |
| **只有该组件能直写** | `slider`: `min`/`max`/`step` · `button`: `variant`/`sound` · `drop-select` & `xy-slider`: `variant` · `progress`: `completionColor` · `notification`: `dismissLabel` | 同上，见 `rebuild.js` 的 `COMPONENT_LIVE` |
| **其余一律重建** | `icon` `options` `items` `unit` `wave` `selectionColor` `onLabel` `offLabel` `xLabel` `yLabel` `min`/`max`/`step`（非 slider）… | 变化时销毁重建 |

唯一的判定依据是 `packages/react/src/rebuild.js`（`LIVE_PROPS`）：**没进能力表的 prop 一律走重建**，所以不会再有"改了既不重建也不生效"的死参数。重建会丢一次弹簧/焦点，但保证正确。

> 这张表以前是**一张全局白名单**，对 18 个组件都声称"能直写 DOM"。实际只有 slider 有 `input[type=range]`；`disabled` 对 12 个非表单根元素完全无效；`dismissLabel`/`onLabel`/`offLabel`/`xLabel`/`yLabel` 连一行写入代码都没有 —— 全是静默失效。现在：
> 1. 能力表按组件拆开；
> 2. 这 12 个 core 组件都补了 `setDisabled()`（写 `aria-disabled` + `data-disabled` + 事件守卫，视觉态由 `.lg-stage [data-disabled=true]` 统一给）；
> 3. `sync.js` 有一条告警通道：某 prop 登记为热写但 `sync` 里没有写入实现时，`console.warn` 一次，不再静默。

**受控语义**：传 `value`/`checked`/`pressed` 就是受控；不传就是非受控，控件自己维护状态。

---

## 运行时选项与边界（Electron / iframe / 多舞台）

`createGlassSystem(stage, options)` 的选项（带 ★ 的是本轮新增，默认值都保持旧行为）：

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| `material` / `scene` / `artwork` / `motion` / `elasticity` / `audio` | — | 同前 |
| `onFallback(error)` | — | WebGL 不可用 / 构造失败 / **被 GPU 预算挤掉** 都会走这里 |
| `onBudget(state, detail)` | — | ★ 预算状态变化：`'denied' \| 'granted' \| 'released'`，`detail = {limit, visible}` |
| `eviction` | `'viewport'` | ★ 槽位淘汰策略（见下） |
| 返回值 `.degraded` | `false` | ★ 构造失败时返回一个可继续调用的降级实例（`renderer` 为 `undefined`，方法都是 no-op） |

**GPU 槽位预算**：一个页面（含同源 iframe）共享 6 个 WebGL 舞台。超过时多出来的舞台 `canvas.hidden + data-gpu-state=idle + fallback`，不会抛错。被挤掉的舞台：

- 收到 `onBudget('denied', {limit, visible})`；
- 同时收到 `onFallback(error)`，其中 `error.code === 'LENS_GPU_BUDGET'`、`error.budget === true`、`error.limit / error.visible` —— 只监听 `onFallback` 的旧宿主也能察觉，且**不会**被当成"浏览器没有 WebGL"的重复误判（预算拒绝只走这一条）。

**淘汰策略 `eviction`**（★ 新增，默认维持现状）：

| 值 | 行为 | 实测（8 舞台 / 预算 6） |
| --- | --- | --- |
| `'viewport'`（默认） | 按可见面积比 − 距视口中心距离排序，留下最"显眼"的 6 个 | 先有 6 个满预算，再在顶部插 2 个 → **老的被踢 2 个**（`after=[T,T,T,T,F,F] new=[T,T]`） |
| `'insertion'` | 可见的舞台按**注册顺序**发牌（先到先得） | 同样插 2 个 → **老的全留**（可见的仍 ready），新舞台 idle（`new=[T,F]`，空出的槽位才给新来的） |
| `(a, b) => number` | 自定义比较器（参数是内部 lease，`a.priority()` 可读）；抛错回退到 viewport 顺序 | 单测覆盖 |

> **长页避坑**：默认的 `'viewport'` 下，页面很长时**新插入的舞台可能先被判 idle**（它离视口中心远，而顶部/中部已激活的舞台更"显眼"）。规避办法：① 需要"新来的优先"就给 `createGlassSystem(…, {eviction:'insertion'})`；② 弹窗/切页后的舞台等滚到可见区会自动恢复；③ 或监听 `onBudget('denied')` 自己决定。`eviction` 是页面级设置（同一页面里最后一次传入的值生效）。

**iframe / `<webview>` / 多 realm（M-18）**：`createGlassSystem` / `GlassRenderer` / `JellyController` 里的 `window`、`document`、`matchMedia`、`requestAnimationFrame`、`getComputedStyle`、`DOMMatrix`、`ResizeObserver` 全部取自 **stage 自己的 `ownerDocument.defaultView`**，不再用模块全局。所以「父窗口加载 core、往 iframe 里的 stage 建 system」时，拖拽、失焦取消、resize 重排、可见性切换都能收到（实测：iframe 内拖拽后 `--jelly-matrix` 偏离单位矩阵、`data-held` 在 iframe window blur 后释放）。

> 边界：`createComponent(name, props)` 这类**组件工厂**仍用模块自己的 `document` 建 DOM（它们不接收宿主元素）。要在 iframe 里用组件，请让脚本在**那个 iframe 的 realm 里**加载 core；或者把 `@lens/css` 的 `mount(iframeDoc)` 在 iframe 内调用。
>
> 跨 realm 追加（父窗口 `createComponent` → `append` 进同源 iframe）也能用：元素被收养后 `ownerDocument` 就是 iframe 的文档；`menu` 的「点外部关闭」在**每次打开时**按 `el.ownerDocument` 绑定，iframe 内点外部可以关闭（E-02）。

**音频（M-05 / G4）**：`<LensStage>` **不在挂载时**创建 AudioContext。等第一次真实交互（`pointerdown` / `pointerenter` / `keydown`，各只触发一次）才预热，所以没有用户手势的页面不会再出现 `AudioContext was not allowed to start`。`sound.enabled === false` 时不预热。`GlassSound` 的 `play()` 之前 `sound.context === null`（实测）。

**非法数值（M-23）**：`jelly.setIntensity(NaN)`、`jelly.target(el, NaN)`、`jelly.pulse(el, Infinity)` 会被忽略并 `console.warn` 一次；`clamp` / `jellyMatrix` / `Spring.step` / `togglePose` 内部也保证输出有限 —— `--jelly-matrix` 里不会再出现 `matrix(NaN…)`。

**几何缓存（M-22）**：渲染器只在布局变脏时全量 `readGeometry()`（DOM 变更 / resize / 滚动 / hover 进出），动画窗口内只重测抖动矩阵变过的元素（`refreshMovingGeometry()`），不再每帧 `getComputedStyle` 全部 `[data-glass]`。实测（40 个玻璃面、8 个拖拽体、300 帧）：`getComputedStyle` 调用 **72,300 → 0**，300 帧几何更新耗时 **252.4ms → 60.1ms（−76%）**。

**组件契约**

- `defineComponent(name, factory)`：名字必须匹配 `^[a-z][a-z0-9-]*$`，**重复注册抛 TypeError**（L-15 保持严格：同一份 core 以两个实例进包会导入期就抛，而不是静默覆盖）。
- `apiRef`（React）：组件卸载后 `apiRef.current` 会被置为 `null`（L-01），不会再拿到已 destroy 的 handle。
- `structuralKey`（React）：遇到循环引用/不可序列化的 props 会 `console.warn` 一次并返回哨兵 key（L-05），不再静默返回 `''`。
- `@lens/core` 的 `exports`（M-25）包含：`.`、`./tokens`、`./tokens.css`、`./components.css`、`./catalog.css`、`./showcase.js`、`./showcase-charts.js`、`./showcase.css`、`./showcase-records.css`、`./optical-demo.js`、`./optical-demo.css`、`./card-list`、`./package.json`。

---

## 在 Electron 里用

以下结论都在真实 Electron 渲染进程里实测过（`file://`、`contextIsolation:true`、`nodeIntegration:false`、`sandbox:true`、`webSecurity:true`）：

1. **`file://` 直接能跑，不需要额外产物。** ES module 在 Electron 里不受普通 Chrome 的 `file://` CORS 限制，`<script type="module" src="./lens.js">` 和 `import` 都正常（`dist/css` 在 `file://` 下 3 个控件挂载、0 占位、WebGL active）。不需要 IIFE/UMD 构建。
2. **版本下限：建议写 Electron 24+。** 能跑的最低是 Chromium 90（Electron 13+，由 `AbortSignal in addEventListener` 决定——低于它监听器不会随组件销毁）；**完整视觉要 Chromium 111（Electron 24+）**，由 `color-mix()` 决定。`color-mix` 现在有前置 `color:` 兜底（选中胶囊的文字色在旧 Chromium 上回退为 `var(--lg-optical-color, #52bb83)`，不再整条声明丢失），所以旧版只是颜色略不同，不是坏掉。
3. **CSP 不用放松。** `script-src 'self'` 够用；`style-src` **连 `unsafe-inline` 都不需要**——库不注入 `<style>`、不用 `eval`/`new Function`，写 CSS 变量走 `style.setProperty()`（CSSOM 不受 CSP 约束，`--lg-fallback-blur` / `--lg-range-fill` / `--lg-optical-color` 都正常）。官方 `dist/css/demo.html` 也已是外链脚本 `demo.js` + 外链 `demo.css`，页面里没有内联 `<script>`/`style` 属性，严格 CSP 下零违规挂载（`script-src 'self'; style-src 'self'` 实测：buttons=1 / switches=1 / sliders=1 / placeholders=0 / canvas=1 / gpu=active）。
4. **零外部请求，断网可用。** 页面只请求 `demo.html` / `lens.css` / `lens.js`（以及 `demo.js` / `demo.css`）；没有 CDN、字体、图片外链，断网加载结果与联网一致。
5. **一页最多 6 个舞台有玻璃效果**（同源 iframe 共享预算），超出部分 `idle` 降级（无 WebGL 玻璃、功能不变）。监听 `onBudget('denied')` 或 `onFallback`（`error.code === 'LENS_GPU_BUDGET'`）可感知；多窗口（多个 `BrowserWindow`）各算各的 6 个。
6. **`--no-sandbox` 不要加进生产构建。** 那是本机环境的绕行（`ELECTRON_RUN_AS_NODE=1` 被 shell 继承、默认 profile 目录不可写）；`webPreferences` 保持 `sandbox: true` / `contextIsolation: true` / `nodeIntegration: false` 即可。
7. **React 版必须由宿主打包，不能像 css 版那样直接 `<script>` 引入。** `dist/react/index.js` 把 `react` / `react-dom` 留成 external（bare import；core 已内联），在 `file://` 下直接 import 会得到 `Failed to resolve module specifier "react"`。用 Vite/esbuild 把宿主入口连同 React 打成**一个** ESM 文件（实测约 1.1 MB）即可在 `file://` 下直接跑。

---

## 单一源校验

闸门比的是**源**，不是两个产物互相印证（两个产物都由同一段代码从 core 拼出，自己比自己没有意义）。`scripts/lib/single-source.mjs` 做三件事：

1. **产物逐字节等于源**：`dist/css/lens.css` 与 `dist/react/styles.css` 去掉生成器写的**正好两行**注释头后，必须逐字节等于 `packages/core/tokens.css + '\n\n' + components.css`（按行数剥离，不按前缀匹配 —— 否则一行 `/* @lens/css */ .lg-button{…}` 就能被"洗白"）。
2. **适配包不许有样式**：`packages/css/src/**` 与 `packages/react/src/**` 里，`.css` 只允许注释和 `@import`，`.js` 不许出现 `createElement('style')` / `new CSSStyleSheet` / `adoptedStyleSheets` / `insertRule` / `replaceSync`。
3. **两边都跑**：`build:css` 校验自己那个产物，`build:react` 校验两个产物都等于同一份源 —— 单独跑任何一个都拦得住。

```
$ pnpm build
✓ dist/css/lens.css 逐字节等于 packages/core/{tokens,components}.css
✓ dist/react/styles.css 逐字节等于 packages/core/{tokens,components}.css
✓ 单一源校验通过（源无本地样式 + 产物逐字节等于 core）
```

失败会列清楚是哪个文件、第几行、期望与实际的片段，并以非 0 退出码结束。

---

## 验证结果

可复现的只有下面两条（都能在仓库里直接跑）：

| 命令 | 校验内容 |
| --- | --- |
| `pnpm test` | catalog 每项都有同名具名导出；两个产物等于同一份源；适配包零样式；core CSS 选择器没被注释截断；21 条 CSS 纪律规则（CSS 纪律 / 文件 / README / license / 脚本 / 演示页，含每条规则的反例注入自测） |
| `pnpm build` | 双产物重建 + 单一源闸门（源 lint + 逐字节比对） |

`preview/` 是**人工并排演示**（两个 demo 都通过 vite alias 加载 `packages/*/src`），不是隔离证据：左栏 css 版的样式实际由同一套模块注入，把右栏 abort 掉左栏就会掉样式。要看产物行为请直接开 `dist/css/demo.html`。

---

## 目录

```
lens-ui/
├─ package.json                  ← 脚本：dev / build / build:css / build:react / test
├─ packages/
│  ├─ core/                      ← 唯一源（零框架依赖，web 运行时）
│  │  ├─ index.js                ← 公共出口（re-export 下面这些）
│  │  ├─ index.d.ts              ← 类型（GlassSystem / JellyController / GlassSound …）
│  │  ├─ package.json            ← exports：tokens / *.css / showcase* / optical-demo / card-list
│  │  ├─ tokens.css · tokens.js · tokens.json   ← 设计令牌（build-tokens.mjs 生成前两者）
│  │  ├─ build-tokens.mjs        ← 由 tokens.json 生成 tokens.css / tokens.js
│  │  ├─ components.css          ← 所有控件样式（唯一一份）
│  │  ├─ components.js           ← 基础控件工厂 + bindSwitch / bindChoiceGroup / defineComponent
│  │  ├─ component-catalog.js    ← 组件清单 + reactName（React 侧的唯一名字来源）
│  │  ├─ component-patterns.js   ← icon-button / toggle-tile / tabs / dock / menu
│  │  ├─ optical-components.js   ← progress / drop-select / xy-slider
│  │  ├─ card-list.js            ← card-list（卡片列表，含自动滚动）
│  │  ├─ runtime.js              ← createGlassSystem（舞台装配、预算回调、DOM 回滚）
│  │  ├─ sound.js                ← GlassSound / 合成音效 / bindControlSounds
│  │  ├─ focus.js                ← 输入模态与焦点环（键盘/指针）
│  │  ├─ catalog.css · catalog.js← 组件目录页（示例用）
│  │  ├─ showcase.js · showcase-charts.js · showcase.css · showcase-records.css  ← 展示资产
│  │  ├─ optical-demo.js · optical-demo.css                                      ← 光学演示页
│  │  ├─ examples/               ← basic.html / optics.html / basic.js / optics.js / typed.ts
│  │  ├─ internal/
│  │  │  ├─ renderer.js          ← WebGL2 折射渲染器（realm 化的 canvas 循环）
│  │  │  ├─ jelly.js             ← 手势/弹簧控制器（JellyController）
│  │  │  ├─ jelly-physics.js     ← Spring / clamp / jellyMatrix / boundDrag（含 NaN 守卫）
│  │  │  ├─ context-budget.js    ← 共享 GPU 槽位预算（淘汰策略 + 回调）
│  │  │  ├─ lens-surface.js      ← 共享的透镜表面构造
│  │  │  ├─ optics.js · optical-motion.js ← 光学状态与拖拽运动
│  │  │  ├─ chart-glass.js · records-glass.js · showcase-data.js ← 展示组合
│  │  ├─ README.md / COMPONENTS.md / INTERACTIONS.md / VERIFICATION.md / SHOWCASE.md
│  │  │  └─ ⚠️ 这五份是**上游历史文档**（顶部有横幅），命令与数字以本 README 为准
│  │  └─ SCOPE.md / DESIGN.md / CONTEXT.md  ← 设计与术语（同样来自上游）
│  ├─ css/
│  │  ├─ package.json            ← @lens/css（main = src/index.js）
│  │  └─ src/
│  │     ├─ index.js             ← data-* → core 工厂（含 READERS 映射 + mount 隔离）
│  │     └─ lens.css             ← 仅 bundler 可用的样式入口（裸 @import，见文件头）
│  └─ react/
│     ├─ package.json            ← @lens/react
│     └─ src/
│        ├─ index.js             ← 包出口（re-export 具名组件 + core 精选）
│        ├─ components.js        ← 遍历 catalog 生成组件（含 asText / className 透传）
│        ├─ named.js             ← 18 个具名导出（测试断言覆盖率）
│        ├─ core.js              ← useLensComponent / useLatest / structuralKey / realm 安全 effect
│        ├─ rebuild.js           ← 热写能力表（LIVE_PROPS）→ rebuildKey
│        ├─ sync.js              ← props → handle（setter / 直写 / 告警通道）
│        ├─ stage.js             ← <LensStage>（WebGL 舞台 + 首次交互才预热音频）
│        ├─ portal.js            ← React 子节点进 core 元素（锚点重挂 + 无 slot 注入）
│        └─ styles.css           ← 样式入口（@import core 两份）
├─ preview/
│  ├─ index.html · css-demo.js · react-demo.jsx   ← 双产物对比（vite，src 版）
│  ├─ dist.html                                   ← **真产物**演示（只需静态服务器，仓库根为根）
│  ├─ tw-test.html · tw.css                       ← Tailwind 共存验证页
│  └─ vite.config.js                              ← 5197（根是 preview/；dist.html 不靠它）
├─ scripts/
│  ├─ build-css.mjs              ← @lens/css 产物（先 esbuild 再写 CSS + 回读 + 闸门）
│  ├─ build-react.mjs            ← @lens/react 产物（absWorkingDir 锚死 + 双产物闸门）
│  └─ lib/
│     ├─ single-source.mjs       ← 单一源闸门（产物=源 + 适配包零样式 lint）
│     └─ dist-manifest.mjs       ← 给 dist/ 生成 package.json
├─ tests/                        ← node --test（90 例 / 7 个文件，全部绿）
│  ├─ named-exports.test.mjs     ← catalog ↔ 具名导出（含 index.js 的 re-export）
│  ├─ css-readers.test.mjs       ← catalog ↔ @lens/css READERS
│  ├─ single-source.test.mjs     ← 闸门逻辑 + 产物=源 + 焦点环不变量
│  ├─ runtime-invariants.test.mjs← M-23 NaN 守卫 / C3 淘汰策略 / L-05 循环引用告警
│  ├─ lib/gate.mjs               ← 21 条 CSS 纪律规则的规则引擎（规则本体）
│  ├─ gate.test.mjs              ← 21 条规则在仓库上的现行结果（已知缺陷基线）
│  └─ gate.selftest.test.mjs     ← 每条规则的反例注入自测
└─ dist/                         ← 构建产物，已入库、勿手改（css/{lens.js,lens.css,demo.html,demo.js,demo.css,package.json}、react/{index.js,styles.css,package.json}）
```

> `.tmp/` 与 `node_modules/` 不在树里。

---

## 与旧版本的关系

`lens-react/` 和 `lens-css/` 是这次重组前的两套独立实现，**已被 `lens-ui/` 取代**。它们保留在原处作为历史参考，不再维护。

`lens-ui/packages/core` 取自 `design-systems/lens/lab/design-system`（版本 `1.1.0-showcase.1`），**是本仓库维护的 fork，不是未改动的上游**。相对上游的本地改动：

| 文件 | 改动 |
| --- | --- |
| `components.css` | ① 焦点环规则从无作用域改为 `.lg-stage` 前缀，并修掉注释截断选择器的事故；② 新增 `.lg-stage [data-disabled=true]` 视觉态 |
| `components.js` / `component-patterns.js` / `optical-components.js` / `card-list.js` | 12 个非表单根元素的控件补 `setDisabled()` |
| `component-catalog.js` | 每项新增 `reactName`（React 组件名的唯一源） |
| `sound.js` | 未知 cue 返回 `false` 而不是 rejected promise；`playFor` 兜住 rejection |
| `focus.js` | AltGr 组合键不再被 `altKey` 一票否决 |
| `runtime.js` | free lens 的 `aria-valuenow` 夹到 0..100 |
| `showcase-records.css` | `--lg-motion-spring` → `--lg-ease-spring`（前者不存在） |

同步上游时需要保留这些改动，否则 `pnpm test` 会失败（具名导出、单一源、焦点环不变量）。

---

## 许可

MIT。见 [`LICENSE`](LICENSE)。
