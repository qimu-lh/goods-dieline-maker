// ===== 组装成品：板型 item · 预设 · 导入导引 =====
// 板型(plate) item 是'形状已定好的板'。刀线不从图形中提取，而是以规格（圆·矩形·圆角矩形）或导引文件(PNG/SVG)的
// 轮廓作为刀线。实现方式是把板形状合成进一张不透明图像并放入 S.img — 这样已有的流水线（蒙版→刀线→白墨→导出）
// 可以直接跑通。放进板里的图形按 contain 方式适配到板内，超出的部分被裁掉。导引 PNG 的透明孔（插槽·打孔）会直接成为刀线。

const PLATE_DEFAULT_SETTINGS={offset:'0',cornerRound:'1',fillHoles:false,gapClose:'0',smooth:'3',thresh:'128',bgmode:'alpha'}; // smooth 3：消除曲面板（圆·圆角矩形）的台阶，减少锚点。转角偏差在 0.06mm 以内（实测）

function newPlateItem(name,plate){ // plate: {tpl:'circle'|'rect'|'rrect'|'guide', w,h (mm), r (mm), guide:image, noart:bool}
  const it=newItem(name);it.kind='plate';it.role='panel';it.type='acrylic';
  it.plate=Object.assign({tpl:'rect',w:70,h:70,r:6,art:null,noart:false,guide:null},plate||{});
  Object.assign(it.settings,PLATE_DEFAULT_SETTINGS);
  return it;
}
function plateShapePath(ctx,p,w,h){ // 画布 px 坐标 (0,0)-(w,h) 内的板形状
  ctx.beginPath();
  if(p.tpl==='circle'){ctx.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);}
  else if(p.tpl==='rrect'){const r=Math.min(w/2,h/2,px(p.r||0));ctx.moveTo(r,0);ctx.arcTo(w,0,w,h,r);ctx.arcTo(w,h,0,h,r);ctx.arcTo(0,h,0,0,r);ctx.arcTo(0,0,w,0,r);ctx.closePath();}
  else{ctx.rect(0,0,w,h);}
}
// 重新合成板图像并写入 S(=it)。dpi 变化会改变尺寸，故在 prepareSource 中用戳记再次调用。
// item 的'插舌'宽度·厚度(mm)。板型取 plate.tab，图形型支架取插舌宽度设置
// n 个插舌的中心位置（相对板宽的比例 0..1）— 墙板与底板插槽调用同一函数，保证始终啮合
function tabFractions(n){n=Math.max(1,Math.min(6,n|0||1));const out=[];for(let i=0;i<n;i++)out.push((i+1)/(n+1));return out;}
function tabSpec(it){
  if(it.kind==='plate'&&it.plate&&it.plate.tab)return {w:it.plate.tab.w,t:it.plate.tab.t||3,edge:it.plate.tab.edge||'left',n:it.plate.tab.n||1,len:it.plate.w};
  if(it.kind==='art'&&it.type==='stand'&&it.img){const tw=+(it.settings.tabW||$('tabW').value)||15;return {w:tw,t:+(it.settings.acr||$('acr').value)||3};}
  return null;
}
// 接收插槽的板（底板·盖板）上插入的 item — slotsFrom:'auto' 时取所有带插舌的其他 item
function slotSources(it){
  const p=it.plate;if(!p||!p.slotsFrom)return [];
  const list=p.slotsFrom==='auto'?project.items.filter(x=>x!==it&&tabSpec(x)&&(!it.group||x.group===it.group)):p.slotsFrom.map(id=>project.items.find(x=>x.id===id)).filter(x=>x&&tabSpec(x));
  return list;
}
function slotKey(it){return slotSources(it).map(x=>x.id+':'+JSON.stringify(tabSpec(x))+':'+JSON.stringify((it.plate.slotAdj||{})[x.id]||0)).join('|');}
// 插槽位置计算 (mm, 板坐标)。板（侧板）在左·右边缘纵向排列，图形型（角色）在中间一行横向均匀分布
function slotLayout(it){
  const p=it.plate;const W=p.tpl==='art'?(p.artW||p.w):p.w,H=p.tpl==='art'?(p.artH||p.h):p.h;const srcs=slotSources(it);const out=[];
  const panels=srcs.filter(x=>x.kind==='plate'),chars=srcs.filter(x=>x.kind!=='plate');
  const margin=Math.max(4,Math.min(8,W*0.06));
  // 墙板依其立在底板哪条边(edge)：left/right = 纵向插槽，back/front = 横向插槽。在后角以 L 形相接是默认构型
  // 墙（板）通过边缘凸榫(edgeFingers)咬合，故此处只做列表（面板显示用）
  panels.forEach(x=>{const ts=tabSpec(x);out.push({id:x.id,edge:ts.edge||'left',w:ts.w,h:ts.t,n:ts.n,edgeNotch:true,cx:0,cy:0});});
  const n=chars.length;
  chars.forEach((x,i)=>{const ts=tabSpec(x);const cx=W*(i+1)/(n+1);const cy=H*(p.slotRow||0.62);out.push({id:x.id,cx,cy,w:ts.w,h:ts.t,vert:false});});
  for(const sl of out){if(sl.edgeNotch)continue;const adj=(p.slotAdj||{})[sl.id];if(adj){sl.cx+=adj.dx||0;sl.cy+=adj.dy||0;}}
  return out;
}
// 边缘结合规格 → 段列表 (mm, 以各边缘起点为基准的坐标)
//   p.tab      = {w,h,t,edge,n}            下方 n 个插舌 (h = 底板厚度 = 插舌高度)
//   p.corner   = {side:'left'|'right', phase:'A'|'B', n, t}   墙与墙的指接结合（格数 2n+1，A=偶数格凸/奇数格凹，B=相反）
//   slotsFrom  = 底板：为每块插入的墙在其边缘按插舌宽度·位置开槽（深度 = 墙厚）
function edgeFingers(it){
  const p=it.plate,out=[];const W=p.w,H=p.h;
  if(p.tab){const n=p.tab.n||1,tw=p.tab.w,th=p.tab.h||3;out.push({edge:'bottom',segs:tabFractions(n).map(f=>({a:W*f-tw/2,b:W*f+tw/2,type:'out',depth:th}))});}
  if(p.corner&&p.corner.phase&&p.corner.phase!=='none'){
    const n=p.corner.n||3,k=2*n+1,L=H,seg=L/k,t=(p.corner.t||p.thick||3);const A=p.corner.phase==='A';
    const segs=[];for(let i=0;i<k;i++){const outSeg=(i%2===0)===A;segs.push({a:i*seg,b:(i+1)*seg,type:outSeg?'out':'in',depth:t+(outSeg?0:0.1)});}
    out.push({edge:p.corner.side==='left'?'left':'right',segs});
  }
  if(p.slotsFrom){ // 底板：墙插舌位置的槽
    for(const x of slotSources(it)){if(x.kind!=='plate')continue;const ts=tabSpec(x);const e=ts.edge||'left';
      const L=(e==='left'||e==='right')?H:W;const adj=(p.slotAdj||{})[x.id]||{dx:0,dy:0};const sh=(e==='left'||e==='right')?(adj.dy||0):(adj.dx||0);
      const segs=tabFractions(ts.n).map(f=>({a:L*f-ts.w/2-0.05+sh,b:L*f+ts.w/2+0.05+sh,type:'in',depth:ts.t+0.1}));
      out.push({edge:e==='back'?'top':e==='front'?'bottom':e,segs});}
  }
  return out;
}
function ensurePlateFresh(it){ // dpi·插槽配对值变化后重新合成·计算板（规格板 + 图形板）
  if(!it||!it.plate)return false;
  if(it.kind!=='plate'&&!(it.plate.tpl==='art'&&it.plate.slotsFrom))return false;
  const pxmm=(+$('dpi').value||300)/25.4;
  const key=it.plate.slotsFrom?slotKey(it):'';
  if(it._plateDpi===pxmm&&it._slotKey===key)return false;
  const prev=S;S=it;rebuildPlate(it);computeCore(true);S=prev;return true;
}
// 图形板(kind 'art' + plate.tpl 'art')：图形本身即板。刀线不再取规格形状，而取自图形轮廓，但插入 item 的插舌槽照旧开孔
function rebuildArtPlate(it){
  const p=it.plate,art=p.art;if(!art)return;
  const pxmm=(+$('dpi').value||300)/25.4;
  p.artW=art.width/pxmm;p.artH=art.height/pxmm; // 插槽按图形尺寸排布（保留规格 w/h）
  it._plateDpi=pxmm; // 插槽在 computeCore 中开到最终形态（留白·倒圆之后）
  const prev=S;S=it;setArtSource(art,art.width,art.height);S=prev;
}
function rebuildPlate(it){
  it=it||S;if(!it||!it.plate)return;
  if(it.kind==='art'){if(it.plate.tpl==='art')rebuildArtPlate(it);return;}
  const p=it.plate;const pxmm=(+$('dpi').value||300)/25.4;
  let w,h,cv;
  if(p.tpl==='guide'&&p.guide){ // 导引：原样使用图像（mm 尺寸由 p.w/p.h 指定 → 重采样）
    w=Math.max(4,Math.round(p.w*pxmm));h=Math.max(4,Math.round(p.h*pxmm));
    cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');
    g.drawImage(p.guide,0,0,w,h);
    if(p.guideOpaque!==false){ // 导引若是线稿（透明底上的轮廓线）则需填充，但通常是轮廓 PNG。是轮廓就原样使用。
    }
  }else{
    w=Math.max(4,Math.round(p.w*pxmm));h=Math.max(4,Math.round(p.h*pxmm));
    cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');
    g.fillStyle='#ffffff';plateShapePath(g,p,w,h);g.fill();
  }
  if(p.art&&!p.noart){ // 板内放图形（contain，居中）— 超出板的部分被裁掉
    const g=cv.getContext('2d');g.save();
    if(p.tpl==='guide'){g.globalCompositeOperation='source-atop';}else{plateShapePath(g,p,w,h);g.clip();}
    const sc=Math.min(w/p.art.width,h/p.art.height)*(p.artScale||1);const aw=p.art.width*sc,ah=p.art.height*sc;
    g.drawImage(p.art,(w-aw)/2+(p.artDx||0)*pxmm,(h-ah)/2+(p.artDy||0)*pxmm,aw,ah);g.restore();
  }
  // ---- 拼图式边缘 ----
  // 四周留出板厚 d 的余量，并在每条边缘加入插舌（向外凸）/凹槽（向内挖）。
  //   bottom: 插入底板的 n 个插舌 (tab)            ↔ 底板对应边缘的槽（由 slotsFrom 自动开挖）
  //   corner: 墙与墙相接的侧边缘指接 — 一侧为 A(偶数格凸)，另一侧为 B(奇数格凸)
  const d=p.thick||3;const dpx=Math.round(d*pxmm);
  const fingers=edgeFingers(it); // [{edge:'bottom'|'top'|'left'|'right', segs:[{a,b,type:'out'|'in',depth}]}] (mm)
  if(fingers.length){
    const c2=document.createElement('canvas');c2.width=w+2*dpx;c2.height=h+2*dpx;const g=c2.getContext('2d');
    g.drawImage(cv,dpx,dpx);
    for(const f of fingers)for(const sg of f.segs){
      const a0=Math.round(sg.a*pxmm),b0=Math.round(sg.b*pxmm),dep=Math.round(sg.depth*pxmm);
      if(sg.type==='out'){g.fillStyle='#fff';
        if(f.edge==='bottom')g.fillRect(dpx+a0,dpx+h-1,b0-a0,dep+1);
        else if(f.edge==='top')g.fillRect(dpx+a0,dpx-dep,b0-a0,dep+1);
        else if(f.edge==='right')g.fillRect(dpx+w-1,dpx+a0,dep+1,b0-a0);
        else g.fillRect(dpx-dep,dpx+a0,dep+1,b0-a0);
      }else{g.save();g.globalCompositeOperation='destination-out';g.fillStyle='#000';
        if(f.edge==='bottom')g.fillRect(dpx+a0,dpx+h-dep,b0-a0,dep+1);
        else if(f.edge==='top')g.fillRect(dpx+a0,dpx-1,b0-a0,dep+1);
        else if(f.edge==='right')g.fillRect(dpx+w-dep,dpx+a0,dep+1,b0-a0);
        else g.fillRect(dpx-1,dpx+a0,dep+1,b0-a0);
        g.restore();}
    }
    cv=c2;w=c2.width;h=c2.height;it._plateInset=dpx; // 板主体放在 (dpx,dpx) — 用于插槽坐标修正
  }else it._plateInset=0;
  if(p.slotsFrom){ // 挖出各插入 item 的插舌位置（余量 +0.1mm）
    const g=cv.getContext('2d');g.save();g.globalCompositeOperation='destination-out';g.fillStyle='#000';
    const ins=it._plateInset||0;
    for(const sl of slotLayout(it)){if(sl.edgeNotch)continue;const sw=(sl.w+0.1)*pxmm,sh=(sl.h+0.1)*pxmm;g.fillRect(Math.round(ins+sl.cx*pxmm-sw/2),Math.round(ins+sl.cy*pxmm-sh/2),Math.round(sw),Math.round(sh));}
    g.restore();it._slotKey=slotKey(it);
  }
  it._plateDpi=pxmm;
  const prev=S;S=it;setArtSource(cv,w,h);S=prev;
}
// 把板设为'图形原样' — 切换为从图形提取刀线的图形型（自由形状图形配旋转底座时使用）
function plateUseArtShape(it,on){
  it=it||S;if(!it||!it.plate)return;
  if(on){if(!it.plate.art){toast('🖼 '+t('Upload the plate art first'));return;}
    it.kind='art';it.plate.tpl='art';
    it.plate.plateOffset=it.settings.offset;it.settings.offset=it.plate.artOffset||'2';
    rebuildArtPlate(it);}
  else{it.kind='plate';it.plate.tpl=it.plate.lastShape||'rect';it.plate.artOffset=it.settings.offset;it.settings.offset=it.plate.plateOffset||'0';rebuildPlate(it);}
  if(it===S){applySettingsToDOM(S);recompute(true);renderPlatePanel();renderItemBar();}
}
// 上传板图（当前 item 为板型时）
async function pickPlateArt(){
  if(!S||S.kind!=='plate')return;
  const fs=await openImages(false,'goods-plate-art');if(!fs||!fs[0])return;
  try{const img=await loadImageFile(fs[0]);S.plate.art=img;rebuildPlate(S);recompute(true);renderPlatePanel();}catch(e){}
}
// 导引文件(PNG·SVG) → 板形状。PNG 用 pHYs dpi 换算 mm，没有则按当前 dpi。SVG 的 width/height 为 mm 则原样使用。
async function pickPlateGuide(){
  if(!S||S.kind!=='plate')return;
  const fs=await openImages(false,'goods-plate-guide');if(!fs||!fs[0])return;
  const f=fs[0];
  try{
    const img=await loadImageFile(f);
    let wmm=null,hmm=null;
    if(/\.svg$/i.test(f.name)){const txt=await f.text();const m1=txt.match(/width="([\d.]+)(mm|cm|px)?"/),m2=txt.match(/height="([\d.]+)(mm|cm|px)?"/);
      if(m1&&m2&&m1[2]==='mm'){wmm=+m1[1];hmm=+m2[1];}else if(m1&&m2&&m1[2]==='cm'){wmm=+m1[1]*10;hmm=+m2[1]*10;}}
    else{const d=await detectDpi(f);if(d&&d>=72){wmm=img.width/d*25.4;hmm=img.height/d*25.4;}}
    if(!wmm){const pxmm=(+$('dpi').value||300)/25.4;wmm=img.width/pxmm;hmm=img.height/pxmm;}
    Object.assign(S.plate,{tpl:'guide',guide:img,w:+wmm.toFixed(2),h:+hmm.toFixed(2),guideName:f.name});
    rebuildPlate(S);recompute(true);renderPlatePanel();
  }catch(e){toast('⚠ '+t('Could not read the guide file'));}
}
function setPlateShape(patch){if(!S||S.kind!=='plate')return;Object.assign(S.plate,patch);rebuildPlate(S);recompute(true);renderPlatePanel();}

