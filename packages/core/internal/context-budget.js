/** A shared budget includes ordinary glass, charts, records and same-origin frames. */
export class ContextBudget {
  constructor(limit=6){this.limit=limit;this.clients=new Set();}
  add(client){
    const entry={...client,active:false,denied:false};this.clients.add(entry);
    entry.destroy=()=>{this.clients.delete(entry);if(entry.active){entry.active=false;entry.suspend();}};
    return entry;
  }
  /**
   * 重新分配槽位。
   *
   * @param {'viewport'|'insertion'|Function} [eviction='viewport'] 淘汰策略（C3）：
   *   'viewport'  —— 默认，按可见面积比 − 距视口中心距离排序（保持既有行为）
   *   'insertion' —— 先到先得：可见的客户端按注册顺序拿槽位。长页里新插入的舞台
   *                  不会再把已经在用的舞台挤掉（代价是新舞台自己先 idle）
   *   function    —— 自定义比较器 (a, b) => number，参数是内部 lease（含 priority()）
   */
  update(eviction='viewport'){
    const scored=[...this.clients].map(entry=>({entry,rank:entry.priority()}));
    const visible=scored.filter(({rank})=>Number.isFinite(rank));
    let ranked=visible.slice().sort((a,b)=>b.rank-a.rank);
    if(eviction==='insertion')ranked=visible;                       // Set 的插入顺序即注册顺序
    else if(typeof eviction==='function'){
      try{ranked=visible.slice().sort((a,b)=>eviction(a.entry,b.entry));}
      catch(error){console.warn('Lens eviction comparator failed, falling back to viewport order',error);ranked=visible.slice().sort((a,b)=>b.rank-a.rank);}
    }
    const wanted=new Set(ranked.slice(0,this.limit).map(({entry})=>entry));
    // Release every departing lease before acquiring any new one.
    for(const entry of this.clients)if(entry.active&&!wanted.has(entry)){entry.active=false;entry.suspend();}
    for(const entry of wanted)if(!entry.active){entry.active=true;entry.activate();}
    // 名额不足导致的「可见但拿不到 context」以前完全静默（只写 dataset.gpu-state）。
    // 现在按状态变化通知一次，宿主才能区分「浏览器没有 WebGL」和「被预算挤掉」。
    const rankOf=new Map(ranked.map(({entry,rank})=>[entry,rank]));
    for(const entry of this.clients){
      const denied=!entry.active&&rankOf.has(entry)&&ranked.length>this.limit;
      if(denied&&!entry.denied){entry.denied=true;entry.onChange?.('denied',{limit:this.limit,visible:ranked.length});}
      else if(!denied&&entry.denied){entry.denied=false;entry.onChange?.(entry.active?'granted':'released',{limit:this.limit,visible:ranked.length});}
    }
  }
}

export function viewportPriority(host){
  const doc=host.ownerDocument,win=doc.defaultView;
  if(!host.isConnected||doc.hidden||!host.getClientRects().length)return -Infinity;
  const style=win.getComputedStyle(host);if(style.visibility==='hidden')return -Infinity;
  let rect=host.getBoundingClientRect(),left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(win.innerWidth,rect.right),bottom=Math.min(win.innerHeight,rect.bottom);
  if(right<=left||bottom<=top)return -Infinity;
  // A srcdoc lab must not retain GPU slots when its parent view is hidden.
  for(let current=win;current.frameElement;current=current.parent){
    const frame=current.frameElement,r=frame.getBoundingClientRect();
    if(!frame.getClientRects().length||current.parent.document.hidden||r.bottom<=0||r.top>=current.parent.innerHeight||r.right<=0||r.left>=current.parent.innerWidth)return -Infinity;
  }
  return (right-left)*(bottom-top)/(Math.max(1,rect.width*rect.height))-
    Math.abs((top+bottom)/2-win.innerHeight/2)/Math.max(1,win.innerHeight)*.01;
}

export function observeGPU(host,activate,suspend,onChange,eviction){
  const win=host.ownerDocument.defaultView;
  let owner=win;
  try{while(owner.parent!==owner&&owner.parent.document)owner=owner.parent;}catch{/* Cross-origin callers keep their own budget. */}
  const key=Symbol.for('lens.viewport-gpu-budget.v1');
  if(!owner[key]){
    const budget=new ContextBudget(6),documents=new Map();let frame=0;
    // 淘汰策略是页面级设置：任一 system 显式传入的值生效（后传覆盖先传）。
    const schedule=()=>{if(!frame)frame=owner.requestAnimationFrame(()=>{frame=0;budget.update(shared.eviction);});};
    // eviction 是页面级设置（默认 'viewport'，维持既有行为）。
    owner[key]={budget,documents,schedule,eviction:'viewport'};
  }
  const shared=owner[key],doc=host.ownerDocument;
  if(!('eviction' in shared))shared.eviction='viewport';
  if(eviction)shared.eviction=eviction;
  if(!shared.documents.has(doc)){
    const abort=new win.AbortController(),signal=abort.signal;
    doc.addEventListener('scroll',shared.schedule,{capture:true,passive:true,signal});
    doc.addEventListener('visibilitychange',shared.schedule,{signal});
    win.addEventListener('resize',shared.schedule,{passive:true,signal});
    shared.documents.set(doc,{count:0,abort});
  }
  const connection=shared.documents.get(doc);connection.count++;
  const lease=shared.budget.add({priority:()=>viewportPriority(host),activate,suspend,onChange});
  const resize=new win.ResizeObserver(shared.schedule);resize.observe(host);
  const intersection=new win.IntersectionObserver(shared.schedule);intersection.observe(host);
  let destroyed=false;
  const destroy=()=>{
    if(destroyed)return;destroyed=true;resize.disconnect();intersection.disconnect();lease.destroy();
    win.removeEventListener('pagehide',pagehide);
    if(!--connection.count){connection.abort.abort();shared.documents.delete(doc);}
    shared.schedule();
  };
  const pagehide=event=>{if(!event.persisted)destroy();};win.addEventListener('pagehide',pagehide);
  shared.schedule();
  return {get active(){return lease.active;},destroy,update:shared.schedule};
}
