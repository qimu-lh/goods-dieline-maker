// ===== 第 6 步：配件选择（款式 → 颜色 → 拖入画布） =====
// 图片来自 accessory-photos，仅复制原图；不调色、不重绘、不拉伸。
// 尺寸来自 docs/accessory-style-sizes.csv（经 gen-accessory-library.py 生成 ACC_STYLES），
// 运行时可在下方「Size settings」覆盖，便于后续替换真实 mm。
let ACC_IMGS={},accDragKey=null,accDragAt=0;
function accEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function accSrc(src){return (typeof ACC_IMG_DATA!=='undefined'&&ACC_IMG_DATA[src])||src;}
function accImage(src){
  if(!src)return null;
  if(ACC_IMGS[src])return ACC_IMGS[src];
  const im=new Image();
  im.onload=()=>{if(S&&S.img)render();if(project.ui.step===6)renderAccessories();};
  im.src=accSrc(src);ACC_IMGS[src]=im;return im;
}
function accUseImage(src,im){ACC_IMGS[src]=im;if(S&&S.img)render();if(project.ui.step===6)renderAccessories();}
function accStyle(id){return (typeof ACC_STYLES!=='undefined'?ACC_STYLES:[]).find(s=>s.id===id);}
function accColor(styleId,colorId){const s=accStyle(styleId);return s&&s.colors.find(c=>c.id===String(colorId));}
function accKey(styleId,colorId){return styleId+'::'+colorId;}
function accParse(key){const p=String(key||'').split('::');return {styleId:p[0],colorId:p.slice(1).join('::')};}
function accLabel(name){const s=String(name==null?'':name),v=t('acc:'+s);return v==='acc:'+s?s:v;} // 中文取词条，英文保留图片清单原名的英文