// ---- 第三阶段面板：板型 item 则用'板形状'组替代刀线组 ----
function renderPlatePanel(){
  let box=$('plateGroup');
  const cutGrp=$('offset')&&$('offset').closest('.grp');
  if(!box){box=document.createElement('div');box.className='grp';box.id='plateGroup';if(cutGrp)cutGrp.parentElement.insertBefore(box,cutGrp);}
  const hasPlate=S&&S.plate;const isPlate=hasPlate&&S.kind==='plate';
  box.classList.toggle('hide',!hasPlate);
  if(cutGrp)cutGrp.classList.toggle('hide',!!isPlate);
  const detect=$('bgmode')&&$('bgmode').closest('.grp'),tidy=$('gapClose')&&$('gapClose').closest('.grp');
  if(detect)detect.classList.toggle('hide',!!isPlate);if(tidy)tidy.classList.toggle('hide',!!isPlate);
  if(!hasPlate)return;
  const p=S.plate;const opt=(v,l,cur)=>`<option value="${v}" ${cur===v?'selected':''}>${l}</option>`;
  const slots=p.slotsFrom?slotLayout(S):[];
  box.innerHTML=`<h3>${S.name} — ${t('Plate')}</h3>
    <div class="hint">${isPlate?t('Cut lines come from the plate shape. Art goes inside the plate; overflow is clipped.'):t('Cut lines follow the art. Margin is in the cut-line step.')}</div>
    <div class="types" style="margin:8px 0;grid-template-columns:1fr 1fr 1fr">
      <button data-ptpl="shape" class="${isPlate&&p.tpl!=='guide'?'on':''}"><b>◻</b>${t('Standard shape')}</button>
      <button data-ptpl="guide" class="${isPlate&&p.tpl==='guide'?'on':''}"><b>📄</b>${t('Guide file')}</button>
      <button data-ptpl="art" class="${!isPlate?'on':''}"><b>🖼</b>${t('Art shape')}</button>
    </div>
    ${p.tab?`<div class="row"><span>${t('Bottom tab (into floor)')} <small style="color:var(--ink-soft)">${t('width × height (= floor thickness)')}</small></span><span class="v"><input type="number" id="plateTabW" value="${p.tab.w}" step="1"> × <input type="number" id="plateTabH" value="${p.tab.h||3}" step="0.5"> mm</span></div>
      <div class="row"><span>${t('Number of tabs')}</span><span class="v"><select id="plateTabN">${[1,2,3,4].map(n=>opt(String(n),String(n),String(p.tab.n||1))).join('')}</select></span></div>
      <div class="row"><span>${t('Which edge of the floor')}</span><span class="v"><select id="plateTabEdge">${[['left',t('Left')],['back',t('Rear')],['right',t('Right')],['front',t('Front')]].map(([v,l])=>opt(v,l,p.tab.edge||'left')).join('')}</select></span></div>
      <div class="row"><span>${t('Wall-to-wall finger joint')} <span class="tip" data-tip="${t('The side edges where two walls meet are cut into alternating fingers and notches that interlock. Set one wall to A and the other to B; both need the same finger count.')}">?</span></span><span class="v"><select id="plateCornerPhase">${[['none',t('None')],['A',t('A (even fingers out)')],['B',t('B (odd fingers out)')]].map(([v,l])=>opt(v,l,(p.corner&&p.corner.phase)||'none')).join('')}</select><select id="plateCornerSide">${[['right',t('Right end')],['left',t('Left end')]].map(([v,l])=>opt(v,l,(p.corner&&p.corner.side)||'right')).join('')}</select></span></div>
      ${p.corner&&p.corner.phase&&p.corner.phase!=='none'?`<div class="row"><span>${t('Fingers')}</span><span class="v"><select id="plateCornerN">${[2,3,4,5].map(n=>opt(String(n),String(n),String(p.corner.n||3))).join('')}</select></span></div>`:''}`:''}
    ${p.slotsFrom?`<div class="hint" style="margin:6px 0 2px">${t('Slots are cut automatically to match the tabs of inserted items')} · ${pcs(slots.length)}</div>
      ${slots.map(sl=>{const src=project.items.find(x=>x.id===sl.id);const adj=(p.slotAdj||{})[sl.id]||{dx:0,dy:0};if(sl.edgeNotch)return `<div class="row"><span>⊓ ${src?src.name:sl.id} <small style="color:var(--ink-soft)">${t('Edge notches')} ${pcs(sl.n)} · ${sl.w}×${sl.h} · ${({left:t('Left'),back:t('Rear'),right:t('Right'),front:t('Front')})[sl.edge]}</small></span><span class="v">${t('Shift')} <input type="number" data-slotdx="${sl.id}" value="${(sl.edge==='left'||sl.edge==='right')?(adj.dy||0):(adj.dx||0)}" step="1" style="width:52px" data-axis="${(sl.edge==='left'||sl.edge==='right')?'y':'x'}"></span></div>`;
      return `<div class="row"><span>▭ ${src?src.name:sl.id} <small style="color:var(--ink-soft)">${sl.w.toFixed(1)}×${sl.h.toFixed(1)}</small></span><span class="v">x <input type="number" data-slotdx="${sl.id}" value="${adj.dx||0}" step="1" style="width:52px"> y <input type="number" data-slotdy="${sl.id}" value="${adj.dy||0}" step="1" style="width:52px"></span></div>`;}).join('')}
      ${!slots.length?`<div class="hint">${t('No items with tabs (side panels, characters). Upload characters as stand (no base) to get tabs.')}</div>`:''}`:''}
    ${p.tpl==='guide'?`<div class="row"><span>📄 ${p.guideName||t('No guide')}</span><button class="chip" id="plateGuidePick">${t('Import')}</button></div>
      <div class="row"><span>${t('Actual size (mm)')}</span><span class="v"><input type="number" id="plateW" value="${p.w}" step="0.5"> × <input type="number" id="plateH" value="${p.h}" step="0.5"></span></div>
      <div class="hint">${t('Upload the print shop guide (PNG/SVG) as is. Transparent holes and slots become cut lines. Nothing is built in, so just re-upload when specs change.')}</div>`
    :`<div class="row"><span>${t('Shape')}</span><span class="v"><select id="plateTpl">${opt('rect',t('Rectangle'),p.tpl)}${opt('rrect',t('Rounded rect'),p.tpl)}${opt('circle',t('Circle'),p.tpl)}</select></span></div>
      <div class="row"><span>${t('Size (mm)')}</span><span class="v"><input type="number" id="plateW" value="${p.w}" step="0.5"> × <input type="number" id="plateH" value="${p.h}" step="0.5"></span></div>
      ${p.tpl==='rrect'?`<div class="row"><span>${t('Corner (mm)')}</span><span class="v"><input type="number" id="plateR" value="${p.r}" step="0.5"></span></div>`:''}`}
    ${p.noart?`<div class="hint">${t('This plate is cut only, no print.')}</div>`:`<div class="row" style="margin-top:8px"><span>${p.art?'🖼 '+t('Plate art set'):t('Art for this plate')}</span><span class="v"><button class="chip" id="plateArtPick">${p.art?t('Change'):t('Upload')}</button>${p.art?`<button class="chip" id="plateArtClear">✕</button>`:''}</span></div>
      ${p.art?`<div class="row"><span>${t('Art size')}</span><span class="v"><input type="range" id="plateArtScale" min="0.2" max="1.5" step="0.05" value="${p.artScale||1}"></span></div>`:''}`}`;
  box.querySelectorAll('[data-ptpl]').forEach(b=>b.onclick=()=>{
    if(b.dataset.ptpl==='art'){plateUseArtShape(S,true);return;}
    if(S.kind!=='plate')plateUseArtShape(S,false);
    if(b.dataset.ptpl==='guide'){if(p.guide)setPlateShape({tpl:'guide'});else pickPlateGuide();}else setPlateShape({tpl:p.lastShape||'rect'});});
  box.querySelectorAll('[data-slotdx],[data-slotdy]').forEach(el=>el.onchange=()=>{const id=el.dataset.slotdx||el.dataset.slotdy;p.slotAdj=p.slotAdj||{};p.slotAdj[id]=p.slotAdj[id]||{dx:0,dy:0};const axis=el.dataset.axis||(el.dataset.slotdx?'x':'y');if(axis==='x')p.slotAdj[id].dx=+el.value;else p.slotAdj[id].dy=+el.value;rebuildPlate(S);recompute(true);});
  if($('plateTabW'))$('plateTabW').onchange=()=>{p.tab.w=+$('plateTabW').value;rebuildPlate(S);recompute(true);};
  if($('plateTabH'))$('plateTabH').onchange=()=>{p.tab.h=+$('plateTabH').value;rebuildPlate(S);recompute(true);};
  if($('plateTabEdge'))$('plateTabEdge').onchange=()=>{p.tab.edge=$('plateTabEdge').value;rebuildPlate(S);recompute(true);};
  if($('plateTabN'))$('plateTabN').onchange=()=>{p.tab.n=+$('plateTabN').value;rebuildPlate(S);recompute(true);};
  const cf=$('plateCornerPhase'),cs=$('plateCornerSide'),cn=$('plateCornerN');if(cf){const upd=()=>{p.corner=Object.assign(p.corner||{t:p.tab.t||3,n:3},{phase:cf.value,side:cs.value},cn?{n:+cn.value}:{});rebuildPlate(S);recompute(true);renderPlatePanel();};cf.onchange=upd;cs.onchange=upd;if(cn)cn.onchange=upd;}
  const num=(id,key)=>{const el=$(id);if(el)el.onchange=()=>setPlateShape({[key]:+el.value});};
  num('plateW','w');num('plateH','h');num('plateR','r');
  if($('plateTpl'))$('plateTpl').onchange=()=>{p.lastShape=$('plateTpl').value;setPlateShape({tpl:$('plateTpl').value});};
  if($('plateGuidePick'))$('plateGuidePick').onclick=pickPlateGuide;
  if($('plateArtPick'))$('plateArtPick').onclick=pickPlateArt;
  if($('plateArtClear'))$('plateArtClear').onclick=()=>{p.art=null;rebuildPlate(S);recompute(true);renderPlatePanel();};
  if($('plateArtScale'))$('plateArtScale').oninput=()=>{p.artScale=+$('plateArtScale').value;rebuildPlate(S);recompute(false);};
}

