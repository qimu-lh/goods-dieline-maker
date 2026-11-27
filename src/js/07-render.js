// ===== 渲染 =====
function hasHole(){return S.type==='ring_hole'||S.type==='ring_tab';}
// 第 4 步调尺寸后：棋盘格底图保持原尺寸，产品居中等比缩放；标注开启时四周预留标线空间。
// zoom 只乘在预览 scale 上：画布尺寸、真实刀线/尺寸/导出/保存都不受影响。
function fitAndRender(){
  if(project.ui.view==='board'){renderBoard();return;}
  const maxW=Math.min(Math.max(200,view.parentElement.clientWidth-4),900);
  const f=(project.ui.view!=='final'&&S.viewFixed&&+S.viewFixed.w>0)?S.viewFixed:null;
  const zoom=typeof viewZoom==='function'?viewZoom():1;
  let W,H,base,sc;
  if(f){
    W=Math.round(Math.min(f.w,maxW));H=Math.max(200,Math.round(f.h*W/f.w));
    const b=sizeBoundsOf(S);
    if(b){
      const labels=!!(sizeTagOn()&&S.sizeTag&&S.sizeTag.on);
      const rx=labels?52:14,ry=labels?30:14; // 标线 + 数值牌所需空间（屏幕 px）
      // 视觉缩放只服务「看得清」：过大就缩小塞进画布，过小就适度放大填满。
      // FIT_PAD 让产品只占可用区的一部分，四周留出更宽松的空白，不会顶到画布边缘。
      // 上限 2.5 避免预览重采样过度模糊；这些都只参与预览变换，绝不进入导出/标注的物理尺寸计算。
      const FIT_PAD=0.78;
      base=Math.min(2.5,(W-2*rx)/Math.max(1,b.x1-b.x0),(H-2*ry)/Math.max(1,b.y1-b.y0))*FIT_PAD;
      sc=base*zoom;
      S.viewOffX=Math.round(W/2-(b.x0+b.x1)/2*sc);
      S.viewOffY=Math.round(H/2-(b.y0+b.y1)/2*sc);
    }else{
      base=Math.min(1,W/Math.max(1,S.pW),H/Math.max(1,S.pH));
      sc=base*zoom;
      S.viewOffX=Math.round((W-S.pW*sc)/2);S.viewOffY=Math.round((H-S.pH*sc)/2);
    }
  }else{
    // 无锁定画布：先按自然适配算出稳定的查看视口，缩放只改变产品在这块视口里的显示比例。
    base=Math.min(1,maxW/Math.max(1,S.pW));
    W=Math.round(S.pW*base);H=Math.round(S.pH*base);
    sc=base*zoom;
    const b=sizeBoundsOf(S);
    if(b){ // 按真实成品外框居中：缩放时产品本体始终在视口中央，不被留白/五金的不对称带偏
      S.viewOffX=Math.round(W/2-(b.x0+b.x1)/2*sc);
      S.viewOffY=Math.round(H/2-(b.y0+b.y1)/2*sc);
    }else{
      S.viewOffX=Math.round((W-S.pW*sc)/2);S.viewOffY=Math.round((H-S.pH*sc)/2);
    }
  }
  S.scale=Math.max(0.002,sc);
  // 放大时画布跟着放大，产品才不会被画布边缘裁掉；外层 .view-scroll 提供滚轮滚动。
  // 缩小时画布保持适配尺寸（产品变小、留白变多），布局依旧稳定。
  const grow=zoom>1?zoom:1;
  const CW=Math.max(1,Math.round(W*grow)),CH=Math.max(1,Math.round(H*grow));
  // 放大后的新视线中心 = 放大后的画布中心（偏移也要按 grow 重算，否则产品会偏到角落）
  if(grow!==1){
    S.viewOffX+=Math.round((CW-W)/2);
    S.viewOffY+=Math.round((CH-H)/2);
  }
  view.width=CW;view.height=CH;
  render();
  if(typeof updateZoomUI==='function')updateZoomUI();
}
function checker(ctx,w,h){const s=12;const dark=document.body.classList.contains('dark');const a=dark?'#24242a':'#f4f4f6',b=dark?'#1e1e23':'#fff';for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s){ctx.fillStyle=((x/s+y/s)&1)?a:b;ctx.fillRect(x,y,s,s);}}
function strokeLoop(ctx,l,sc){
  if((S.anchorMin||S.showAnchors)&&l.length>8){ // 锚点最小化·显示锚点：用与导出相同的拟合曲线预览（所见即文件）
    try{
      const k=l._fk||(l._fk=toBezierKnots(loopForPath(l),l));
      if(k.length>1){
        ctx.beginPath();
        ctx.moveTo(k[0].points[2]*sc,k[0].points[3]*sc);
        for(let i=0;i<k.length;i++){
          const a=k[i].points,b=k[(i+1)%k.length].points;
          ctx.bezierCurveTo(a[4]*sc,a[5]*sc,b[0]*sc,b[1]*sc,b[2]*sc,b[3]*sc);
        }
        ctx.closePath();ctx.stroke();
        if(S.showAnchors)drawAnchors(ctx,k,sc);
        return;
      }
    }catch(e){}
  }
  ctx.beginPath();ctx.moveTo(l[0][0]*sc,l[0][1]*sc);for(let i=1;i<l.length;i++)ctx.lineTo(l[i][0]*sc,l[i][1]*sc);ctx.closePath();ctx.stroke();
}
function drawAnchors(ctx,knots,sc){ // 锚点预览：圆 = 平滑，方块 = 尖角
  ctx.save();
  for(const kn of knots){
    const x=kn.points[2]*sc,y=kn.points[3]*sc;
    ctx.beginPath();
    if(kn.linked!==false){
      ctx.arc(x,y,3,0,Math.PI*2);
      ctx.fillStyle='#fff';ctx.fill();
      ctx.lineWidth=1.6;ctx.strokeStyle='#c2185b';ctx.stroke();
    }else{
      ctx.rect(x-3,y-3,6,6);
      ctx.fillStyle='#c2185b';ctx.fill();
      ctx.lineWidth=1.2;ctx.strokeStyle='#fff';ctx.stroke();
    }
  }
  ctx.restore();
}
function holeClearOK(h){if(S.type==='ring_tab')return true;const hr=holeRPx(h);
  // 孔心必须落在成品轮廓内 —— 否则会被放到画板空白角落（四角在刀线外，但离刀线很远）
  let inside=false;
  for(const lp of S.loops){if(pointInPoly(h.x,h.y,lp)){inside=true;break;}}
  if(!inside)return false;
  let md=1e9;for(const lp of S.loops)for(const p of lp){const d=Math.hypot(p[0]-h.x,p[1]-h.y);if(d<md)md=d;}return md>=hr+px(1.5);}
