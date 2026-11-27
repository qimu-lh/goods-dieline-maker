// ===== item 列表（多 item） =====
// 画布下方的 item 卡片：点选切换 setActiveItem，+ 添加图像，✕ 删除，'拆分'把一张图里的多个个体各自变成 item。
function renderItemBar(){
  const bar=$('itemBar');if(!bar)return;
  const its=project.items;
  let h='';
  its.forEach((it,i)=>{
    const on=it===S;
    h+=`<button class="item${on?' on':''}" data-i="${i}" title="${it.name}">`+
       `<canvas class="thumb" width="28" height="28" data-i="${i}"></canvas>`+
       (project.product==='assembly'||it.kind==='plate'?`<span class="kbadge ${it.kind==='plate'?'B':'A'}">${it.kind==='plate'?t('Plate'):t('Art')}</span>`:'')+
       `<span class="nm">${it.name}</span>`+
       (on&&(it.img||its.length>1)?`<span class="x" data-del="${i}" title="${t('Remove image')}">✕</span>`:'')+
       `</button>`;
  });
  h+=`<button class="item add" id="itemAdd">＋ ${t('Add image')}</button>`;
  const multi=its.filter(i=>i.img).length>1;
  const top=$('stageTop');
  if(top){
    const v=project.ui.view||'draft';const has=S&&S.img;
    top.style.display=has?'flex':'none';
    top.innerHTML=has?`<button class="chip${v==='draft'?' on':''}" id="viewDraft">${t('Draft')}</button>`+
      `<button class="chip${v==='final'?' on':''}" id="itemFinal" title="${t('Preview as the real thing — plate, white and art without cut lines')}">👁 ${t('Finished view')}</button>`+
      (multi?`<button class="chip${v==='board'?' on':''}" id="itemBoard">▦ ${t('Board view')}</button>`:'')+
      (multi&&v==='board'?`<button class="chip" id="itemAutoLayout" title="${t('Discard manual placement and lay out automatically')}">↺ ${t('Auto layout')}</button>`:'')+
      `<span class="zoomctl" id="zoomCtl">`+
        `<button class="chip" id="zoomOut" title="${t('Zoom out')}">−</button>`+
        `<span class="chip static zoomval" id="zoomVal">100%</span>`+
        `<button class="chip" id="zoomIn" title="${t('Zoom in')}">＋</button>`+
        `<button class="chip" id="zoomFit" title="${t('Reset to fit')}">${t('Fit')}</button>`+
      `</span>`+
      `<span class="sp"></span><span class="chip static">mm · ${+$('dpi').value||300}dpi</span>`:'';
    if(typeof updateZoomUI==='function')updateZoomUI();
  }
  if($('multiExpRow'))$('multiExpRow').style.display=multi?'block':'none';
  if(S&&S.img)h+=`<button class="item add" id="itemSplit" title="${t('Split objects in one picture into separate items')}">✂ ${t('Split')}</button>`;
  if(S&&S.img)h+=`<button class="item add" id="itemMirror" title="${t('Create a mirrored back copy of this subject next to it')}">⇋ ${t('Mirror')}</button>`;
  bar.innerHTML=h;
  bar.style.display=(its.length>1||(S&&S.img))?'flex':'none';
  // 缩略图
  bar.querySelectorAll('canvas.thumb').forEach(c=>{
    const it=its[+c.dataset.i];const g=c.getContext('2d');g.clearRect(0,0,28,28);
    if(!it.img){g.fillStyle='#eee';g.fillRect(0,0,28,28);return;}
    const s=Math.min(26/it.W,26/it.H);const w=Math.max(1,it.W*s),hh=Math.max(1,it.H*s);
    try{g.drawImage(it.img,(28-w)/2,(28-hh)/2,w,hh);}catch(e){}
  });
}
document.addEventListener('click',e=>{
  const bar=$('itemBar'),top=$('stageTop');if(!(bar&&bar.contains(e.target))&&!(top&&top.contains(e.target)))return;
  if(e.target.closest('#viewDraft')){if(project.ui.view==='board')setBoardView(false);else setFinalView(false);return;}
  const del=e.target.closest('[data-del]');
  if(del){e.stopPropagation();removeItem(+del.dataset.del);renderItemBar();return;}
  if(e.target.closest('#itemAdd')){addImagesFromPicker();return;}
  if(e.target.closest('#itemSplit')){splitCurrentItem();return;}
  if(e.target.closest('#itemMirror')){mirrorCurrentItem();return;}
  if(e.target.closest('#itemBoard')){setBoardView(project.ui.view!=='board');return;}
  if(e.target.closest('#itemFinal')){setFinalView(project.ui.view!=='final');return;}
  if(e.target.closest('#itemAutoLayout')){resetLayout();return;}
  if(e.target.closest('#zoomOut')){stepViewZoom(-1);return;} // 查看缩放：纯预览，不改任何真实数据
  if(e.target.closest('#zoomIn')){stepViewZoom(1);return;}
  if(e.target.closest('#zoomFit')){setViewZoom(1);return;}
  const b=e.target.closest('.item[data-i]');
  if(b){setActiveItem(+b.dataset.i);if(project.ui.view==='board')renderBoard();renderItemBar();}
});

