// ===== 产品尺寸标注 =====
// 每个 item 的 sizeTag.on 决定是否在画布上画尺寸线；sizeTag.manual=true 时用人工输入的长宽，
// 否则直接按当前刀线外框实时测量（几何变化后标注自动跟随，不用重新生成）。
function sizeTagOn(){const el=$('sizeTags');return !!(el&&el.checked);}
function sizeBoundsOf(it){ // 成品外框：主体 + 底座刀线的所有点（px 坐标）
  if(!it||!it.img)return null;
  const loops=(it.loops||[]).concat(it.baseLoops||[]);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const l of loops)for(const p of l){
    if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];
    if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1];
  }
  return x1>x0&&y1>y0?{x0,y0,x1,y1}:null;
}
function unionSizeBox(a,b){ // 原地并集，保持传入对象引用不变
  if(!a||!b)return a;
  a.x0=Math.min(a.x0,b.x0);a.y0=Math.min(a.y0,b.y0);
  a.x1=Math.max(a.x1,b.x1);a.y1=Math.max(a.y1,b.y1);return a;
}
// ===== 钥匙扣尺寸：孔 / 挂环向外需要的空间必须计入每个设计 =====
// Keyring·Hole 的孔在图案内部；Keyring·Loop 的挂环会伸出图案顶部。
// 一张图里有多个设计时，必须按「设计」逐个算孔位和外缘，不能只量整张图或只认某一个孔。
function isKeyringItem(it){
  if(!it||(it.type!=='ring_hole'&&it.type!=='ring_tab'))return false;
  return !project.product||project.product==='acrylic';
}
// 钥匙扣的「设计」识别不能直接用 personComps：它会把相对面积 <18% 的独立小设计并进大设计
// （⌀10mm 挂件被并进 ⌀50mm → 漏孔漏标注），也会把只在一点相接的对称设计拆开（蝴蝶结 → 重复加孔）。
// 规则：≥25mm² 的连通块都是候选设计；太小的碎片并入最近候选；
// 外框间距 ≤1.5mm（含点接触）的候选并成同一个设计；剩下每个候选 = 一个设计。
const KR_DESIGN_MIN_MM=5,KR_MERGE_GAP_MM=1.5;
function keyringSubjectPartsOf(it){ // → {comps,labels}；labels 与连通块 id 对齐，供逐像素搬运使用
  if(!it||!it.srcMaskData)return {comps:[],labels:null};
  const key=(it._srcStamp||0)+'|'+(it._maskStamp||0)+'|'+(it.rot||0)+'|'+it.pW+'x'+it.pcH;
  if(it._krSubjects&&it._krSubjects.key===key)return it._krSubjects.parts;
  const parts=withItem(it,()=>{
    const W=S.pW,H=S.pcH;
    let lc=null;
    try{lc=labelComponents(it.srcMaskData,W,H,Math.round(px(1)*px(1)));}catch(e){return {comps:[],labels:null};}
    let comps=(lc.comps||[]).map(c=>Object.assign({},c));
    if(!comps.length){
      const bb=S.rawBbox;
      if(!bb)return {comps:[],labels:null};
      comps=[{id:1,minX:bb.minX,minY:bb.minY,maxX:bb.maxX,maxY:bb.maxY}];
      return {comps:[Object.assign({},comps[0],{__i:0})],labels:new Int32Array(W*H)};
    }
    const area=c=>(c.maxX-c.minX+1)*(c.maxY-c.minY+1);
    const gap=(a,b)=>Math.hypot(Math.max(a.minX-b.maxX,b.minX-a.maxX,0),Math.max(a.minY-b.maxY,b.minY-a.maxY,0));
    const designMin=Math.max(px(KR_DESIGN_MIN_MM)*px(KR_DESIGN_MIN_MM),1); // <25mm² 视为碎片（装饰·高光），不单独算设计
    let groups=comps.filter(c=>area(c)>=designMin).map(c=>Object.assign({},c,{$src:new Set([c.id])}));
    if(!groups.length){ // 整张图都很小 → 全部算一个设计
      const u={minX:1e9,minY:1e9,maxX:-1e9,maxY:-1e9};
      for(const c of comps){u.minX=Math.min(u.minX,c.minX);u.minY=Math.min(u.minY,c.minY);u.maxX=Math.max(u.maxX,c.maxX);u.maxY=Math.max(u.maxY,c.maxY);}
      groups=[Object.assign({},u,{$src:new Set(comps.map(c=>c.id))})];
    }else{
      for(const c of comps){ // 碎片 → 最近的设计（并且设计的外框随之扩大，保证像素不丢）
        if(area(c)>=designMin)continue;
        let best=groups[0],bd=1e18;
        for(const g of groups){const d=gap(c,g);if(d<bd){bd=d;best=g;}}
        best.minX=Math.min(best.minX,c.minX);best.minY=Math.min(best.minY,c.minY);
        best.maxX=Math.max(best.maxX,c.maxX);best.maxY=Math.max(best.maxY,c.maxY);
        best.$src.add(c.id);
      }
    }
    // 合并规则：
    //   · 外框间距 ≤1.5mm（相接/点接触）→ 同一个设计的多块图形；
    //   · 明显更小（<18%）且紧贴大块（≤4mm）→ 装饰件/高光，归给大设计；
    //   · 大小悬殊但相距较远 → 仍是独立设计，不能并掉。
    const mergeGap=px(KR_MERGE_GAP_MM),fragGap=px(4),fragRatio=0.18;
    let merged=true;
    while(merged){
      merged=false;
      outer:
      for(let a=0;a<groups.length;a++)for(let b=a+1;b<groups.length;b++){
        const A=groups[a],B=groups[b];
        const areaA=(A.maxX-A.minX+1)*(A.maxY-A.minY+1),areaB=(B.maxX-B.minX+1)*(B.maxY-B.minY+1);
        const gapAB=gap(A,B);
        const nearSame=gapAB<=mergeGap;
        const asFragment=Math.min(areaA,areaB)<Math.max(areaA,areaB)*fragRatio&&gapAB<=fragGap;
        if(!nearSame&&!asFragment)continue;
        const u={minX:Math.min(A.minX,B.minX),minY:Math.min(A.minY,B.minY),
          maxX:Math.max(A.maxX,B.maxX),maxY:Math.max(A.maxY,B.maxY),
          $src:new Set([...A.$src,...B.$src])};
        groups.splice(b,1);groups[a]=u;merged=true;break outer;
      }
    }
    groups.sort((a,b)=>(a.minX+a.maxX)-(b.minX+b.maxX)); // 从左起编号
    const labelMap=new Map();
    groups.forEach((g,i)=>{for(const l of g.$src)labelMap.set(l,i+1);});
    const labels=new Int32Array(lc.labels.length);
    for(let i=0;i<lc.labels.length;i++)labels[i]=labelMap.get(lc.labels[i])||0;
    return {comps:groups.map((g,i)=>({id:i+1,minX:g.minX,minY:g.minY,maxX:g.maxX,maxY:g.maxY,__i:i})),labels};
  });
  it._krSubjects={key,parts};
  return parts;
}
function keyringSubjectsOf(it){return keyringSubjectPartsOf(it).comps;}
function holePointPx(it,h){ // 孔：图像基准 mm → 画板 px（不依赖当前 S）
  const pm=it.pxmm||S.pxmm||300/25.4;
  return {x:it.xImg+(+h.x||0)*pm,y:it.yImg+(+h.y||0)*pm};
}
function subjectOwnerOf(it,comps,p){ // 孔心归属：先认 x·y 都落在其框内的设计，再退回 x 命中，最后按最近距离
  const inXY=[],inX=[];
  comps.forEach((c,i)=>{
    const hx=p.x>=c.minX&&p.x<=c.maxX,hy=p.y>=c.minY&&p.y<=c.maxY;
    if(hx&&hy)inXY.push(i);else if(hx)inX.push(i);
  });
  const byY=list=>{let best=-1,bd=1e18;
    for(const i of list){const c=comps[i],d=Math.abs(p.y-(c.minY+c.maxY)/2);if(d<bd){bd=d;best=i;}}
    return best;};
  if(inXY.length===1)return inXY[0];
  if(inXY.length>1)return byY(inXY);
  if(inX.length===1)return inX[0];
  if(inX.length>1)return byY(inX);
  let best=-1,bd=1e18;
  comps.forEach((c,i)=>{
    const dx=Math.max(c.minX-p.x,0,p.x-c.maxX),dy=Math.max(c.minY-p.y,0,p.y-c.maxY);
    const d=dx*dx+dy*dy;if(d<bd){bd=d;best=i;}
  });
  return best;
}
function keyringSubjectHoles(it,comps){ // 每个设计各自已有的孔
  const by=Array.from({length:comps.length},()=>[]);
  for(const h of (it.holeList||[])){
    const i=subjectOwnerOf(it,comps,holePointPx(it,h));
    if(i>=0)by[i].push(h);
  }
  return by;
}
// 单个设计所需的孔/挂环外缘（画板 px）：有孔按孔自己的直径·壁厚，没孔按默认五金预估。
// 与 seedHoles / seedLoopHoles 同一口径，新增孔也用这里算出的圆心。
function keyringHoleBounds(it,c,h){
  return withItem(it,()=>{
    const loop=it.type==='ring_tab';
    const d=+((h&&+h.d>0)?h.d:(it.holeDefaultD||(loop?LOOP_DEFAULT_D:HOLE_DEFAULT_D)));
    const w=loop?+((h&&+h.w>0)?h.w:(it.holeDefaultW||LOOP_DEFAULT_W)):0;
    const er=earRadius(d,w),r=loop?er:px(d/2);
    const cx=(c.minX+c.maxX)/2;
    const off=px(+(($('offset')||{}).value)||0);
    const cy=loop?c.minY-off-er*0.55:Math.min(c.minY+r+px(3.5),(c.minY+c.maxY)/2);
    return {x0:cx-r,y0:cy-r,x1:cx+r,y1:cy+r,cx,cy,r};
  });
}
function keyringReserveForSubject(it,c,holes){
  let r=null;
  for(const h of ((holes&&holes.length)?holes:[null])){
    const b=keyringHoleBounds(it,c,h);
    if(!r)r=Object.assign({},b);else unionSizeBox(r,b);
  }
  return r;
}
function measuredSizeExactOf(it){ // 真实刀线尺寸（mm，未取整）—— 比例计算与校正都用它，避免 0.1mm 取整累积误差
  const b=sizeBoundsOf(it);if(!b)return null;
  const pm=it.pxmm||S.pxmm||300/25.4;
  return {w:(b.x1-b.x0)/pm,h:(b.y1-b.y0)/pm};
}
// 一张图里的每个设计单独量尺寸：按原始蒙版的连通分量把刀线环归组，仍是同一个 item / 同一张画布。
// 只对「一个主体 = 一个成品」的类型分组；sheet/stand/korotto 按整件处理。
function sizePartsOf(it){
  const full=sizeBoundsOf(it);if(!full)return null;
  if(!it||!PER_SUBJECT_TYPES[it.type]||!it.srcMaskData)return [Object.assign({},full)];
  const keyring=isKeyringItem(it);
  // 钥匙扣用「设计级」识别（不按相对面积合并小设计、不拆点接触的对称设计）；
  // 其他类型沿用 personComps 的人物归组。
  let comps=keyring?keyringSubjectsOf(it):null;
  if(!keyring){try{comps=personComps(it.srcMaskData).comps;}catch(e){}}
  if(!comps||comps.length<2){
    const box=Object.assign({},full); // 单设计：真实刀线框（挂环已在里面）
    if(keyring){ // 即使刀线还没跟上（孔刚加、尚未重算），也要把孔的向外空间算进去
      const cs=keyringSubjectsOf(it);
      if(cs.length){
        const rb=keyringReserveForSubject(it,cs[0],keyringSubjectHoles(it,cs)[0]);
        unionSizeBox(box,rb);
      }
    }
    return [box];
  }
  // 留白膨胀可能把相邻主体的刀线粘成一条环：此时按「原始轮廓 + 留白」估算各自成品外框。
  const off=px(+$('offset').value||0);
  const groups=comps.map(c=>({
    x0:Math.max(0,c.minX-off),y0:Math.max(0,c.minY-off),
    x1:Math.min(it.pW-1,c.maxX+off),y1:Math.min(it.pcH-1,c.maxY+off),
  }));
  let byHoles=null;
  if(keyring){ // 每个设计先按自己的孔/挂环外缘扩框，挂环伸出图案的部分才不会丢失
    byHoles=keyringSubjectHoles(it,comps);
    comps.forEach((c,i)=>unionSizeBox(groups[i],keyringReserveForSubject(it,c,byHoles[i])));
  }
  for(const l of (it.loops||[])){
    if(!l||!l.length)continue;
    const gi=loopCompIdx(l,comps),g=groups[gi];if(!g)continue;
    let lx0=1e9,ly0=1e9,lx1=-1e9,ly1=-1e9;
    for(const p of l){
      if(p[0]<lx0)lx0=p[0];if(p[0]>lx1)lx1=p[0];
      if(p[1]<ly0)ly0=p[1];if(p[1]>ly1)ly1=p[1];
    }
    // 只有完整落在主体自己的估算框里才采用真实刀线框，避免粘连环把一个主体撑到另一个身上。
    if(lx0>=g.x0-2&&ly0>=g.y0-2&&lx1<=g.x1+2&&ly1<=g.y1+2){
      if(keyring)unionSizeBox(g,{x0:lx0,y0:ly0,x1:lx1,y1:ly1}); // 挂环外缘不能被本体框覆盖
      else Object.assign(g,{x0:lx0,y0:ly0,x1:lx1,y1:ly1});
    }
  }
  const parts=groups.filter(g=>g.x1>g.x0&&g.y1>g.y0).sort((a,b)=>a.x0-b.x0);
  return parts.length?parts:[Object.assign({},full)];
}
function measuredSizeOf(it){ // 显示用：按真实刀线量成品长宽（mm），不用画板/图片尺寸
  const m=measuredSizeExactOf(it);if(!m)return null;
  return {w:Math.round(m.w*10)/10,h:Math.round(m.h*10)/10};
}
function itemSizeOf(it){
  // 面板与标注牌始终显示实时几何测量值；sizeTag.manual/w/h 只记录用户目标，绝不冻结显示，
  // 否则改留白 / DPI / 旋转 / 底座后标注值会与真实刀线脱钩。
  return measuredSizeOf(it);
}
// ===== 等比缩放：图像像素、所有 mm 设定一起乘 k，DPI 不变 ⇒ 整体放大/缩小，比例不变 =====
// 每次都从 _sizeSrc（首次缩放前的图像）重采样，避免多次输入造成累积模糊。
const SIZE_MM_IDS=['offset','offNum','cutw','cornerRound','gapClose','hd','hdNum','wall','tabW','tabH',
  'slotOff','baseW','baseH','baseRad','acr','baseUpW','shapeW','shapeH','shapeR',
  'korottoFlat','korottoRad','rolyR','whiteOff','boardGap'];
