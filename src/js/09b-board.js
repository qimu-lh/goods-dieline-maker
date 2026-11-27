// ===== 画板排布（多个 item 共用一个画板） =====
// 把多个 item 排在一张画板上预览（总览视图）并导出为一个文件。
// 坐标系：把各 item 自己的画板(pW×pH，原点 0,0)按 placement.x/y 移到画板上。
// 已有导出代码都以 docRect() 为基准绘制，因此把画板原点设为 -placement 的 boardDoc 传给 withDoc，
// 就能让'绘制单个 item'的代码原样画在'画板上的正确位置'。

function multiBoardMode(){return project.items.filter(i=>i.img).length>1&&$('multiExp')&&$('multiExp').value==='board';}
function boardGapPx(){return Math.round(px(Math.max(0,+($('boardGap')&&$('boardGap').value)||3)));}
function itemsWithImg(){return project.items.filter(i=>i.img&&i.pW>0);}

// 把其他 item 当作当前 item 处理：连面板值(DOM)也切换成该 item 的，再恢复。
// （因为计算·导出代码目前仍通过 $('id') 读设置）
function withItem(it,fn){
  const prev=S;if(it===prev)return fn();
  syncSettingsFromDOM(prev);
  S=it;applySettingsToDOM(it);
  if(typeof ensurePlateFresh==='function')ensurePlateFresh(it);
  try{return fn();}
  finally{S=prev;applySettingsToDOM(prev);}
}

// item 内容超出自身画板的余量（画板 px，四周）：尺寸标注外扩 + 配件外伸。
// 画板必须装下这些内容，否则导出文件不完整。
function itemOverflowBox(it){
  const o={l:0,t:0,r:0,b:0};
  withItem(it,()=>{
    if(typeof tagCanvasMargin==='function'){
      const E=tagCanvasMargin();
      if(E>0){o.l=E;o.t=E;o.r=E;o.b=E;}
    }
    for(const a of (it.accessories||[])){
      const key=a.id||accKey(a.style,a.colorId),base=accBaseSize(key),k=it.sizeScale||1;
      const cx=it.xImg+px(+a.xMm||0),cy=it.yImg+px(+a.yMm||0);
      const hw=px(base.w*k)/2+px(1),hh=px(base.h*k)/2+px(1);
      o.r=Math.max(o.r,cx+hw-it.pW);o.b=Math.max(o.b,cy+hh-it.pH);
      o.l=Math.max(o.l,-(cx-hw));o.t=Math.max(o.t,-(cy-hh));
    }
  });
  return {l:Math.ceil(o.l),t:Math.ceil(o.t),r:Math.ceil(o.r),b:Math.ceil(o.b)};
}

// 自动排布：按高度从大到小做货架(shelf)填充。画板尺寸固定时按其宽度，否则取约成正方形的宽度。
// 每个产品的占地 = 自身画板 + 标注/配件的外伸余量，画板自动装下所有产品与尺寸线。
function autoLayout(){
  const its=itemsWithImg();if(!its.length)return {w:0,h:0};
  const gap=boardGapPx();
  const ov=its.map(it=>itemOverflowBox(it));
  const fw=k=>its[k].pW+ov[k].l+ov[k].r, fh=k=>its[k].pH+ov[k].t+ov[k].b;
  const fixed=$('boardOn')&&$('boardOn').checked&&+$('boardW').value>=10&&+$('boardH').value>=10;
  let BW;
  if(fixed)BW=Math.round(px(+$('boardW').value));
  else{
    const area=its.reduce((a,_,k)=>a+(fw(k)+gap)*(fh(k)+gap),0);
    BW=Math.max(Math.ceil(Math.sqrt(area)*1.15),Math.max.apply(null,its.map((_,k)=>fw(k)))+gap*2);
  }
  if(project.sheet.manual&&!(project.sheet.board&&project.sheet.board.fixed!==fixed)){ // 保留手动拖拽的位置，画板按内容自适应
    const mx=Math.max.apply(null,its.map((i,k)=>i.placement.x+i.pW+ov[k].r))+gap;
    const my=Math.max.apply(null,its.map((i,k)=>i.placement.y+i.pH+ov[k].b))+gap;
    project.sheet.board={w:fixed?BW:Math.round(mx),h:fixed?Math.round(px(+$('boardH').value)):Math.round(my),fixed};
    return project.sheet.board;
  }
  const order=its.map((_,k)=>k).sort((a,b)=>fh(b)-fh(a));
  let x=gap,y=gap,rowH=0,maxX=0;
  for(const k of order){
    const it=its[k];
    if(x+fw(k)+gap>BW&&x>gap){x=gap;y+=rowH+gap;rowH=0;}
    it.placement.x=Math.round(x+ov[k].l);it.placement.y=Math.round(y+ov[k].t); // 产品原点内缩，给左侧/上方的标注留位
    x+=fw(k)+gap;rowH=Math.max(rowH,fh(k));maxX=Math.max(maxX,x);
  }
  const BH=fixed?Math.round(px(+$('boardH').value)):Math.round(y+rowH+gap);
  project.sheet.board={w:Math.round(fixed?BW:maxX),h:BH,fixed};
  return project.sheet.board;
}
function boardSize(){return project.sheet.board||autoLayout();}
function boardDoc(it){const B=boardSize();return {x:-it.placement.x,y:-it.placement.y,w:B.w,h:B.h,part:'all',name:''};}
function boardOverflow(){ // 在固定画板上超出边界的 item
  const B=boardSize();return itemsWithImg().filter(i=>i.placement.x+i.pW>B.w||i.placement.y+i.pH>B.h);
}