// ---- 产品预设：批量创建 item ----
let ART_DEFAULT_SETTINGS=null; // 初始画面的面板值 = 图形型默认值（避免板型默认值渗到图形型）
function artDefaults(){if(!ART_DEFAULT_SETTINGS){ART_DEFAULT_SETTINGS={};for(const el of settingControls())if(!PROJECT_SETTING_IDS.has(el.id))ART_DEFAULT_SETTINGS[el.id]=readCtl(el);}return Object.assign({},ART_DEFAULT_SETTINGS);}
const ASSEMBLY={
  spin:{name:'Spin stand',desc:'Body + base plate + spin module',make(){return [
    {art:true,name:'Body',type:'stand',nb:true,settings:{offset:'2'}},
    {plate:{tpl:'rect',w:70,h:70,r:0,slotsFrom:'auto',slotRow:0.5},name:'Base plate'}, // 主体插舌槽在中央
    {plate:{tpl:'circle',w:70,h:70,noart:true},name:'Spin module'}];}},
  shaker:{name:'Shaker keyring',desc:'Front + spacer + back + parts',make(){return [
    {plate:{tpl:'rrect',w:60,h:60,r:14},name:'Front plate'},
    {plate:{tpl:'rrect',w:60,h:60,r:14},name:'Spacer plate'},
    {plate:{tpl:'rrect',w:60,h:60,r:14},name:'Back plate'},
    {art:true,name:'Parts',type:'acrylic',settings:{offset:'1'},multi:true}];}},
  diorama:{name:'3-panel diorama',desc:'Left wall + back wall + floor (+ characters)',make(){return [
    {plate:{tpl:'rect',w:100,h:100,thick:3,tab:{w:20,h:3,t:3,edge:'left',n:2},corner:{side:'right',phase:'A',n:3,t:3}},name:'Left wall'},
    {plate:{tpl:'rect',w:100,h:100,thick:3,tab:{w:20,h:3,t:3,edge:'back',n:2},corner:{side:'left',phase:'B',n:3,t:3}},name:'Back wall'},
    {plate:{tpl:'rect',w:100,h:100,thick:3,slotsFrom:'auto'},name:'Floor plate'},
    {art:true,name:'Character parts',type:'stand',nb:true,settings:{offset:'2'},multi:true}];}},
  noodle:{name:'Noodle stopper',desc:'Lid plate + character',make(){return [
    {plate:{tpl:'rrect',w:110,h:40,r:10,slotsFrom:'auto',slotRow:0.5},name:'Lid plate'},
    {art:true,name:'Character',type:'stand',nb:true,settings:{offset:'2'}}];}},
};
function applyAssemblyPreset(key){
  const def=ASSEMBLY[key];if(!def)return;
  project.kind=key;
  // 清掉空 item（没有图像的）
  const keep=project.items.filter(i=>i.img);
  project.items.length=0;keep.forEach(i=>project.items.push(i));
  const made=[];const group=key+'-'+Date.now();
  for(const spec of def.make()){
    let it;
    if(spec.plate){it=newPlateItem(spec.name,spec.plate);}
    else{it=newItem(spec.name);it.type=spec.type||'acrylic';it.noBase=!!spec.nb;it.settings=Object.assign(artDefaults(),spec.settings||{});it.multi=!!spec.multi;}
    it.role=spec.plate?'plate':'body';it.group=group;project.items.push(it);made.push(it);
  }
  S=null;
  // 板立即合成·计算（从后往前 → 最后让第一个 item 激活）
  const order=made.slice().sort((a,b)=>(a.plate&&a.plate.slotsFrom?1:0)-(b.plate&&b.plate.slotsFrom?1:0)); // 接收插槽的板放后面
  for(const it of order)if(it.kind==='plate'){const prev=S;S=it;rebuildPlate(it);computeCore(true);S=prev;}
  S=null;setActiveItem(project.items.indexOf(made[0]));if(S.img){fitAndRender();updateInfo();}
  if($('multiExp'))$('multiExp').value='board';
  renderItemBar();renderPlatePanel();
  toast('▣ '+t(def.name)+' · '+made.length+t(' items'));
}