function previewCutWidth(){ // 仅用于画布预览：刀线在任何视觉缩放下都至少 3 屏幕 px，看得清。
  // 绝不用于导出——导出走 09-export.js / 10-vector.js 的 px(cutw)，线宽、位置、尺寸保持真实裁切值。
  const real=px(+$('cutw').value)*S.scale;
  return Math.max(3,real);
}
function render(){
  if(project.ui.view==='board'){renderBoard();return;}
  if(project.ui.view==='final'){renderFinal();return;}
  vctx.setTransform(1,0,0,1,0,0);
  vctx.clearRect(0,0,view.width,view.height);checker(vctx,view.width,view.height);
  const vox=S.viewOffX||0,voy=S.viewOffY||0;
  vctx.setTransform(1,0,0,1,vox,voy); // 固定底图下产品居中：所有画板坐标整体平移
  const gdx=(S._imgDragPreview?S._imgDragPreview.dx:0)*S.scale,gdy=(S._imgDragPreview?S._imgDragPreview.dy:0)*S.scale;
  if(S._imgDragPreview)vctx.globalAlpha=0.85;
  vctx.drawImage(S.img,S.xImg*S.scale+gdx,S.yImg*S.scale+gdy,S.W*S.scale,S.H*S.scale);
  if(S.baseUp&&S.baseImg){ // 单独上传的底座图也画在底座画板上（预览与导出一致）
    const b=S.baseUp;
    vctx.drawImage(S.baseImg,b.x0*S.scale,b.y0*S.scale,b.sw*S.scale,b.sh*S.scale);
  }
  vctx.globalAlpha=1;
  if($('whitePreview').checked&&S._whitePrevC&&!S._imgDragPreview){ // 白墨预览 — 叠在图形"之上"的半透明覆盖层
    vctx.globalAlpha=0.45;
    vctx.drawImage(S._whitePrevC,0,0,S.pW*S.scale,S.pH*S.scale);
    vctx.globalAlpha=1;
  }
  paintAccessories(vctx,S.scale,true); // 配件：原色裁切图，随产品等比缩放与画布偏移（预览带选中框）
  // （图像虚影期间刀线的 alpha 由 paintCut 内部设定，下面恢复）
  const lw=previewCutWidth(),col=$('cutcol').value;
  vctx.lineJoin='round';vctx.lineCap='round';vctx.strokeStyle=col;vctx.lineWidth=lw;
  for(const l of S.loops)strokeLoop(vctx,l,S.scale);
  const baseWarn=S.type==='stand'&&!S.tabConnectOK;
  if(baseWarn){vctx.strokeStyle='#ff2d55';}
  for(const l of S.baseLoops)strokeLoop(vctx,l,S.scale);
  if(baseWarn){vctx.strokeStyle=col;} // 恢复原色（避免影响后续打孔渲染）
  if(hasHole()){
    for(const h of S.holes){
      const hr=holeRPx(h)*S.scale,ok=holeClearOK(h);
      vctx.strokeStyle=ok?col:'#ff2d55';vctx.lineWidth=lw;
      vctx.beginPath();vctx.arc(h.x*S.scale,h.y*S.scale,hr,0,7);vctx.stroke();
      const hx=h.x*S.scale,hy=h.y*S.scale;vctx.strokeStyle=ok?'rgba(236,0,140,.5)':'#ff2d55';vctx.lineWidth=1;
      vctx.beginPath();vctx.moveTo(hx-6,hy);vctx.lineTo(hx+6,hy);vctx.moveTo(hx,hy-6);vctx.lineTo(hx,hy+6);vctx.stroke();
    }
    // 选中的打孔/挂环：虚线圆环（两种挂件现在统一按「孔」选中，圆环按各自的挂环半径画）
    if(S.selKind==='hole'&&S.selSet.size){
      vctx.strokeStyle='#3b82d6';vctx.lineWidth=1.5;vctx.setLineDash([5,4]);
      for(const i of S.selSet){const h=S.holes[i];if(!h)continue;
        const rr=(S.type==='ring_tab'?earRadiusOf(h):holeRPx(h))*S.scale+7;
        vctx.beginPath();vctx.arc(h.x*S.scale,h.y*S.scale,rr,0,7);vctx.stroke();}
      vctx.setLineDash([]);
    }}
  if(S.type==='stand'&&S.moveTabMode&&S.standComps){ // 插舌手柄（多选可视化）
    const tH=px(+$('tabH').value);
    S.standComps.forEach((c,i)=>{
      const hx2=c.tabCx*S.scale,hy2=(c.maxY+tH/2)*S.scale;
      const sel=S.selKind==='tab'&&S.selSet.has(i);
      vctx.beginPath();vctx.arc(hx2,hy2,8,0,7);
      vctx.fillStyle=sel?'rgba(59,130,214,.85)':'rgba(255,255,255,.85)';vctx.fill();
      vctx.strokeStyle='#3b82d6';vctx.lineWidth=1.5;
      if(sel)vctx.setLineDash([4,3]);
      vctx.stroke();vctx.setLineDash([]);
    });
  }
  if(S.type==='korotto'&&S.rolyInfo)drawRolyMarks();
  const sl=shapeLoop();
  if(sl){vctx.strokeStyle=$('shapeCol').value;vctx.lineWidth=lw;strokeLoop(vctx,sl,S.scale);}
  vctx.setTransform(1,0,0,1,0,0);
  if(sizeTagOn())drawSizeTag(vctx,S.scale,vox,voy); // 尺寸标注只画在草稿预览，不进导出图层
}
function drawRolyMarks(){ // 重心 · 接地点 · 底部线
  const s=S.scale;
  for(const r of S.rolyInfo){
    const bad=!r.ok;
    const col=bad?'#ff2d55':'#3b82d6';
    vctx.save();
    vctx.strokeStyle=col;vctx.lineWidth=1.2;vctx.setLineDash([5,4]);
    vctx.beginPath();vctx.moveTo(r.arcCx*s,(r.cy-14/s)*s);vctx.lineTo(r.arcCx*s,r.bottomY*s);vctx.stroke(); // 垂直平衡线
    vctx.beginPath();vctx.moveTo((r.xL-4)*s,r.bottomY*s);vctx.lineTo((r.xR+4)*s,r.bottomY*s);vctx.stroke(); // 底部（接地）线
    vctx.setLineDash([]);
    const cx=r.cx*s,cy=r.cy*s;
    vctx.beginPath();vctx.arc(cx,cy,7,0,7);
    vctx.fillStyle='rgba(255,255,255,.9)';vctx.fill();vctx.strokeStyle=col;vctx.lineWidth=1.6;vctx.stroke();
    vctx.beginPath();vctx.moveTo(cx-7,cy);vctx.lineTo(cx+7,cy);vctx.moveTo(cx,cy-7);vctx.lineTo(cx,cy+7);vctx.stroke(); // 重心十字
    vctx.beginPath();vctx.arc(r.arcCx*s,r.bottomY*s,3,0,7);vctx.fillStyle=col;vctx.fill(); // 接地点
    vctx.restore();
  }
}
function countAnchors(){ // 导出路径的总锚点数（共享拟合缓存 l._fk — 避免渲染与计数重复计算）
  if(!S.img||!S.loops)return 0;
  const fit=l=>(l._fk||(l._fk=toBezierKnots(loopForPath(l),l)));
  let n=0;
  for(const l of S.loops)n+=fit(l).length;
  for(const l of S.baseLoops)n+=fit(l).length;
  if(hasHole())n+=S.holes.length*4;
  const sl=shapeLoop();
  if(sl)n+=toBezierKnots(loopForPath(sl),sl).length;
  return n;
}
function updateInfo(){
  const sil=S.rawBbox?` · ${t('Art area')} <b>${tomm(S.rawBbox.maxX-S.rawBbox.minX).toFixed(1)}×${tomm(S.rawBbox.maxY-S.rawBbox.minY).toFixed(1)}mm</b>`:'';
  S._whitePrevC=($('whitePreview').checked&&S.img)?whitePreviewCanvas():null;
  if(typeof updWhiteSimplifyNote==='function')updWhiteSimplifyNote();
  const dpiTag=(S.dpiDetected&&+$('dpi').value===S.dpiDetected)?` <span style="color:#c85b7c">(${t('auto-detected')})</span>`:'';
  {
    let touch=false;
    if(S.boardOn){
      const m2=2;
      for(const l of S.loops.concat(S.baseLoops))for(const p2 of l){
        if(p2[0]<m2||p2[1]<m2||p2[0]>S.pW-m2||p2[1]>S.pcH-m2){touch=true;break;}
      }
    }
    const bw=$('boardWarn');
    if(S._earClamped){
      bw.textContent=t('Not enough board space — the loop was moved inward. If it sinks too deep into the art, enlarge the board or drag the art down.');
      bw.style.display='block';
    }else if(touch){
      bw.textContent=t('Board too small — cutline/attachments may be clipped. Enlarge the board or reduce art size.');
      bw.style.display='block';
    }else bw.style.display='none';
  }
  if(S.rawBbox&&document.activeElement!==$('targetW')&&document.activeElement!==$('targetH')){
    $('targetW').value=tomm(S.rawBbox.maxX-S.rawBbox.minX).toFixed(1);
    $('targetH').value=tomm(S.rawBbox.maxY-S.rawBbox.minY).toFixed(1);
  }
  const rotTag=(+S.rot)?` · ${t('Rotation')} <b>${(+S.rot).toFixed(1).replace(/\.0$/,'')}°</b> <span style="opacity:.6">(${S.oW}×${S.oH}px → ${S.W}×${S.H}px)</span>`:'';
  $('sizeInfo').innerHTML=`${t('Source')} <b>${S.W}×${S.H}px</b> · ${t('approx.')} <b>${tomm(S.W).toFixed(1)}×${tomm(S.H).toFixed(1)}mm</b>${sil} @ ${$('dpi').value}dpi${dpiTag}${rotTag}`;
  const parts=[`${t('Cut pieces')} <b>${S.loops.length+S.baseLoops.length}</b>`,`${t('Margin')} <b>${(+$('offset').value).toFixed(1)}mm</b>`];
  { // 成品实物尺寸 — 以真实刀线（各碎片 bbox）为准
    const dim=l=>{
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      for(const p2 of l){if(p2[0]<x0)x0=p2[0];if(p2[0]>x1)x1=p2[0];if(p2[1]<y0)y0=p2[1];if(p2[1]>y1)y1=p2[1];}
      return `${tomm(x1-x0).toFixed(1)}×${tomm(y1-y0).toFixed(1)}`;
    };
    const main=S.loops.map(dim);
    const shown=main.slice(0,3).join(' / ')+(main.length>3?' …':'');
    if(main.length)parts.splice(1,0,`${t('Goods size')} <b>${shown}mm</b>`+(S.baseLoops.length?` · ${t('Base')} <b>${S.baseLoops.map(dim).join(' / ')}mm</b>`:''));
  }
  if(hasHole()){
    if(S.type==='ring_hole'){
      const ds=[...new Set(S.holes.map(h=>holeDia(h)))].sort((a,b)=>a-b);
      parts.push(`${t('Punch hole')} <b>${pcs(S.holes.length)}</b>`+(ds.length?` · ⌀${ds.map(d=>d.toFixed(1)).join(' / ')}mm`:''));
    }else{
      // 挂环：每个孔的孔径可以不同，所以把用到的孔径·外圈都列出来（外圈 = 五金外圈，装上去齐平）
      const ds=[...new Set(S.holes.map(h=>holeDia(h)))].sort((a,b)=>a-b);
      const os=[...new Set(S.holes.map(h=>Math.round(earRadiusOf(h)/S.pxmm*20)/10))].sort((a,b)=>a-b);
      const hw=(typeof currentHW==='function'&&S.holes.length===1)?currentHW():null;
      parts.push(`${t('Punch hole')} <b>${pcs(S.holes.length)}</b> · ⌀${ds.map(d=>d.toFixed(1)).join(' / ')}mm`
        +` · ${t('Loop')} ⌀${os.map(o=>o.toFixed(1)).join(' / ')}mm`
        +(hw?` · ${t(hw.en)}`:''));
    }
  }
  if(S.type==='stand'){
    if(S.noBase)parts.push(`<b>${t('No base')}</b>`);
    else if(S.baseUp)parts.push(`${t('Base')} <b>${t('separate artwork')} ${S.baseUp.wMm.toFixed(1)}×${S.baseUp.hMm.toFixed(1)}mm</b>`);
    else if(S.baseArt)parts.push(`${t('Base')} <b>${t('from artwork')} ${S.baseArt.wMm.toFixed(1)}×${S.baseArt.hMm.toFixed(1)}mm</b>`);
    else parts.push(`${t('Base')} <b>${$('baseW').value}×${$('baseH').value}mm</b>`);
    if(S.standComps&&S.standComps.length>1)parts.push(`${t('Figures')} <b>${S.standComps.length}</b>`);
  }
  if(S.holeFillResult){
    const h=S.holeFillResult;
    if(h.total===0)parts.push(t('No inner holes to fill'));
    else parts.push(`${t('Holes')} <b>${h.filled}/${h.total}</b> ${t('filled')}`+(h.filled<h.total?` (<b style="color:#c85b7c">${t('Large holes remain — raise the size limit')}</b>)`:''));
  }
  if(S.type==='sheet'){
    parts.unshift(`${t('Sticker')} <b>${pcs(S.stickerCount)}</b> ${t('detected')}`);
    if(S.loops.length<S.stickerCount)parts.push(`<b style="color:#c85b7c">${t('Some merged due to margin — reduce it')}</b>`);
  }
  if(S.type==='korotto'){
    parts.push(`${t('Flat bottom')} <b>${$('korottoFlat').value}mm</b>`);
    if(S.korottoComps&&S.korottoComps.length>1)parts.push(`${t('Figures')} <b>${S.korottoComps.length}</b>`);
    if(S.rolyInfo&&S.rolyInfo.length){
      const r=S.rolyInfo.reduce((a,b)=>b.margin<a.margin?b:a); // 以最不稳定的人物为准
      parts.push(`${t('Bottom radius')} <b>${tomm(r.R).toFixed(0)}mm</b>`);
      parts.push(`${t('Center of mass height')} <b>${tomm(r.h).toFixed(1)}mm</b>`);
      parts.push(r.ok?`${t('Self-righting')} <b style="color:#2e9e5b">O</b> · ${t('Clearance')} <b>${Math.round(r.margin*100)}%</b>`
                    :`<b style="color:#ff2d55">⚠ ${t('Center of mass sits above the arc\'s center — it won\'t right itself')}</b>`);
      parts.push(`${t('Max tilt')} <b>${r.tilt.toFixed(0)}°</b>`);
    }
  }
  updRolyStat();
  updWhiteFitNote();
  updBaseArtNote();updBaseUpNote();
  if($('shapeOn').checked)parts.push(`${t('Shape size')} <b>${$('shapeW').value}×${$('shapeH').value}mm</b>`);
  $('anchorInfo').textContent='⚓ '+t('Cutline anchors')+' '+countAnchors();
  $('stageInfo').innerHTML=parts.join(' · ')+(S.type==='stand'&&!S.tabConnectOK?` · <b style="color:#ff2d55">⚠ ${t('Tab may not connect to the art — adjust its position')}</b>`:'');
  if(typeof refreshHoleUI==='function')refreshHoleUI();
  if(typeof updateSizePanel==='function')updateSizePanel();
}
function updRolyStat(){
  const box=$('rolyStat'),fix=$('rolyFix');
  if(!box)return;
  if(!(S.type==='korotto'&&$('korottoMode').value==='roly')){box.innerHTML='';fix.classList.add('hide');return;}
  const info=S.rolyInfo;
  if(!info||!info.length){box.textContent=t('Rounds the bottom so it rocks and returns upright. Drop an image and the radius is derived from its center of mass.');fix.classList.add('hide');return;}
  const r=info.reduce((a,b)=>b.margin<a.margin?b:a);
  const lines=[`${t('Center of mass height')} ${tomm(r.h).toFixed(1)}mm · ${t('Bottom radius')} ${tomm(r.R).toFixed(0)}mm · ${t('Bottom bulge')} ${tomm(r.sag).toFixed(1)}mm · ${t('Max tilt')} ${r.tilt.toFixed(0)}°`];
  if(r.fil>0.5)lines.push(`${t('Arc-end fillet')} ${tomm(r.fil).toFixed(1)}mm`);
  else lines.push(`<b style="color:#c85b7c">${t('The arc ends in a sharp corner — try raising the bottom corner radius')}</b>`);
  const warn=[];
  if(!r.ok)warn.push(t('Center of mass sits above the arc\'s center — it won\'t right itself'));
  if(!r.sagOK)warn.push(t('The arc is deeper than the flat band — the feet may get cut'));
  if(!r.tiltOK)warn.push(t('Bottom is too narrow — it barely rocks'));
  if(r.lean>px(1.5))warn.push(t('Center of mass is off to one side — it will rest tilted'));
  const fixable=!r.ok||!r.sagOK||!r.tiltOK;
  if(warn.length){
    lines.push('<b style="color:#ff2d55">⚠ '+warn.join(' / ')+'</b>');
    fix.classList.toggle('hide',!fixable);
  }else{
    lines.push(`<b style="color:#2e9e5b">✓ ${t('Self-righting')} ${t('Clearance')} ${Math.round(r.margin*100)}%</b>`);
    if(r.byWidth&&!$('rolyManual').checked)lines.push(t('The bottom is wide, so its width set the radius instead of the wobble strength.'));
    fix.classList.add('hide');
  }
  box.innerHTML=lines.join('<br>');
}
function rolyAutoFix(){ // 一次性消除所有告警原因
  const info=S.rolyInfo;if(!info||!info.length)return;
  const manual=$('rolyManual').checked;
  let flatMm=+$('korottoFlat').value,rMm=+$('rolyR').value;
  const changed=[];
  for(const r of info){
    // 半径不足（无法回正 / 圆弧太深）→ 改为计算出的推荐半径。自动模式本身已是推荐值，无需处理。
    if(manual&&(!r.ok||!r.sagOK)){
      const need=Math.ceil(tomm(r.rFloor));
      if(need>rMm){rMm=Math.min(600,need);changed.push(t('Bottom radius'));}
    }
    // 底部太窄不会摇摆 → 增大平坦带会扩大扫描范围，底宽也随之变宽
    if(!r.tiltOK||(!manual&&!r.sagOK)){
      const need=Math.min(30,Math.max(flatMm+3,Math.ceil(tomm(r.sag)/0.8)+1));
      if(need>flatMm){flatMm=need;changed.push(t('Flat bottom'));}
    }
  }
  if(!changed.length){toast('🍓 '+t('Nothing left to fix'));return;}
  $('korottoFlat').value=flatMm;$('korottoFlatV').textContent=flatMm;
  $('rolyR').value=rMm;
  toast('⚡ '+[...new Set(changed)].join(' · ')+' '+t('adjusted'));
  recompute(true);
}