// ---- 总览视图（预览） ----
function renderBoard(){
  const B=autoLayout();if(!B.w){return;}
  const maxW=Math.min(view.parentElement.clientWidth-4,900);
  const sc=Math.min(1,maxW/B.w,700/B.h);
  view.width=Math.round(B.w*sc);view.height=Math.round(B.h*sc);
  vctx.setTransform(1,0,0,1,0,0);vctx.clearRect(0,0,view.width,view.height);
  vctx.fillStyle='#fff';vctx.fillRect(0,0,view.width,view.height);
  vctx.strokeStyle='#bbb';vctx.setLineDash([6,4]);vctx.strokeRect(0.5,0.5,view.width-1,view.height-1);vctx.setLineDash([]);
  const over=new Set(boardOverflow());
  for(const it of itemsWithImg()){
    withItem(it,()=>{
      const c=withDoc({x:0,y:0,w:S.pW,h:S.pH,part:'all',name:''},()=>layerCanvas('preview'));
      vctx.drawImage(c,it.placement.x*sc,it.placement.y*sc,S.pW*sc,S.pH*sc);
      if(sizeTagOn()&&it.sizeTag&&it.sizeTag.on)drawSizeTag(vctx,sc,it.placement.x*sc,it.placement.y*sc);
    });
    if(it===S||over.has(it)){
      vctx.strokeStyle=over.has(it)?'#ff2d55':'var(--pink-deep)';vctx.lineWidth=over.has(it)?2:1;
      vctx.setLineDash([4,3]);vctx.strokeRect(it.placement.x*sc+0.5,it.placement.y*sc+0.5,it.pW*sc-1,it.pH*sc-1);vctx.setLineDash([]);
    }
  }
  const info=$('stageInfo');
  if(info)info.innerHTML=`${t('Board view')} · ${t('Backing')} ${tomm(B.w).toFixed(0)}×${tomm(B.h).toFixed(0)}mm · ${pcs(itemsWithImg().length)}`+(over.size?` · <b style="color:#ff2d55">⚠ ${over.size}${t(' item(s) exceed the board')}</b>`:'');
}
function resetLayout(){project.sheet.manual=false;autoLayout();renderBoard();}
function setBoardView(on){
  project.ui.view=on?'board':'draft';
  if(on)renderBoard();else if(S.img){fitAndRender();updateInfo();}
  renderItemBar();
}