// ---- 在总览视图中拖拽排布 ----
let _boardDrag=null;
function boardPointerDown(e){
  const B=boardSize();const r=view.getBoundingClientRect();const sc=view.width/B.w;
  const x=(e.clientX-r.left)/sc,y=(e.clientY-r.top)/sc;
  const hit=itemsWithImg().slice().reverse().find(it=>x>=it.placement.x&&x<=it.placement.x+it.pW&&y>=it.placement.y&&y<=it.placement.y+it.pH);
  if(!hit)return;
  if(hit!==S){setActiveItem(project.items.indexOf(hit));renderItemBar();}
  _boardDrag={it:hit,ox:x-hit.placement.x,oy:y-hit.placement.y,sc};
  view.classList.add('dragging');
}
function boardPointerMove(e){
  if(!_boardDrag)return;
  const B=boardSize();const r=view.getBoundingClientRect();const sc=_boardDrag.sc;
  const x=(e.clientX-r.left)/sc,y=(e.clientY-r.top)/sc;
  const it=_boardDrag.it;
  it.placement.x=Math.round(Math.max(0,x-_boardDrag.ox));it.placement.y=Math.round(Math.max(0,y-_boardDrag.oy));
  project.sheet.manual=true;
  renderBoard();
}
function boardPointerUp(){if(_boardDrag){_boardDrag=null;view.classList.remove('dragging');renderBoard();}}