function accBaseSize(key){ // mm；始终按图片原始宽高比计算，绝不拉伸
  const {styleId,colorId}=accParse(key),st=accStyle(styleId),co=accColor(styleId,colorId);
  if(!st||!co)return {w:25,h:25};
  const cfg=st.size||{},ov=(project.accStyleSizes&&project.accStyleSizes[st.id])||{};
  const ar=(+co.pxW>0&&+co.pxH>0)?(+co.pxW)/(+co.pxH):1;
  const longest=+(ov.longest>0?ov.longest:cfg.longest)||25;
  let w=+(ov.w>0?ov.w:cfg.w)||0,h=+(ov.h>0?ov.h:cfg.h)||0;
  if(w&&h){if(w/h>ar)w=h*ar;else h=w/ar;}        // 同时填了宽高 → 等比放进框内
  else if(w)h=w/ar;
  else if(h)w=h*ar;
  else if(ar>=1){w=longest;h=longest/ar;}        // 只填最长边 → 另一边按比例
  else {h=longest;w=longest*ar;}
  return {w,h};
}
function paintAccessories(ctx,sc,showSel){ // sc：草稿为 S.scale，导出/总览为 1；showSel 只在画布预览传 true
  if(!S||!S.accessories||!S.accessories.length)return;
  S.accessories.forEach((a,i)=>{
    const key=a.id||accKey(a.style,a.colorId),{styleId,colorId}=accParse(key);
    const co=accColor(styleId,colorId);if(!co)return;
    const im=accImage(co.src);if(!im.complete||!im.naturalWidth)return;
    const base=accBaseSize(key),k=S.sizeScale||1;
    const w=px(base.w*k)*sc,h=px(base.h*k)*sc;
    const cx=(S.xImg+px(+a.xMm||0))*sc,cy=(S.yImg+px(+a.yMm||0))*sc;
    ctx.drawImage(im,cx-w/2,cy-h/2,w,h); // 5 参数：只用计算好的等比宽高
    if(showSel&&S._accSel===i){ // 选中虚线框：只画在预览，导出图层不带
      ctx.save();ctx.strokeStyle='#c2185b';ctx.lineWidth=Math.max(1,1.2*sc);
      ctx.setLineDash([4*sc,3*sc]);
      ctx.strokeRect(cx-w/2-3*sc,cy-h/2-3*sc,w+6*sc,h+6*sc);
      ctx.restore();
    }
  });
}
function accHit(p){ // 命中测试：从最上层往下找，坐标与 paintAccessories 同一套（产品画布 px）
  const list=(S&&S.accessories)||[];
  for(let i=list.length-1;i>=0;i--){
    const a=list[i],key=a.id||accKey(a.style,a.colorId),base=accBaseSize(key),k=S.sizeScale||1;
    const cx=S.xImg+px(+a.xMm||0),cy=S.yImg+px(+a.yMm||0);
    const hw=px(base.w*k)/2+px(0.6),hh=px(base.h*k)/2+px(0.6);
    if(Math.abs(p.x-cx)<=hw&&Math.abs(p.y-cy)<=hh)return i;
  }
  return -1;
}
function renderAccessories(){
  const styleBox=$('accStyles'),colorBox=$('accColors');if(!styleBox||!colorBox)return;
  const styles=typeof ACC_STYLES!=='undefined'?ACC_STYLES:[];
  if(!project.accPick&&styles.length)project.accPick={style:styles[0].id,colorId:''};
  const pick=project.accPick||{style:'',colorId:''},st=accStyle(pick.style);
  $('accStyleCount').textContent=styles.length;
  styleBox.innerHTML=styles.map(s=>`<div class="acc-tile${s.id===pick.style?' on':''}" data-style="${accEsc(s.id)}" title="${accEsc(accLabel(s.name))}"><img src="${accSrc(s.icon)}" alt=""><span>${accEsc(accLabel(s.name))}</span></div>`).join('');
  $('accColorCount').textContent=st?st.colors.length:0;
  colorBox.innerHTML=st?st.colors.map(c=>{const k=accKey(pick.style,c.id);
    return `<div class="acc-tile${String(c.id)===String(pick.colorId)?' on':''}" data-color="${accEsc(c.id)}" data-key="${accEsc(k)}" draggable="true" title="${accEsc(accLabel(c.name))}"><img src="${accSrc(c.src)}" alt=""><span>${accEsc(accLabel(c.name))}</span></div>`;}).join(''):`<div class="acc-empty">${accEsc(t('Select a style first'))}</div>`;
  styleBox.onclick=e=>{const el=e.target.closest('[data-style]');if(!el)return;
    project.accPick={style:el.dataset.style,colorId:''};renderAccessories();};
  // 颜色项本身就能直接拖到画布，不必先加入「已选」再从中拖；点击仍保留「加入已选」的快捷方式。
  colorBox.ondragstart=e=>{const el=e.target.closest('[data-key]');if(!el)return;
    accDragAt=Date.now();accDragKey=el.dataset.key;
    project.accPick={style:pick.style,colorId:el.dataset.color};
    if(e.dataTransfer){e.dataTransfer.setData('text/plain',accDragKey);e.dataTransfer.effectAllowed='copy';}};
  colorBox.onclick=e=>{if(Date.now()-accDragAt<400)return; // 拖拽结束时浏览器可能补发 click，别顺手多塞一个已选
    const el=e.target.closest('[data-color]');if(!el||!pick.style)return;
    project.accPick={style:pick.style,colorId:el.dataset.color};
    const key=accKey(pick.style,el.dataset.color);
    if(project.accSelected.indexOf(key)<0)project.accSelected.push(key);
    renderAccessories();};
  renderAccSelected();renderAccPlaced();renderAccSizeTable();
}
function renderAccSelected(){
  const box=$('accSelected');if(!box)return;
  const list=project.accSelected||[];
  $('accCount').textContent=list.length;
  box.innerHTML=list.length?list.map(key=>{
    const {styleId,colorId}=accParse(key),s=accStyle(styleId),c=accColor(styleId,colorId);
    if(!s||!c)return '';
    const size=accBaseSize(key);
    return `<div class="acc-pick" draggable="true" data-key="${accEsc(key)}" title="${accEsc(accLabel(s.name)+' / '+accLabel(c.name))}"><img src="${accSrc(c.src)}" alt=""><span class="meta"><b>${accEsc(accLabel(s.name))} · ${accEsc(accLabel(c.name))}</b><small>${size.w.toFixed(1)}×${size.h.toFixed(1)}mm</small></span><button type="button" data-remove="${accEsc(key)}">✕</button></div>`;
  }).join(''):`<div class="acc-empty">${accEsc(t('Pick a colour to make it draggable'))}</div>`;
  box.ondragstart=e=>{const el=e.target.closest('[data-key]');if(!el)return;
    accDragKey=el.dataset.key;
    if(e.dataTransfer){e.dataTransfer.setData('text/plain',accDragKey);e.dataTransfer.effectAllowed='copy';}};
  box.onclick=e=>{const b=e.target.closest('button[data-remove]');if(!b)return;
    const i=project.accSelected.indexOf(b.dataset.remove);if(i>=0)project.accSelected.splice(i,1);
    renderAccessories();};
}
function renderAccPlaced(){
  const box=$('accPlaced');if(!box)return;
  const list=(S&&S.accessories)||[];
  $('accPlacedCount').textContent=list.length;
  box.innerHTML=list.map((a,i)=>{
    const key=a.id||accKey(a.style,a.colorId),size=accBaseSize(key);
    const {styleId,colorId}=accParse(key),s=accStyle(styleId),c=accColor(styleId,colorId);
    const label=s&&c?accLabel(s.name)+' / '+accLabel(c.name):(a.model||key);
    return `<div class="row"><span>${accEsc(label)} · ${size.w.toFixed(1)}×${size.h.toFixed(1)}mm</span><button type="button" data-i="${i}">✕</button></div>`;
  }).join('');
  box.onclick=e=>{const b=e.target.closest('button[data-i]');if(!b)return;
    const i=+b.dataset.i;S.accessories.splice(i,1);
    if(S._accSel===i)S._accSel=-1;else if(S._accSel>i)S._accSel--; // 索引会前移，选中态必须跟着修正
    render();renderAccPlaced();};
}
function renderAccSizeTable(){
  const box=$('accSizeTable');if(!box)return;
  const styles=typeof ACC_STYLES!=='undefined'?ACC_STYLES:[];
  box.innerHTML=styles.map(s=>{
    const ov=(project.accStyleSizes&&project.accStyleSizes[s.id])||{},cfg=s.size||{};
    const v=(k,d)=>accEsc(ov[k]!==undefined&&ov[k]!==''?ov[k]:(cfg[k]!==undefined&&cfg[k]!==null?cfg[k]:''));
    return `<div class="row"><span title="${accEsc(accLabel(s.name))}">${accEsc(accLabel(s.name))}</span><input type="number" data-style="${accEsc(s.id)}" data-k="longest" value="${v('longest')}" title="${accEsc(t('Longest side mm'))}" min="1" max="500" step="0.5"><input type="number" data-style="${accEsc(s.id)}" data-k="w" value="${v('w')}" title="${accEsc(t('Width mm'))}" min="1" max="500" step="0.5"><input type="number" data-style="${accEsc(s.id)}" data-k="h" value="${v('h')}" title="${accEsc(t('Height mm'))}" min="1" max="500" step="0.5"></div>`;
  }).join('');
  box.oninput=e=>{
    const el=e.target;if(!el.dataset||!el.dataset.style)return;
    project.accStyleSizes[el.dataset.style]=project.accStyleSizes[el.dataset.style]||{};
    project.accStyleSizes[el.dataset.style][el.dataset.k]=+el.value||0;
    if(S&&S.img){render();renderAccPlaced();renderAccSelected();}
  };
}
// 拖放到画布：携带款式 + 颜色 ID，并记录图像相对 mm 坐标
view.addEventListener('dragover',e=>{
  if(project.ui.step!==6||!S||!S.img)return;
  e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
});
view.addEventListener('drop',e=>{
  if(project.ui.step!==6||!S||!S.img)return;
  e.preventDefault();
  const key=(e.dataTransfer&&e.dataTransfer.getData('text/plain'))||accDragKey;
  const {styleId,colorId}=accParse(key),s=accStyle(styleId),c=accColor(styleId,colorId);
  if(!s||!c)return;
  const p=pos(e); // 与画布拖拽共用同一套逆变换（含 CSS 缩放修正），窄屏/缩放下落点一致
  const cx=p.x,cy=p.y;
  S.accessories=S.accessories||[];
  S.accessories.push({id:key,style:styleId,colorId:colorId,
    model:s.name+' / '+c.name,
    xMm:Math.round((cx-S.xImg)/S.pxmm*10)/10,
    yMm:Math.round((cy-S.yImg)/S.pxmm*10)/10});
  render();renderAccPlaced();
  toast('📎 '+accLabel(s.name)+' / '+accLabel(c.name)+' '+t('added'));
});
if($('accClear'))$('accClear').onclick=()=>{
  closeAccCtx();
  project.accSelected=[];
  if(S){S.accessories=[];S._accSel=-1;} // 选中索引一并清掉，避免残留指向已删除的配件
  if(S&&S.img)render();
  renderAccessories();
  toast('🧹 '+t('All accessories cleared'));
};