// ---- 合版导出 ----
// 在画板尺寸的画布上按 item 叠加图层。
function boardLayerCanvas(kind){ // kind: 'design'|'cut'|'preview'|'white'
  const B=boardSize();
  const out=document.createElement('canvas');out.width=B.w;out.height=B.h;const g=out.getContext('2d');
  for(const it of itemsWithImg()){
    withItem(it,()=>withDoc(boardDoc(it),()=>{
      const c=kind==='white'?($('whiteLayer').checked?whiteLayerCanvas():null):layerCanvas(kind);
      if(c)g.drawImage(c,0,0);
    }));
  }
  return out;
}
// 所有产品的标注外扩最大值（画板 px）——合版 PSD 画布与预览 PNG 外扩共用
function boardTagMargin(){
  return itemsWithImg().reduce((m,it)=>Math.max(m,withItem(it,()=>typeof tagCanvasMargin==='function'?tagCanvasMargin():0)),0);
}
async function exportZipBoard(zip){
  autoLayout();
  const B=boardSize();
  const withWhite=itemsWithImg().some(it=>withItem(it,()=>$('whiteLayer').checked));
  zip.file('design.png',await canvasBlob(boardLayerCanvas('design')));
  zip.file('cutline.png',await canvasBlob(boardLayerCanvas('cut')));
  if(withWhite)zip.file('white.png',await canvasBlob(boardLayerCanvas('white')));
  // preview：带上尺寸标注 — 画布四周外扩，标注画在画板外也完整可见
  const M=boardTagMargin();
  const pv=document.createElement('canvas');pv.width=B.w+2*M;pv.height=B.h+2*M;
  const g=pv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,pv.width,pv.height);
  g.drawImage(boardLayerCanvas('preview'),M,M);
  if(M)for(const it of itemsWithImg())withItem(it,()=>withDoc(boardDoc(it),()=>{
    const L=sizeTagExportCanvas();
    if(L)g.drawImage(L.canvas,M+L.dx+it.placement.x,M+L.dy+it.placement.y);
  }));
  zip.file('preview.png',await canvasBlob(pv));
  const blob=await zip.generateAsync({type:'blob'});
  saveBlob(blob,'goods_board.zip');
}
async function exportPdfBoard(jsPDF){
  const B=autoLayout();
  const wMm=B.w/S.pxmm,hMm=B.h/S.pxmm;
  const doc=new jsPDF({unit:'mm',format:[wMm,hMm],orientation:wMm>hMm?'landscape':'portrait'});
  const its=itemsWithImg();
  const anyWhite=its.some(it=>withItem(it,()=>$('whiteLayer').checked&&!(keepCustomColors())));
  const pages=['design','cut'].concat(anyWhite?['white']:[]);const warned={done:false};
  pages.forEach((kind,pi)=>{
    if(pi>0)doc.addPage([wMm,hMm],wMm>hMm?'landscape':'portrait');
    its.forEach((it,ii)=>withItem(it,()=>withDoc(boardDoc(it),()=>pdfDrawPage(doc,kind,{warnRaster:true,warned}))));
  });
  saveBlob(doc.output('blob'),'goods_board.pdf');
}
function exportSvgBoard(){
  const B=autoLayout();const col=$('cutcol').value;
  let body='';
  for(const it of itemsWithImg()){
    body+=withItem(it,()=>`<g id="${it.id}" transform="translate(${it.placement.x} ${it.placement.y})">\n${withDoc({x:0,y:0,w:S.pW,h:S.pH,part:'all',name:''},()=>svgPaths())}</g>\n`);
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${B.w}" height="${B.h}" viewBox="0 0 ${B.w} ${B.h}">\n<!-- 刀线(cut) stroke=${col} → 替换为印厂专色。单位 px = 1/${(+$('dpi').value||300)} inch -->\n${body}</svg>`;
  saveBlob(new Blob([svg],{type:'image/svg+xml'}),'goods_board.svg');
}
// 合版 PSD：把每个 item 的尺寸标注图层放进总画板。
// sizeTagPsdLayer 在 item 的画板坐标下工作（docRect 已按 boardDoc 偏移），
// 图层 left/top 再加回 placement 即得总画板坐标；off = 画布外扩量（画板 px）。
function pushBoardTagLayers(layers,off){
  off=off||0;
  for(const it of itemsWithImg())withItem(it,()=>withDoc(boardDoc(it),()=>{
    const L=sizeTagPsdLayer();
    if(L)layers.push({name:'Size labels',left:L.left+it.placement.x+off,top:L.top+it.placement.y+off,imageData:L.imageData});
  }));
}
function exportPsdBoard(agPsd){
  const B0=autoLayout();const its=itemsWithImg();
  const dpiV=+$('dpi').value||300;
  const M=boardTagMargin(); // 画布四周外扩 — 标注画在产品外也完整在文件里
  const B={w:B0.w+2*M,h:B0.h+2*M};
  const off=l=>{l.left=(l.left||0)+M;l.top=(l.top||0)+M;return l;};
  const design=boardLayerCanvas('design').getContext('2d').getImageData(0,0,B0.w,B0.h);
  const cut=boardLayerCanvas('cut').getContext('2d').getImageData(0,0,B0.w,B0.h);
  const anyWhite=its.some(it=>withItem(it,()=>$('whiteLayer').checked));
  const white=anyWhite?boardLayerCanvas('white').getContext('2d').getImageData(0,0,B0.w,B0.h):null;
  if($('psdColorMode').value==='cmyk'){
    const layersC=[off({name:'Design',left:0,top:0,imageData:design}),off({name:'Cutline',left:0,top:0,imageData:cut})];
    if(white)layersC.push(off({name:'White',left:0,top:0,imageData:white}));
    pushBoardTagLayers(layersC,M); // 尺寸标注同步导出
    const bufC=writeCmykPsd({width:B.w,height:B.h,dpi:dpiV,layers:layersC});
    saveBlob(new Blob([bufC],{type:'image/vnd.adobe.photoshop'}),'goods_board_CMYK.psd');return;
  }
  const emptyPx={width:1,height:1,data:new Uint8ClampedArray(4)};
  let cutPaths=[],whitePaths=[];
  for(const it of its)withItem(it,()=>withDoc(boardDoc(it),()=>{
    cutPaths=cutPaths.concat(buildCutBezierPaths());
    const slp=shapeLoop();const R=docRect();
    if(slp)cutPaths.push(shiftPath(loopToBezierPath(slp),R.x,R.y));
    if($('whiteLayer').checked&&!(whiteHasGradient()||keepCustomColors()||$('whiteFormat').value==='raster')){
      const wl=whiteVectorLoops();whitePaths=whitePaths.concat(withWhiteFit(()=>wl.map(l=>shiftPath(loopToBezierPath(l),R.x,R.y))));
    }
  }));
  if(M){ // 画布原点外移 M — 矢量路径随之平移，刀线仍对准产品
    cutPaths=cutPaths.map(p=>shiftPath(p,-M,-M));
    whitePaths=whitePaths.map(p=>shiftPath(p,-M,-M));
  }
  const children=[off({name:'Cutline path (vector)',imageData:emptyPx,vectorMask:{paths:cutPaths}}),off({name:'Cutline',imageData:cut})];
  if(white){if(whitePaths.length)children.unshift(off({name:'White path (vector)',imageData:emptyPx,vectorMask:{paths:whitePaths}}));children.push(off({name:'White',imageData:white}));}
  children.push(off({name:'Design',imageData:design}));
  pushBoardTagLayers(children,M); // 尺寸标注同步导出（最上层）
  const psd={width:B.w,height:B.h,children,imageResources:{resolutionInfo:{horizontalResolution:dpiV,horizontalResolutionUnit:'PPI',widthUnit:'Millimeters',verticalResolution:dpiV,verticalResolutionUnit:'PPI',heightUnit:'Millimeters'}}};
  try{const buf=agPsd.writePsd(psd);saveBlob(new Blob([buf],{type:'image/vnd.adobe.photoshop'}),'goods_board.psd');}
  catch(err){showExpWarn('PSD error: '+err.message);}
}

function boardPick(e){ // 在总览视图中点击处的 item 设为激活
  const B=boardSize();const r=view.getBoundingClientRect();const sc=view.width/B.w;
  const x=(e.clientX-r.left)/sc,y=(e.clientY-r.top)/sc;
  const hit=itemsWithImg().slice().reverse().find(it=>x>=it.placement.x&&x<=it.placement.x+it.pW&&y>=it.placement.y&&y<=it.placement.y+it.pH);
  if(hit&&hit!==S){setActiveItem(project.items.indexOf(hit));renderBoard();renderItemBar();}
}