// 通用功能：把当前主体水平镜像成「背面」，生成一个新主体放在它旁边。
// 镜像做在源图（imgOrig）上再重算，蒙版·刀线·孔·白墨·导出全部自动同步；绝不手改 loops。
function mirrorCurrentItem(){
  if(!S||!S.img||!S.imgOrig)return false;
  const src=S;
  const cv=document.createElement('canvas');cv.width=src.oW;cv.height=src.oH;
  const g=cv.getContext('2d');g.setTransform(-1,0,0,1,src.oW,0);g.drawImage(src.imgOrig,0,0);
  const it=newItem(src.name.replace(/\s*\(Back\)$/,'')+' (Back)');
  // 复制会跨域影响结果的设置层 — 背面与正面用同一套参数
  it.settings=JSON.parse(JSON.stringify(src.settings));
  it.type=src.type;it.noBase=src.noBase;it.kind=src.kind;it.role=src.role;it.group=src.group;
  it.sizeScale=src.sizeScale||1;it._sizeSrc=null;it.pxmm=src.pxmm;it.rot=src.rot;
  it._loopDefaultsSet=src._loopDefaultsSet;it.holeDefaultD=src.holeDefaultD;it.holeDefaultW=src.holeDefaultW;
  // 源图镜像；img 需由 applyRotation 从 imgOrig 烤出（computeCore 本身不做这一步）。
  it.imgOrig=cv;it.oW=src.oW;it.oH=src.oH;it.img=null;
  // 孔：图像相对 mm 坐标，镜像 x（图像中心为轴），y 不变；尺寸/类型照搬。auto 关闭避免重算时被吸回边缘。
  const wMm=src.W/src.pxmm;
  let seq=src._holeSeq||0;
  it.holeList=(src.holeList||[]).map(h=>Object.assign({},h,{
    id:'h'+(++seq),x:Math.round((wMm-(+h.x||0))*1000)/1000,auto:false,
  }));
  it.holeDefaultD=src.holeDefaultD;it.holeDefaultW=src.holeDefaultW;
  it._holesInit=!!it.holeList.length;it._holeSeq=seq;
  // 白墨图（若有）也要镜像，否则与设计层错位
  if(src.customWhite&&src.customWhite.width){
    const wc=document.createElement('canvas');wc.width=src.customWhite.width;wc.height=src.customWhite.height;
    wc.getContext('2d').setTransform(-1,0,0,1,wc.width,0).drawImage(src.customWhite,0,0);
    it.customWhite=wc;
  }
  // 已放置的配件：x 镜像，y 不变（保持原色与比例）
  const wImg=src.W;
  it.accessories=(src.accessories||[]).map(a=>Object.assign({},a,{xMm:Math.round((wImg-(+a.xMm||0))*10)/10}));
  const base=project.items.indexOf(src);
  project.items.splice(base+1,0,it);
  withItem(it,()=>applyRotation()); // 从镜像源图烤出 img/W/H（rot=0 时直接引用）
  setActiveItem(base+1); // 内部会 computeCore + fitAndRender，重算蒙版·刀线·孔等全部派生数据
  // 总览视图里紧挨原主体摆放（右侧留一个间隙），并锁定为手动排版避免 autoLayout 覆盖
  if(typeof boardGapPx==='function'){
    it.placement.x=Math.round((src.placement.x||0)+src.pW+boardGapPx());
    it.placement.y=src.placement.y||0;
    project.sheet.manual=true;
  }
  if(project.ui.view==='board')renderBoard();
  renderItemBar();
  toast('⇋ '+t('Mirror back created')+' · '+it.name);
  return true;
}