// 画布右键：命中配件时弹菜单删除；空白处保留浏览器默认菜单，不干扰其他操作。
let accCtxMenu=null;
function closeAccCtx(){if(accCtxMenu){accCtxMenu.remove();accCtxMenu=null;}}
view.addEventListener('contextmenu',e=>{
  if(project.ui.step!==6||project.ui.view!=='draft'||!S||!S.img)return;
  const i=accHit(pos(e));
  if(i<0){closeAccCtx();return;}
  e.preventDefault();
  S._accSel=i;render();renderAccPlaced(); // 先选中，给出明确反馈
  closeAccCtx();
  const btn=document.createElement('button');btn.type='button';
  btn.textContent='✕ '+t('Delete accessory');
  accCtxMenu=document.createElement('div');accCtxMenu.className='acc-ctx-menu';
  accCtxMenu.appendChild(btn);
  accCtxMenu.style.left=Math.min(e.clientX,window.innerWidth-150)+'px';
  accCtxMenu.style.top=Math.min(e.clientY,window.innerHeight-56)+'px';
  document.body.appendChild(accCtxMenu);
  btn.onclick=()=>{
    const a=S.accessories&&S.accessories[i];
    const k=a&&(a.id||accKey(a.style,a.colorId));
    // 按 id 重新定位，避免菜单打开期间列表被其他操作改动导致索引错位
    const idx=k?S.accessories.findIndex(x=>(x.id||accKey(x.style,x.colorId))===k):i;
    if(idx>=0)S.accessories.splice(idx,1);
    S._accSel=-1;closeAccCtx();render();renderAccPlaced();
    toast('🗑 '+t('Accessory removed'));
  };
});
document.addEventListener('pointerdown',e=>{if(accCtxMenu&&!accCtxMenu.contains(e.target))closeAccCtx();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAccCtx();});