function scaleSourceCanvas(it,k){
  if(!it||!it.imgOrig)return;
  if(!it._sizeSrc||it._sizeRot!==it.rot){
    it._sizeSrc=document.createElement('canvas');it._sizeSrc.width=it.imgOrig.width;it._sizeSrc.height=it.imgOrig.height;
    it._sizeSrc.getContext('2d').drawImage(it.imgOrig,0,0);it._sizeRot=it.rot;
  }
  const src=it._sizeSrc,nw=Math.max(1,Math.round(src.width*k)),nh=Math.max(1,Math.round(src.height*k));
  const c=document.createElement('canvas');c.width=nw;c.height=nh;
  const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(src,0,0,nw,nh);
  it.imgOrig=c;it.oW=nw;it.oH=nh;applyRotation(); // applyRotation 用全局 S —— 调用前必须 withItem / S 已指向 it
  it._srcStamp=(it._srcStamp||0)+1;it._maskCache=null;it._whitePrevC=null;
}
function applyPhysicalScale(k){ // S 必须是被缩放的 item；k>0
  if(!S||!S.img||!(k>0))return;
  for(const id of SIZE_MM_IDS){
    const el=$(id);if(!el)continue;
    const v=+el.value;if(!isFinite(v)||v===0)continue;
    const nv=Math.round(v*k*1000)/1000; // area 类单独处理，其余保留三位小数
    el.value=nv;S.settings[id]=el.value;
  }
  const fh=$('fillHolesMax'); // mm² → 面积按 k²
  if(fh&&+fh.value>0){fh.value=Math.round(+fh.value*k*k*10)/10;S.settings.fillHolesMax=fh.value;}
  for(const h of S.holeList||[]){
    h.x*=k;h.y*=k;
    if(+h.d>0)h.d=Math.round(h.d*k*1000)/1000;
    if(+h.w>0)h.w=Math.round(h.w*k*1000)/1000;
  }
  S.holeDefaultD=(S.holeDefaultD||HOLE_DEFAULT_D)*k;
  S.holeDefaultW=(S.holeDefaultW||LOOP_DEFAULT_W)*k;
  for(const bag of ['tabOffs','holeOffs','earOffs','slotOffs']){
    const o=S[bag]||{};for(const key in o){if(o[key]&&typeof o[key]==='object'){if(+o[key].x)o[key].x*=k;if(+o[key].y)o[key].y*=k;}}
  }
  S.imgOffX=(S.imgOffX||0)*k;S.imgOffY=(S.imgOffY||0)*k;
  S.shapeX=(S.shapeX||0)*k;S.shapeY=(S.shapeY||0)*k; // 形状中心是 px
  if(S.customWhite){ // 上传的白墨随源图一起缩放，保持逐像素对齐
    const w=S.customWhite;
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w.width*k));c.height=Math.max(1,Math.round(w.height*k));
    const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(w,0,0,c.width,c.height);
    S.customWhite=c;S._cwCache=null;
  }
  const next=(S.sizeScale||1)*k;
  scaleSourceCanvas(S,next); // _sizeSrc 是原始图，这里必须传累计倍率而不是本次增量
  S.sizeScale=next;
}
function refreshScaledItem(){computeCore(true);fitAndRender();updateInfo();}
function sizeTagLabel(ctx,text,cx,cy,vertical){ // 白底数值牌（画布是棋盘格/白底，深色字都可读）
  ctx.save();ctx.font='600 11px system-ui, -apple-system, sans-serif';
  const tw=ctx.measureText(text).width+10,th=17;
  if(vertical)cy=Math.max(tw/2+3,Math.min(view.height-tw/2-3,cy));
  else cx=Math.max(tw/2+3,Math.min(view.width-tw/2-3,cx));
  ctx.translate(cx,cy);if(vertical)ctx.rotate(-Math.PI/2);
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(-tw/2,-th/2,tw,th,4);else ctx.rect(-tw/2,-th/2,tw,th);
  ctx.fillStyle='rgba(255,255,255,.95)';ctx.fill();
  ctx.strokeStyle='rgba(40,50,60,.35)';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#1f2933';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,.5);
  ctx.restore();
}
// ===== 尺寸标注排版（先算位置，再统一绘制）=====
// 约束：不移动主体、不改尺寸数值、不改画布范围，只调整尺寸线 / 数值牌的位置。
// 规则：
//   · 同类标注共用一套样式（字体、牌厚、端点长度、相对主体的偏移）—— 方向、粗细、间距一致；
//   · 宽度线优先在主体下方、高度线优先在主体右侧，偏移统一为 TAG_GAP；
//   · 位置用「真实刀线轮廓」判定：标注可以进两个主体之间的凹口，但绝不压到产品本体；
//   · 宽度线永远先找到一条不穿产品的水平空档，再在这条线上摆数值牌；
//   · 数值牌最后统一绘制，沿线平移避让，牌与牌、牌与主体、牌与线都不重叠。
const TAG_GAP=14;    // 尺寸线到主体外框的统一偏移（屏幕 px）
const TAG_MIN=13;    // 空间紧时允许收紧到的最小偏移（牌厚一半 + 刀线描边 + 间隙）
const TAG_TICK=4;    // 尺寸线两端刻度短线（半长）
const TAG_LPAD=6;    // 数值牌之间的最小留白（防止看起来挤在一起）
const TAG_CLEAR=3;   // 数值牌距刀线的最小视觉间隙（采样时给牌四周加的保护带）
const TAG_EDGE=8;    // 距画布边缘的安全距离
const TAG_TH=17;     // 数值牌厚度
const TAG_FONT='600 11px system-ui, -apple-system, sans-serif';
function tagLabelWidth(ctx,text){
  ctx.save();ctx.font=TAG_FONT;const w=ctx.measureText(text).width+10;ctx.restore();
  return w;
}
// 由近及远排好的偏移候选：优先正好 TAG_GAP；贴不进去时先「略微收紧」，再「逐步放宽」，
// 保证同一张图上绝大多数标注落在同一个偏移上，间距看起来是均匀的。
const TAG_OFFSETS=(()=>{
  const a=[TAG_GAP];
  for(let d=TAG_GAP-1.5;d>=TAG_MIN;d-=1.5)a.push(d);
  for(let d=TAG_GAP+1.5;d<=64;d+=1.5)a.push(d);
  return a;
})();
// 刀线蒙版：mainMaskData 是图形本体，刀线在它外面再胀出一圈留白（offset）。
// 标注必须躲开的是「刀线以内的整块板」，所以这里按留白把本体膨胀一圈，结果按几何版本缓存。
function boxDilate(m,W,H,r){
  if(!(r>0))return m;
  const a=new Uint8Array(W*H),b=new Uint8Array(W*H);
  for(let y=0;y<H;y++){ // 横向
    const row=y*W;let sum=0;
    for(let x=0;x<=Math.min(W-1,r);x++)sum+=m[row+x];
    for(let x=0;x<W;x++){
      a[row+x]=sum>0?1:0;
      if(x+r+1<W)sum+=m[row+x+r+1];
      if(x-r>=0)sum-=m[row+x-r];
    }
  }
  for(let x=0;x<W;x++){ // 纵向
    let sum=0;
    for(let y=0;y<=Math.min(H-1,r);y++)sum+=a[y*W+x];
    for(let y=0;y<H;y++){
      b[y*W+x]=sum>0?1:0;
      if(y+r+1<H)sum+=a[(y+r+1)*W+x];
      if(y-r>=0)sum-=a[(y-r)*W+x];
    }
  }
  return b;
}
function tagPlateMask(){
  const m=S&&S.mainMaskData,W=S&&S.pW,H=S&&S.pcH;
  if(!m||!W||!H||m.length!==W*H)return null;
  const r=Math.max(0,Math.round(px(+(($('offset')||{}).value)||0)))+2; // +2px 容差，避开刀线描边
  const key=(S._srcStamp||0)+'|'+(S._maskStamp||0)+'|'+W+'x'+H+'|'+r;
  if(S._tagPlate&&S._tagPlate.key===key)return S._tagPlate.mask;
  const mask=boxDilate(m,W,H,r);
  S._tagPlate={key,mask};
  return mask;
}
// 刀线探测：把屏幕矩形 / 线段换算回画板坐标，逐点采样刀线蒙版（比外接框精确，能利用凹口空隙）。
function tagProbe(sc,ox,oy){
  const m=tagPlateMask(),W=S&&S.pW,H=S&&S.pcH;
  if(!m||!W||!H||m.length!==W*H||!(sc>0))return null;
  const at=(x,y)=>{
    const mx=Math.floor((x-ox)/sc),my=Math.floor((y-oy)/sc);
    if(mx<0||my<0||mx>=W||my>=H)return 0;
    return m[my*W+mx];
  };
  return {
    rectScore(r){
      let n=0;
      for(let y=r.y0;y<=r.y1;y+=3)for(let x=r.x0;x<=r.x1;x+=3)if(at(x,y))n++;
      for(let x=r.x0;x<=r.x1;x+=3)if(at(x,r.y1))n++; // 补采下边界，避免细缝漏判
      return n;
    },
    seg(x0,y0,x1,y1,skip){
      const L=Math.hypot(x1-x0,y1-y0),n=Math.max(2,Math.ceil(L/4));
      for(let i=0;i<=n;i++){
        const t=i/n;if(skip&&(t*L<skip||t*L>L-skip))continue;
        if(at(x0+(x1-x0)*t,y0+(y1-y0)*t))return true;
      }
      return false;
    },
  };
}
// 纯排版：输入屏幕坐标的主体外框 + 刀线探测，输出标注线（绝对坐标线段）与数值牌位置，便于测试与复用。
function layoutSizeTags(ctx,boxes,probe){
  const labels=[],lines=[],occupied=[];
  const ovl=(a,b)=>Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0));
  // 没有刀线蒙版（单测 / 早期状态）时退回外接框判定：更保守，但同样不会压到产品。
  const boxHit=r=>boxes.some(q=>r.x0<q.x1-1&&r.x1>q.x0+1&&r.y0<q.y1-1&&r.y1>q.y0+1);
  const boxSeg=(x0,y0,x1,y1)=>boxes.some(q=>{
    const n=Math.max(2,Math.ceil(Math.hypot(x1-x0,y1-y0)/4));
    for(let i=0;i<=n;i++){const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t;
      if(x>q.x0+1&&x<q.x1-1&&y>q.y0+1&&y<q.y1-1)return true;}
    return false;
  });
  const rectScore=r=>{
    const e={x0:r.x0-TAG_CLEAR,y0:r.y0-TAG_CLEAR,x1:r.x1+TAG_CLEAR,y1:r.y1+TAG_CLEAR};
    return probe?probe.rectScore(e):(boxHit(e)?1:0);
  };
  const segHit=(x0,y0,x1,y1,skip)=>probe?probe.seg(x0,y0,x1,y1,skip):boxSeg(x0,y0,x1,y1);
  // 候选打分：压到刀线最不可接受，其次是压到 / 贴住别的数值牌。0 = 完全干净，直接采用。
  const scoreOf=r=>rectScore(r)*40+
    occupied.reduce((s,q)=>s+ovl({x0:r.x0-TAG_LPAD,y0:r.y0-TAG_LPAD,x1:r.x1+TAG_LPAD,y1:r.y1+TAG_LPAD},q),0);
  const cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const order=boxes.slice().sort((a,b)=>(a.y0-b.y0)||(a.x0-b.x0)); // 上→下、左→右：排版结果稳定可预测
  // ---- 宽度：水平尺寸线，优先主体下方 ----
  for(const b of order){
    const text=b.w.toFixed(1)+' mm',half=tagLabelWidth(ctx,text)/2;
    // 数值牌沿线平移范围：保持在尺寸线跨度内，牌不会飘到别的主体下面
    const maxShift=Math.max(0,Math.min(26,(b.x1-b.x0-half*2)/2+6));
    const shifts=[0];for(let s=5;s<=maxShift;s+=5)shifts.push(s,-s);
    let spot=null,best=Infinity;
    search:
    for(const pass of [1,-1]){
      for(const d of TAG_OFFSETS){
        const y=pass>0?b.y1+d:b.y0-d;
        if(y-TAG_TH/2<TAG_EDGE||y+TAG_TH/2>view.height-TAG_EDGE)continue;
        if(segHit(b.x0,y,b.x1,y))continue;                        // 尺寸线不穿过任何产品
        if(d>TAG_GAP){                                            // 偏移拉远时才需要长引出线，也要避开产品
          const e=pass>0?b.y1:b.y0,s=pass>0?3:-3;
          if(segHit(b.x0,e+s,b.x0,y,2)||segHit(b.x1,e+s,b.x1,y,2))continue;
        }
        for(const s of shifts){
          const cx=cl((b.x0+b.x1)/2+s,half+TAG_EDGE,view.width-half-TAG_EDGE);
          const r={x0:cx-half,y0:y-TAG_TH/2,x1:cx+half,y1:y+TAG_TH/2};
          const sc2=scoreOf(r);
          if(sc2<best){best=sc2;spot={y,cx,r};}
          if(best===0)break search;
        }
      }
    }
    if(!spot){ // 极端拥挤：退回统一偏移并居中，保证每个主体都有标注
      const y=cl(b.y1+TAG_GAP,TAG_EDGE+TAG_TH/2,view.height-TAG_EDGE-TAG_TH/2);
      const cx=cl((b.x0+b.x1)/2,half+TAG_EDGE,view.width-half-TAG_EDGE);
      spot={y,cx,r:{x0:cx-half,y0:y-TAG_TH/2,x1:cx+half,y1:y+TAG_TH/2}};
    }
    occupied.push(spot.r);labels.push({text,cx:spot.cx,cy:spot.y,vertical:false});
    const above=spot.y<b.y1,edge=above?b.y0:b.y1,dirY=above?-1:1;
    lines.push({x0:b.x0,y0:edge,x1:b.x0,y1:spot.y+2*dirY});
    lines.push({x0:b.x1,y0:edge,x1:b.x1,y1:spot.y+2*dirY});
    lines.push({x0:b.x0,y0:spot.y,x1:b.x1,y1:spot.y});
    lines.push({x0:b.x0,y0:spot.y-TAG_TICK,x1:b.x0,y1:spot.y+TAG_TICK});
    lines.push({x0:b.x1,y0:spot.y-TAG_TICK,x1:b.x1,y1:spot.y+TAG_TICK});
  }
  // ---- 高度：竖直尺寸线，优先主体右侧 ----
  for(const b of order){
    const text=b.h.toFixed(1)+' mm',half=tagLabelWidth(ctx,text)/2; // 旋转后沿 y 的长度
    // 牌在竖线上的落点：先居中（标准画法），再靠上端、靠下端，最后才小步游走 —— 同一列的高标因此会自然对齐。
    const mid=(b.y0+b.y1)/2;
    const topY=b.y0+half+2,botY=b.y1-half-2;
    const shifts=[0];
    if(Math.abs(topY-mid)>2)shifts.push(topY-mid);
    if(Math.abs(botY-mid)>2)shifts.push(botY-mid);
    const maxShift=Math.max(0,Math.min(26,(b.y1-b.y0-half*2)/2+6));
    for(let s=5;s<=maxShift;s+=5)shifts.push(s,-s);
    let spot=null,best=Infinity;
    search2:
    for(const pass of [1,-1]){
      for(const d of TAG_OFFSETS){
        const x=pass>0?b.x1+d:b.x0-d;
        if(x-TAG_TH/2<TAG_EDGE||x+TAG_TH/2>view.width-TAG_EDGE)continue;
        if(segHit(x,b.y0,x,b.y1))continue;
        if(d>TAG_GAP){
          const e=pass>0?b.x1:b.x0,s=pass>0?3:-3;
          if(segHit(e+s,b.y0,x,b.y0,2)||segHit(e+s,b.y1,x,b.y1,2))continue;
        }
        for(const s of shifts){
          const cy=cl((b.y0+b.y1)/2+s,half+TAG_EDGE,view.height-half-TAG_EDGE);
          const r={x0:x-TAG_TH/2,y0:cy-half,x1:x+TAG_TH/2,y1:cy+half};
          const sc2=scoreOf(r);
          if(sc2<best){best=sc2;spot={x,cy,r};}
          if(best===0)break search2;
        }
      }
    }
    if(!spot){
      const x=cl(b.x1+TAG_GAP,TAG_EDGE+TAG_TH/2,view.width-TAG_EDGE-TAG_TH/2);
      const cy=cl((b.y0+b.y1)/2,half+TAG_EDGE,view.height-half-TAG_EDGE);
      spot={x,cy,r:{x0:x-TAG_TH/2,y0:cy-half,x1:x+TAG_TH/2,y1:cy+half}};
    }
    occupied.push(spot.r);labels.push({text,cx:spot.x,cy:spot.cy,vertical:true});
    const leftSide=spot.x<b.x0,edge=leftSide?b.x0:b.x1,dirX=leftSide?-1:1;
    lines.push({x0:edge,y0:b.y0,x1:spot.x+2*dirX,y1:b.y0});
    lines.push({x0:edge,y0:b.y1,x1:spot.x+2*dirX,y1:b.y1});
    lines.push({x0:spot.x,y0:b.y0,x1:spot.x,y1:b.y1});
    lines.push({x0:spot.x-TAG_TICK,y0:b.y0,x1:spot.x+TAG_TICK,y1:b.y0});
    lines.push({x0:spot.x-TAG_TICK,y0:b.y1,x1:spot.x+TAG_TICK,y1:b.y1});
  }
  return {labels,lines};
}
function drawSizeTag(ctx,sc,ox,oy){ // ox/oy：总览视图中该 item 画板的偏移（草稿视图为 0）
  if(!S||!S.sizeTag||!S.sizeTag.on)return;
  // 一个 item 可能包含多个设计：每个设计各画一组宽/高标注，绝不画进别的主体里。
  const full=sizeBoundsOf(S),cached=S.sizeTag.parts;
  let parts=cached&&cached.length?cached:null;
  if(parts&&full){
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const p of parts){x0=Math.min(x0,p.x0);y0=Math.min(y0,p.y0);x1=Math.max(x1,p.x1);y1=Math.max(y1,p.y1);}
    if(Math.abs(x0-full.x0)>1||Math.abs(y0-full.y0)>1||Math.abs(x1-full.x1)>1||Math.abs(y1-full.y1)>1)parts=null;
  }
  if(!parts){parts=sizePartsOf(S)||[];S.sizeTag.parts=parts;}
  if(!parts||!parts.length)return;
  const pm=S.pxmm||300/25.4;
  const boxes=parts.map(b=>({
    x0:ox+b.x0*sc,y0:oy+b.y0*sc,x1:ox+b.x1*sc,y1:oy+b.y1*sc,
    w:(b.x1-b.x0)/pm,h:(b.y1-b.y0)/pm,
  })).filter(b=>b.x1-b.x0>=8&&b.y1-b.y0>=8);
  if(!boxes.length)return;
  // 排版结果缓存：拖拽 / 悬停会反复 render，几何没变时直接复用，避免每次重新搜索空位。
  const key=boxes.map(b=>[b.x0|0,b.y0|0,b.x1|0,b.y1|0].join(':')).join(',')+'|'+sc.toFixed(4)+'|'+ox+'|'+oy+'|'
    +view.width+'x'+view.height+'|'+(S._maskStamp||0)+'|'+(S._srcStamp||0);
  let lay=S._tagLay&&S._tagLay.key===key?S._tagLay.lay:null;
  if(!lay){lay=layoutSizeTags(ctx,boxes,tagProbe(sc,ox,oy));S._tagLay={key,lay};}
  ctx.save();ctx.strokeStyle='#374151';ctx.fillStyle='#374151';ctx.lineWidth=1;ctx.setLineDash([]);
  ctx.beginPath();
  for(const l of lay.lines){ // 线统一先画，数值牌统一后画 —— 牌不会被任何线穿过
    const dx=(l.x0===l.x1)?0.5:0,dy=(l.y0===l.y1)?0.5:0;
    ctx.moveTo(l.x0+dx,l.y0+dy);ctx.lineTo(l.x1+dx,l.y1+dy);
  }
  ctx.stroke();ctx.restore();
  for(const lb of lay.labels)sizeTagLabel(ctx,lb.text,lb.cx,lb.cy,lb.vertical);
}
// ===== 导出用尺寸标注图层（PSD） =====
// 复用预览排版：传入与预览完全相同的 sc·偏移 → 命中排版缓存，标注的相对位置、
// 大小与避让结果和预览一致；再经坐标变换映射回画板 1:1 像素，以矢量方式重绘（不是放大位图，文字清晰）。
// 画布在画板四周外扩 E（画板 px）——标注画在画板边缘外也不会被裁掉（PSD 图层允许越界）。
// 返回 {canvas,dx,dy}：canvas 像素 0 对应画板坐标 (dx,dy)。
function tagCanvasMargin(){ // 标注可能伸出画板的空间（画板 px）——导出画布外扩与合版排板共用
  if(!(S&&S.sizeTag&&S.sizeTag.on&&S.img))return 0;
  const sc=S.scale||1;
  return sc>0?Math.ceil((TAG_GAP+84)/sc):0; // 覆盖标注可能外伸的全部空间（偏移上限 64 + 牌厚余量）
}
function sizeTagExportCanvas(){
  if(!(S&&S.sizeTag&&S.sizeTag.on&&S.img))return null;
  // docRect() 在标注开启时已经外扩过一圈；这里要用未外扩的画板矩形作基准，避免双重外扩
  const R=DOC?docRect():{x:0,y:0,w:S.pW,h:S.pH,part:'all',name:''};
  if(R.part==='base')return null; // 底座单独画板不标尺寸
  const sc=S.scale||1,vox=S.viewOffX||0,voy=S.viewOffY||0;
  if(!(sc>0))return null;
  const E=tagCanvasMargin();
  const c=document.createElement('canvas');
  c.width=Math.max(1,R.w+2*E);c.height=Math.max(1,R.h+2*E);
  const ctx=c.getContext('2d');
  // 画板坐标 = 预览屏幕坐标逆变换：x_board = (x_screen − vox)/sc；再平移到外扩后的画布原点
  ctx.setTransform(1/sc,0,0,1/sc,-vox/sc-(R.x-E),-voy/sc-(R.y-E));
  drawSizeTag(ctx,sc,vox,voy);
  ctx.setTransform(1,0,0,1,0,0);
  return {canvas:c,dx:R.x-E,dy:R.y-E};
}
function sizeTagPsdLayer(){ // PSD 图层对象（画布相对坐标）；画板为空时返回 null
  const L=sizeTagExportCanvas();
  if(!L)return null;
  const R=docRect(); // 导出画布原点（标注开启时已外扩）
  return {name:'Size labels',left:L.dx-R.x,top:L.dy-R.y,
    imageData:L.canvas.getContext('2d').getImageData(0,0,L.canvas.width,L.canvas.height)};
}
// 一键生成尺寸前：把「一张图含多个独立主体」的本体型产品拆成多个 item，
// 这样每个主体各自量各自的长宽，而不是整张图算一个外接框。
// 只对「一个主体 = 一个成品」的类型拆分；sheet 是整版贴纸、stand/korotto 有底座依赖，保持原样。
const PER_SUBJECT_TYPES={sticker:1,acrylic:1,ring_hole:1,ring_tab:1};
function splitMultiSubjectItems(){
  if(typeof splitCurrentItem!=='function'||typeof personComps!=='function')return 0;
  const snapshot=itemsWithImg().slice(); // 拆分会改动 items 数组，先快照
  let split=0;
  for(const it of snapshot){
    if(!PER_SUBJECT_TYPES[it.type])continue;
    if(project.items.indexOf(it)<0)continue;
    if(it!==S)setActiveItem(project.items.indexOf(it)); // 切过去，splitCurrentItem 操作的是当前 S
    if(!S||!S.img||!S.srcMaskData)continue;
    try{
      const comps=personComps(S.srcMaskData).comps; // 碎片已并入大块 = 人眼所见的主体数
      if(comps.length>1&&splitCurrentItem())split++;
    }catch(e){}
  }
  return split;
}
// 一键生成前给钥匙扣的每个设计补齐自己的孔/挂环：已有孔不重复加，
// 缺失的按该设计自己的边界与五金外径种下，并同步重算刀线，保证标注=真实刀线=导出。
function generateAllSizes(){
  // 一张图里的多个设计不拆成多个 item / 画布：先按行列槽位拉开主体间距，
  // 再在同一个画布内给每个主体各画一组尺寸标注。平移不改变任何主体的真实尺寸。
  const its=itemsWithImg();
  if(!its.length){toast('🍓 '+t('Upload an image first'));return 0;}
  let n=0;
  for(const it of its){
    withItem(it,()=>{if(typeof spreadSubjectsWithGaps==='function')spreadSubjectsWithGaps(it);});
    // 钥匙扣不再自动补孔：只有第一个设计默认带孔/挂环，其余设计由手工添加。
    // 没孔的设计按默认五金预留外缘空间，尺寸仍然准确。
    it.sizeTag=it.sizeTag||{on:false,manual:false,w:0,h:0};
    const parts=withItem(it,()=>sizePartsOf(it))||[];
    it.sizeTag.parts=parts;
    const m=withItem(it,()=>measuredSizeOf(it));
    if(!m)continue;
    it.sizeTag.w=m.w;it.sizeTag.h=m.h; // 显示值始终等于当前真实尺寸（手改状态保留）
    if(!it.sizeTag.originalScale)it.sizeTag.originalScale=it.sizeScale||1; // 只记录首次生成时的比例
    it.sizeTag.on=true;n++;
  }
  if($('sizeTags'))$('sizeTags').checked=true;
  updateSizePanel();
  ensureViewFixed(); // 开启标注即锁定画布，fitAndRender 会为标牌预留外侧空间
  if(project.ui.view==='board')renderBoard();else fitAndRender();
  toast('📐 '+t('Size labels generated')+' · '+pcs(n));
  return n;
}
function updateSizePanel(){
  const box=$('sizeTagPanel');if(!box)return;
  const on=!!(S&&S.img&&S.sizeTag&&S.sizeTag.on);
  box.style.display=on?'block':'none';
  if(!on)return;
  const m=itemSizeOf(S);if(!m)return;
  if(document.activeElement!==$('sizeW'))$('sizeW').value=m.w.toFixed(1);
  if(document.activeElement!==$('sizeH'))$('sizeH').value=m.h.toFixed(1);
  $('sizeTagSrc').textContent=S.sizeTag.manual?t('Manual'):t('Measured');
}
function ensureViewFixed(){ // 首次调尺寸时锁住棋盘格底图 —— 后续产品变大/变小都不动底图
  if(S&&S.img&&!(S.viewFixed&&+S.viewFixed.w>0)){
    // 底图给到足够大的工作区：产品缩小时有空间放大填满，放大时也有空间完整塞进去。
    // 旧逻辑直接锁当时的产品画布，产品一缩小底图也跟着小，再也放不大。
    const n=(S.sizeTag&&S.sizeTag.parts&&S.sizeTag.parts.length)||1;
    S.viewFixed={w:Math.max(600+150*(n-1),view.width||0),h:Math.max(400+90*(n-1),view.height||0)};
  }
}
function applyManualSize(which,raw){ // 立即执行等比缩放（输入防抖后调用）
  if(!S||!S.img||!S.sizeTag||!S.sizeTag.on)return null;
  ensureViewFixed();
  const v=Math.round(Math.max(1,Math.min(1000,+raw||0))*10)/10;
  if(!v)return null;
  const cur=measuredSizeExactOf(S);if(!cur)return null;
  const ratio=v/(which==='w'?cur.w:cur.h);
  if(!isFinite(ratio)||ratio<=0)return measuredSizeOf(S);
  if(Math.abs(ratio-1)>0.0005){
    applyPhysicalScale(ratio);
    refreshScaledItem();
    // 像素取整会带来小误差：按用户正在编辑的那条边再校正一次（改宽用宽、改高用高）。
    // 旧逻辑始终拿宽度当参考，导致「改高度」时留下肉眼可见的偏差。
    const after=measuredSizeExactOf(S);
    if(after){
      const corr=v/(which==='w'?after.w:after.h);
      if(isFinite(corr)&&Math.abs(corr-1)>0.0005){applyPhysicalScale(corr);refreshScaledItem();}
    }
  }
  const final=measuredSizeOf(S)||{w:v,h:v};
  S.sizeTag.manual=true;S.sizeTag.w=final.w;S.sizeTag.h=final.h; // 记录用户目标对应的实测值
  S.sizeTag.target=Object.assign({},S.sizeTag.target||{},{[which]:v});
  updateSizePanel();
  if(project.ui.view==='board')renderBoard();else fitAndRender(); // 数值牌要用缩放后的新尺寸重画
  return final;
}
let sizeTimer=null;
function setManualSize(which,raw){ // 输入时先联动另一边数值，重计算稍作防抖
  if(!S||!S.sizeTag||!S.sizeTag.on)return;
  ensureViewFixed();
  const v=Math.round(Math.max(1,Math.min(1000,+raw||0))*10)/10;
  if(!v)return;
  const cur=measuredSizeExactOf(S);if(!cur)return; // 联动与实际缩放同源，不读可能已漂移的旧值
  const ratio=v/(which==='w'?cur.w:cur.h);
  $(which==='w'?'sizeH':'sizeW').value=((which==='w'?cur.h:cur.w)*ratio).toFixed(1);
  clearTimeout(sizeTimer);sizeTimer=setTimeout(()=>applyManualSize(which,v),120);
}
$('sizeGenAll').onclick=generateAllSizes;
$('sizeTags').onchange=()=>{
  if($('sizeTags').checked&&!itemsWithImg().some(it=>it.sizeTag&&it.sizeTag.on))generateAllSizes();
  else{
    if($('sizeTags').checked&&S&&S.img)ensureViewFixed(); // 重新打开也要重新预留标线空间
    if(project.ui.view==='board')renderBoard();else fitAndRender();
  }
};
$('sizeW').oninput=e=>setManualSize('w',e.target.value);
$('sizeH').oninput=e=>setManualSize('h',e.target.value);
for(const id of ['sizeW','sizeH'])$(id).onblur=e=>{
  clearTimeout(sizeTimer);applyManualSize(id==='sizeW'?'w':'h',e.target.value);
  if(+e.target.value>0)e.target.value=(+e.target.value).toFixed(1);
};
$('sizeTagReset').onclick=()=>{
  if(!S||!S.sizeTag)return;
  clearTimeout(sizeTimer);
  const orig=S.sizeTag.originalScale||1,cur=S.sizeScale||1;
  S.viewFixed=null; // 恢复原始比例时画布也回到自然大小
  if(Math.abs(orig-cur)>0.001){applyPhysicalScale(orig/cur);refreshScaledItem();} // 回到生成时的原始比例
  S.sizeTag.manual=false;
  const m=measuredSizeOf(S);
  if(m){S.sizeTag.w=m.w;S.sizeTag.h=m.h;}
  updateSizePanel();
  if(project.ui.view==='board')renderBoard();else fitAndRender();
};