// ===== 完成预览 =====
// 把白墨与图形叠在透明亚克力（或贴纸纸面）上的"实物"观感。不画刀线与锚点。
// 板 = 最终轮廓蒙版(mainMaskData) · 底座 = baseLoops · 白墨 = whiteLayerCanvas · 图形 = S.img
function loopPath(ctx,l,sc){ctx.moveTo(l[0][0]*sc,l[0][1]*sc);for(let i=1;i<l.length;i++)ctx.lineTo(l[i][0]*sc,l[i][1]*sc);ctx.closePath();}
function renderFinal(){
  const sc=S.scale,W=view.width,H=view.height;
  vctx.setTransform(1,0,0,1,0,0);vctx.clearRect(0,0,W,H);checker(vctx,W,H);
  if(!S.img||!S.loops.length)return;
  const vox=S.viewOffX||0,voy=S.viewOffY||0; // 放大后与草稿视图共用同一套居中偏移
  vctx.setTransform(1,0,0,1,vox,voy);
  const isSt=(S.type==='sticker'||S.type==='sheet');
  const whiteOn=$('whiteLayer').checked;
  const plate=()=>{vctx.beginPath();for(const l of S.loops)loopPath(vctx,l,sc);for(const l of S.baseLoops)loopPath(vctx,l,sc);};
  // 阴影
  vctx.save();vctx.translate(2,5);vctx.fillStyle='rgba(0,0,0,.20)';vctx.filter='blur(6px)';plate();vctx.fill('evenodd');vctx.restore();
  if(isSt){ // 贴纸：整张画板（纸）铺背景，贴纸为半切痕迹，画板外框为全切
    const bw=S.pW*sc,bh=S.pcH*sc;
    vctx.fillStyle='rgba(0,0,0,.10)';vctx.fillRect(3,4,bw,bh);
    if(whiteOn){const wc=whiteLayerCanvas();vctx.drawImage(wc,0,0,wc.width*sc,wc.height*sc);}
    else{vctx.fillStyle='rgba(255,255,255,.18)';vctx.fillRect(0,0,bw,bh);}
    vctx.drawImage(S.img,S.xImg*sc,S.yImg*sc,S.W*sc,S.H*sc);
    vctx.save();plate();vctx.strokeStyle='rgba(0,0,0,.18)';vctx.lineWidth=1;vctx.setLineDash([3,3]);vctx.stroke();vctx.restore();
    vctx.strokeStyle='rgba(0,0,0,.25)';vctx.lineWidth=1;vctx.strokeRect(.5,.5,bw-1,bh-1);
  }else{ // 亚克力：玻璃质感板
    vctx.save();plate();vctx.clip('evenodd');
    vctx.fillStyle='rgba(232,240,248,.82)';vctx.fillRect(0,0,W,H); // 半透明玻璃底（网格微微透出）
    const g=vctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.45,'rgba(200,218,236,.15)');g.addColorStop(1,'rgba(255,255,255,.4)');
    vctx.fillStyle=g;vctx.fillRect(0,0,W,H);
    // 内倒角（厚度感）：板边缘内侧加深色带
    plate();vctx.strokeStyle='rgba(90,120,150,.28)';vctx.lineWidth=8;vctx.stroke();plate();vctx.strokeStyle='rgba(255,255,255,.55)';vctx.lineWidth=3;vctx.stroke();
    if(whiteOn){const wc=whiteLayerCanvas('#ffffff');vctx.globalAlpha=.96;vctx.drawImage(wc,0,0,wc.width*sc,wc.height*sc);vctx.globalAlpha=1;}
    vctx.globalAlpha=whiteOn?1:.62; // 没有白墨时图形会透出来
    vctx.drawImage(S.img,S.xImg*sc,S.yImg*sc,S.W*sc,S.H*sc);vctx.globalAlpha=1;
    if(S.baseUp&&S.baseImg){const b=S.baseUp;vctx.drawImage(S.baseImg,b.x0*sc,b.y0*sc,b.sw*sc,b.sh*sc);}
    vctx.restore();
    // 断面（边缘）+ 高光
    vctx.save();plate();vctx.strokeStyle='rgba(95,125,160,.9)';vctx.lineWidth=2.2;vctx.stroke();vctx.restore();
    // 打孔：透出的孔（能看到网格）+ 挂环
    if(hasHole())for(const h of S.holes){
      const r=holeRPx(h)*sc;
      vctx.save();vctx.beginPath();vctx.arc(h.x*sc,h.y*sc,r,0,7);vctx.clip();checker(vctx,W,H);vctx.restore();
      vctx.beginPath();vctx.arc(h.x*sc,h.y*sc,r,0,7);vctx.strokeStyle='rgba(95,125,160,.9)';vctx.lineWidth=1.8;vctx.stroke();
    }
    // 形状（夹子·磁铁位置）
    const sl=shapeLoop();if(sl){vctx.beginPath();loopPath(vctx,sl,sc);vctx.fillStyle='rgba(120,120,130,.35)';vctx.fill();vctx.strokeStyle='rgba(90,90,100,.7)';vctx.lineWidth=1;vctx.stroke();}
  }
  const info=$('stageInfo');
  if(info)info.innerHTML=`${t('Finished preview')} · ${isSt?(whiteOn?(keepCustomColors()?t('Background file'):t('White backing')):t('Clear sticker')):(whiteOn?t('3T clear acrylic · with white'):t('3T clear acrylic · no white (art shows through)'))}`;
}
function setFinalView(on){
  project.ui.view=on?'final':'draft';
  if(S.img){fitAndRender();if(!on)updateInfo();}
  renderItemBar();
}