function loadImageAsync(file){return new Promise(res=>loadImage(file,res));}
// 多个文件 → 多个 item。首个文件在当前 item 为空时放进去，否则新建 item。
async function addImagesAsItems(files){
  files=[...files].filter(f=>f&&/^image\//.test(f.type||'')||/\.(png|jpe?g|webp|gif)$/i.test(f&&f.name||''));
  if(!files.length)return;
  for(let i=0;i<files.length;i++){
    if((S.img&&S.kind!=='plate')||i>0){const from=S;const it=addItem();it.type=from.type;it.noBase=from.noBase;it.settings=JSON.parse(JSON.stringify(from.settings));it.role=from.role;it.group=from.group;it.sizeScale=from.sizeScale||1;it._sizeSrc=null;setActiveItem(project.items.indexOf(it));}
    await loadImageAsync(files[i]);
  }
  renderItemBar();
}
async function addImagesFromPicker(){const fs=await openImages(true,'goods-img');if(fs&&fs.length)addImagesAsItems(fs);}

// 按连通分量（人物单位）切开当前 item 的图，各自成为一个 item。原 item 被这些碎片替代。
function splitCurrentItem(){
  if(!S.img||!S.srcMaskData)return false;
  const {comps,labels}=personComps(S.srcMaskData); // 碎片并入大块 → 还原成人眼所见的'个体'单位
  if(comps.length<2){toast('🍓 '+t('Only one object to split'));return false;}
  const W=S.pW,H=S.pcH;
  const srcC=document.createElement('canvas');srcC.width=W;srcC.height=H;
  const sg=srcC.getContext('2d');sg.drawImage(S.img,S.xImg,S.yImg,S.W,S.H);
  const src=sg.getImageData(0,0,W,H);
  const settings=JSON.parse(JSON.stringify(S.settings));
  const type=S.type,noBase=S.noBase,base=project.items.indexOf(S),name=S.name;
  const made=[];
  // 把所有不属于大块的标签（小碎片·小于 4mm² 的碎块）并入最近的大块 — 不丢弃任何像素
  const bigIds=new Set(comps.map(c=>c.id));
  const lbb=new Map(); // label → bbox
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const l=labels[y*W+x];if(!l||bigIds.has(l))continue;let b=lbb.get(l);if(!b){b={minX:x,minY:y,maxX:x,maxY:y};lbb.set(l,b);}else{if(x<b.minX)b.minX=x;if(x>b.maxX)b.maxX=x;if(y<b.minY)b.minY=y;if(y>b.maxY)b.maxY=y;}}
  const own=new Map(comps.map(c=>[c.id,new Set([c.id])]));
  for(const [l,b] of lbb){
    const cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;let best=comps[0],bd=1e18;
    for(const c of comps){const dx=Math.max(c.minX-cx,0,cx-c.maxX),dy=Math.max(c.minY-cy,0,cy-c.maxY);const d=dx*dx+dy*dy;if(d<bd){bd=d;best=c;}}
    own.get(best.id).add(l);best.minX=Math.min(best.minX,b.minX);best.maxX=Math.max(best.maxX,b.maxX);best.minY=Math.min(best.minY,b.minY);best.maxY=Math.max(best.maxY,b.maxY);
  }
  comps.forEach((c,k)=>{
    const pad=2;const x0=Math.max(0,c.minX-pad),y0=Math.max(0,c.minY-pad),x1=Math.min(W-1,c.maxX+pad),y1=Math.min(H-1,c.maxY+pad);
    const cw=x1-x0+1,ch=y1-y0+1;
    const out=sg.createImageData(cw,ch);const d=out.data,s=src.data;const mine=own.get(c.id);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const lab=labels[y*W+x];if(!lab||!mine.has(lab))continue;
      const si=(y*W+x)*4,di=((y-y0)*cw+(x-x0))*4;
      d[di]=s[si];d[di+1]=s[si+1];d[di+2]=s[si+2];d[di+3]=s[si+3];
    }
    const cv=document.createElement('canvas');cv.width=cw;cv.height=ch;cv.getContext('2d').putImageData(out,0,0);
    const it=newItem(`${name.replace(/\.[^.]+$/,'')}-${k+1}`);
    it.settings=JSON.parse(JSON.stringify(settings));it.type=type;it.noBase=noBase;it.group=S.group;
    it.imgOrig=cv;it.oW=cw;it.oH=ch;it.rot=0;it.img=cv;it.W=cw;it.H=ch;it.pxmm=S.pxmm;
    project.items.splice(base+1+k,0,it);made.push(it);
  });
  project.items.splice(base,1);
  S=null;
  for(let k=made.length-1;k>=0;k--)setActiveItem(project.items.indexOf(made[k])); // 从后往前计算，最后让第一个碎片处于激活状态
  toast('✂ '+t('Objects')+' '+made.length+t(' split into items'));
  renderItemBar();
  return true;
}
