import {GlassRenderer} from './internal/renderer.js';
import {JellyController} from './internal/jelly.js';
import {GlassSound,bindControlSounds} from './sound.js';
import {tokens,resolveMaterial} from './tokens.js';
import {bindKeyboardFocus} from './focus.js';

/**
 * 建立一个舞台的玻璃系统。
 *
 * 选项（新增的都可选，默认维持原有行为）：
 *   canvas / material / scene / artwork / motion / elasticity / audio
 *   onFallback(error)          降级回调。WebGL 不可用、构造失败、**GPU 预算拒绝**都会走这里；
 *                              预算拒绝的 error 带 `code:'LENS_GPU_BUDGET'` + `budget:true`，
 *                              宿主可据此区分（M-21）。
 *   onBudget(state,detail)     预算状态变化：'denied' | 'granted' | 'released'（C3）
 *   eviction                   GPU 槽位淘汰策略（C3）：
 *                               'viewport'（默认，按可见面积/距视口中心排序，维持现状）
 *                               'insertion'（先到先得：长页里新插入的舞台不会把已激活的踢掉）
 *                               (a, b) => number（自定义比较器，参数是内部 lease 对象，含 priority()）
 */
export function createGlassSystem(stage,{canvas,material='thick',scene='aurora',artwork,motion=false,elasticity=tokens.motion.elasticity,audio={},onFallback=()=>{},onBudget,eviction,onState}={}){
  if(!stage||!stage.querySelector)throw new TypeError('A stage element is required');

  /* ---------------- 记录「我们改了什么」，失败与 destroy 都能原样还原（M-17 / L-22） ---------------- */
  const previous={
    classes:['lg-stage','webgl-ready','fallback'].map(name=>[name,stage.classList.contains(name)]),
    scene:stage.getAttribute('data-scene'),
    blur:stage.style.getPropertyValue('--lg-fallback-blur'),
    canvasStyles:null,
    canvasClass:false,
    canvasAriaHidden:null,
    canvasHidden:null,
    canvasGpu:null,
  };
  const ownsCanvas=!canvas;
  let renderer,jelly,sound,unbind,unbindFocus,abort,media,observers=[];

  /** 反做所有 DOM 改动；可重入（构造失败与 destroy 共用）。 */
  const restore=()=>{
    if(previous.canvasStyles&&!ownsCanvas&&canvas){
      for(const [key,value] of Object.entries(previous.canvasStyles)){if(value)canvas.style[key]=value;else canvas.style.removeProperty(key);}
      if(!previous.canvasClass)canvas.classList.remove('lg-canvas');
      if(previous.canvasAriaHidden===null)canvas.removeAttribute('aria-hidden');else canvas.setAttribute('aria-hidden',previous.canvasAriaHidden);
      if(previous.canvasHidden===null)canvas.removeAttribute('hidden');else canvas.hidden=previous.canvasHidden;
      if(previous.canvasGpu===null)delete canvas.dataset.gpuState;else canvas.dataset.gpuState=previous.canvasGpu;
    }
    for(const [name,had] of previous.classes)if(!had)stage.classList.remove(name);
    if(previous.scene===null)stage.removeAttribute('data-scene');else stage.setAttribute('data-scene',previous.scene);
    if(previous.blur)stage.style.setProperty('--lg-fallback-blur',previous.blur);else stage.style.removeProperty('--lg-fallback-blur');
  };

  try{
    canvas ||= stage.ownerDocument.createElement('canvas');
    previous.canvasClass=canvas.classList.contains('lg-canvas');
    previous.canvasAriaHidden=canvas.getAttribute('aria-hidden');
    previous.canvasHidden=canvas.hasAttribute('hidden')?canvas.hidden:null;
    previous.canvasGpu=canvas.dataset.gpuState??null;
    previous.canvasStyles={position:canvas.style.position,inset:canvas.style.inset,width:canvas.style.width,height:canvas.style.height,zIndex:canvas.style.zIndex,pointerEvents:canvas.style.pointerEvents};
    canvas.setAttribute('aria-hidden','true');canvas.classList.add('lg-canvas');
    // 画布的定位以前只靠 .lg-canvas 这条 CSS。样式表没加载/被 CSP 挡掉时，
    // canvas 会参与正常流：resize() 把 stage 高度写进 canvas 属性 → canvas 变高 →
    // stage 更高 → 正反馈，页面被撑到几千 px。内联这几条让它永远脱流。
    Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'-1',pointerEvents:'none'});
    if(ownsCanvas)stage.prepend(canvas);
    stage.classList.add('lg-stage');stage.dataset.scene=scene;
    const initialMaterial=resolveMaterial(material);stage.style.setProperty('--lg-fallback-blur',`${4+initialMaterial.blur*24}px`);

    // M-21：预算拒绝也广播到 onFallback（带可区分的标记），只监听 onFallback 的宿主也能察觉。
    const budget=(state,detail)=>{
      onBudget?.(state,detail);
      if(state!=='denied')return;
      const error=new Error(`Lens GPU budget denied: ${detail?.visible??0} visible stages share ${detail?.limit??0} slots`);
      error.code='LENS_GPU_BUDGET';error.budget=true;error.limit=detail?.limit;error.visible=detail?.visible;
      try{onFallback(error);}catch{/* 宿主的回调不该打断我们的初始化 */}
    };

    try{renderer=new GlassRenderer(canvas,stage,{...initialMaterial,scene,artwork,motion,onBudget:budget,eviction,onState});}
    catch(error){stage.classList.add('fallback');onFallback(error);}

    const doc=stage.ownerDocument??globalThis.document,win=doc?.defaultView??globalThis;
    jelly=new JellyController(stage,renderer,{intensity:elasticity});
    sound=new GlassSound(audio);
    unbind=bindControlSounds(stage,sound);
    unbindFocus=bindKeyboardFocus(stage);
    abort=new win.AbortController();
    // 没有 matchMedia 的环境（老 webview / 测试桩）不该让整个舞台失败：
    // 用一个「永不变化、不匹配」的桩，减少动效偏好退化成默认值。
    const reduceQuery='(prefers-reduced-motion: reduce)';
    media=(()=>{try{return win.matchMedia(reduceQuery);}catch{return {matches:false,addEventListener(){},removeEventListener(){}};}})();
    renderer?.setMotionSource(jelly);

    const signal=abort.signal;media.addEventListener('change',event=>{jelly.reduced=event.matches;if(renderer){renderer.reducedMotion=event.matches;renderer.invalidate();}},{signal});
    const mount=(root=stage)=>{
      const all=selector=>[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
      // 组件被 React 重建/宿主移除后，jelly body 不会自己消失：Map 持有元素引用，
      // 每帧仍会遍历它（getClientRects 为空 → continue）。每次 mount 顺手剪掉
      // 已经离开文档的 body，长时间开着的页面不会线性增长。
      for(const element of [...jelly.bodies.keys()])if(!element.isConnected)jelly.unregister(element);
      for(const el of all('[data-lg-drag]'))if(!jelly.bodies.has(el)){
        const mode=el.dataset.lgDrag;jelly.register(el,{mode,maxTravel:mode==='free'?Infinity:el.matches('button')?18:75});
        if(mode==='free'){
          // 父容器 clientWidth 为 0 时（未布局 / 隐藏）比值会发散，必须夹到 0..100。
          const update=()=>{const body=jelly.bodies.get(el),parent=el.parentElement,clamp=value=>Math.max(0,Math.min(100,value)),x=clamp(Math.round((.5+body.x.target/Math.max(1,parent.clientWidth))*100)),y=clamp(Math.round((.5+body.y.target/Math.max(1,parent.clientHeight))*100));el.setAttribute('aria-valuenow',String(x));el.setAttribute('aria-valuetext',`X ${x}%, Y ${y}%`);};
          jelly.bodies.get(el).onPosition=update;
          update();
          el.addEventListener('keydown',event=>{const delta={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16],Home:[0,0]}[event.key];if(!delta)return;event.preventDefault();const b=jelly.bodies.get(el),p=el.parentElement,maxX=Math.max(0,(p.clientWidth-el.offsetWidth)/2-22),maxY=Math.max(0,(p.clientHeight-el.offsetHeight)/2-22);jelly.target(el,event.key==='Home'?0:Math.max(-maxX,Math.min(maxX,b.x.target+delta[0])),event.key==='Home'?0:Math.max(-maxY,Math.min(maxY,b.y.target+delta[1])));update();},{signal});
        }
      }
      for(const el of all('[data-lg-component=switch]')){
        const thumb=el.querySelector('[data-glass=thumb]');if(jelly.bodies.has(thumb))continue;
        jelly.register(thumb,{source:el,mode:'toggle',onCommit:checked=>el.dispatchEvent(new CustomEvent('lg:set',{detail:{value:checked,emit:true}}))});
        const sync=()=>jelly.target(thumb,el.getAttribute('aria-checked')==='true'?jelly.toggleTravel(el):0);el.addEventListener('lg:sync',sync,{signal});sync();
      }
      for(const el of all('[data-lg-component=slider]')){
        const input=el.querySelector('input'),thumb=el.querySelector('.lg-slider-thumb');if(jelly.bodies.has(thumb))continue;
        jelly.register(thumb,{source:input,mode:'range'});const sync=()=>{const p=(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min));jelly.target(thumb,(input.clientWidth-24)*p);el.style.setProperty('--lg-range-fill',`${p*100}%`);};
        input.addEventListener('lg:sync',sync,{signal});const observer=new win.ResizeObserver(sync);observer.observe(input);observers.push(observer);sync();
      }
      for(const el of all('[data-lg-segments]')){
        const indicator=el.querySelector('.lg-segment-indicator'),bar=el.querySelector('.lg-segment-bar');if(jelly.bodies.has(indicator))continue;
        const buttons=()=>[...bar.querySelectorAll('button')].filter(button=>!button.disabled);
        jelly.register(indicator,{source:bar,mode:'segment',segments:buttons,onCommit:button=>el.dispatchEvent(new CustomEvent('lg:set',{detail:{value:button.dataset.value,emit:true}}))});
        let placed=false;const sync=()=>{const button=bar.querySelector('[aria-selected=true],[aria-current]');if(!button)return;indicator.style.width=`${button.offsetWidth}px`;jelly.target(indicator,button.offsetLeft,0,{snap:!placed});if(button.offsetWidth)placed=true;};el.addEventListener('lg:sync',sync,{signal});sync();
      }
      renderer?.invalidate(300);return api;
    };
    const onSync=()=>renderer?.invalidate(400);
    stage.addEventListener('lg:sync',onSync,{signal});

    const api={renderer,jelly,sound,degraded:!renderer,mount,
      setMaterial:value=>{const next=resolveMaterial(value);stage.style.setProperty('--lg-fallback-blur',`${4+next.blur*24}px`);renderer?.set(next);},
      setScene:value=>{stage.dataset.scene=value;renderer?.set({scene:value});},
      destroy(){
        abort.abort();observers.forEach(o=>o.disconnect());observers=[];
        unbind?.();unbindFocus?.();sound?.destroy();jelly?.destroy();renderer?.destroy();
        if(ownsCanvas)canvas.remove();
        // L-22：把所有 DOM 改动还原到 createGlassSystem 之前的样子
        // （class / data-scene / --lg-fallback-blur / 外部 canvas 的内联样式与 dataset）。
        restore();
      }};
    mount();
    return api;
  }catch(error){
    // M-17：中途任何一步失败（JellyController/GlassSound/bindKeyboardFocus/matchMedia…），
    // 回滚已经做过的 DOM 改动，销毁半成品，报 onFallback，并返回一个「可继续用」的降级 api。
    try{abort?.abort();}catch{}
    try{observers.forEach(o=>o.disconnect());}catch{}
    try{unbind?.();}catch{}
    try{unbindFocus?.();}catch{}
    try{sound?.destroy();}catch{}
    try{jelly?.destroy();}catch{}
    try{renderer?.destroy();}catch{}
    try{if(ownsCanvas&&canvas?.parentNode)canvas.remove();}catch{}
    restore();
    try{onFallback(error);}catch{}
    const noop=()=>api;
    const api={renderer:undefined,jelly:undefined,sound:undefined,degraded:true,mount:noop,setMaterial:()=>{},setScene:()=>{},destroy:()=>{}};
    return api;
  }
}
