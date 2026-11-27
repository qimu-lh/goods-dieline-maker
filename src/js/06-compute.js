// ===== 计算 =====
function standHasBase(){return S.type==='stand'&&!S.noBase;}
function baseSrcMode(){ // 'shape' | 'upload' | 'art'
  if(!standHasBase())return 'shape';
  const v=$('baseSrc').value;
  if(v==='upload'&&!S.baseImg)return 'shape'; // 尚未上传则用形状占位
  return v;
}
function baseStripW(){ // 底座画板的横向尺寸
  if(baseSrcMode()==='upload')return px(+$('baseUpW').value||55);
  return px(+$('baseW').value);
}
function baseStripH(){ // 底座画板的纵向尺寸
  const m=baseSrcMode();
  if(m==='upload')return Math.max(px(3),baseStripW()*(S.baseImg.height/Math.max(1,S.baseImg.width)));
  if(m==='art'&&S.baseArt)return Math.max(px(3),S.baseArt.comp.maxY-S.baseArt.comp.minY+1);
  return px(+$('baseH').value);
}
const BASE_WALL_MM=1.5; // 插槽前后壁最小厚度 — 比这更薄就会折断，无法使用
function pickBaseComp(comps,labels){ // 挑选像底座的碎片 — 扁平且位于下方
  if(comps.length<2)return -1;
  let best=-1,bs=-1e9;
  comps.forEach((c,i)=>{
    const w=c.maxX-c.minX+1,h=c.maxY-c.minY+1;
    const ar=w/Math.max(1,h);              // 越扁平越像底座
    const low=(c.maxY)/Math.max(1,S.pcH);  // 越靠下越像底座
    const s=ar*1.6+low*2.2-(h/Math.max(1,S.pcH))*1.2;
    if(s>bs){bs=s;best=i;}
  });
  return best;
}
function compMask(labels,id){ // 只保留指定碎片的蒙版
  const m=new Uint8Array(S.pW*S.pcH);
  for(let i=0;i<m.length;i++)if(labels[i]===id)m[i]=1;
  return m;
}
function planBaseArt(comp,labels,charComps,tW,acr){
  // 在底座碎片内放置插槽；若前后壁过薄，则计划只在插槽周围加肉。
  const bm=compMask(labels,comp.id);
  const inv=new Uint8Array(S.pW*S.pcH);
  for(let i=0;i<inv.length;i++)inv[i]=bm[i]?0:1;
  const depth=edt2d(inv,S.pW,S.pcH); // 碎片内部到外部的距离 = 该处的肉厚
  const wall=px(BASE_WALL_MM);
  const slotW=tW+px(0.4),slotH=acr;
  const bcx=(comp.minX+comp.maxX)/2;
  // 保持各角色的插舌间距不变，整体居中放到底座上（按画好的间距立起来）
  const cxs=charComps.map(c=>c.tabCx);
  const mid=cxs.length?(Math.min.apply(null,cxs)+Math.max.apply(null,cxs))/2:bcx;
  const rel=cxs.map(x=>x-mid);
  // 插槽 y：在碎片内找到肉最厚的那一行（全局滑块偏移在此之后再叠加）
  // 在足够厚的行中取靠近中间的一行（优先保证壁厚）
  const midY=(comp.minY+comp.maxY)/2;
  const rows=[];
  for(let y=comp.minY;y<=comp.maxY;y++){
    let sc=1e9;
    for(let k=0;k<Math.max(1,rel.length);k++){
      const cx=bcx+(rel[k]||0);
      sc=Math.min(sc,slotWallAt(depth,bm,cx,y,slotW,slotH));
    }
    rows.push({y,sc});
  }
  const maxW=rows.reduce((a,r)=>Math.max(a,r.sc),0);
  const good=rows.filter(r=>r.sc>=Math.max(wall,maxW*0.8));
  const pickFrom=good.length?good:rows;
  let bestRow=pickFrom[0];
  for(const r of pickFrom){
    if(!good.length){if(r.sc>bestRow.sc)bestRow=r;}
    else if(Math.abs(r.y-midY)<Math.abs(bestRow.y-midY))bestRow=r;
  }
  const bestY=bestRow.y;
  const yOffG=px(+$('slotOff').value||0);
  const slots=[],boss=[];
  let minWall=1e9,fixed=0;
  (rel.length?rel:[0]).forEach((r,k)=>{
    const ci=charComps.length?charComps[k].__i:0;
    const per=px(((S.slotOffs[ci]||{}).y)||0);
    const cy=bestY+yOffG+per;
    const cx=bcx+r;
    const wv=slotWallAt(depth,bm,cx,cy,slotW,slotH);
    minWall=Math.min(minWall,wv);
    slots.push({i:ci,cx,cy,w:slotW,h:slotH,wall:wv});
    if(wv<wall-0.51){ // 壁太薄 → 只在插槽周围用胶囊加肉
      const need=wall-wv;
      boss.push({cx,cy,w:slotW+wall*2,h:slotH+wall*2,grow:need});
      fixed++;
    }
  });
  return {comp,slots,boss,minWall,fixed,bm,
    wMm:tomm(comp.maxX-comp.minX+1),hMm:tomm(comp.maxY-comp.minY+1)};
}
function planBaseUpload(charComps,tW,acr,off,sm){
  // 单独上传的底座图 → 放到画板上，并生成轮廓刀线与插槽。
  if(!S.baseImg)return null;
  const sw=Math.round(baseStripW()),sh=Math.round(baseStripH());
  const y0=S.pcH+Math.round(px(4));                 // 底座画板起始 y
  const x0=Math.round((S.pW-sw)/2);
  // 因留白·倒圆而膨胀的刀线若被计算画布裁掉，轮廓会断，产生长斜线。
  // 与主体保留 S.pad 同理，四周也要留足内边距。
  const bp=Math.ceil(Math.max(off,0)+px(+$('cornerRound').value||0)+[0,0,px(0.3),px(0.8),px(1.8),px(3.2)][+$('smooth').value||0]+px(2));
  const W=S.pW+bp*2,H=sh+bp*2;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const cx2=c.getContext('2d');
  cx2.imageSmoothingEnabled=true;cx2.imageSmoothingQuality='high';
  cx2.drawImage(S.baseImg,x0+bp,bp,sw,sh);
  const d=cx2.getImageData(0,0,W,H).data;
  const th=+$('thresh').value||128; // 灵敏度滑块本身就是 0~254 的 alpha 值（不是百分比）
  const mode=$('bgmode').value;
  const src=new Uint8Array(W*H);
  for(let i=0;i<W*H;i++){
    const a=d[i*4+3];
    if(a<th){src[i]=0;continue;}
    if(mode==='alpha'){src[i]=1;continue;}
    const lum=d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114; // 白底模式与主体遵循同一规则
    src[i]=lum<240?1:0;
  }
  let any=false;for(let i=0;i<W*H;i++)if(src[i]){any=true;break;}
  if(!any)return null;
  // 碎片 bbox
  let mnx=W,mny=H,mxx=-1,mxy=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(src[y*W+x]){if(x<mnx)mnx=x;if(x>mxx)mxx=x;if(y<mny)mny=y;if(y>mxy)mxy=y;}
  // 插槽位置：保持角色插舌间距，并落在碎片内肉最厚的行上
  const inv=new Uint8Array(W*H);
  for(let i=0;i<W*H;i++)inv[i]=src[i]?0:1;
  const depth=edt2d(inv,W,H);
  const wall=px(BASE_WALL_MM),slotW=tW+px(0.4),slotH=acr;
  const bcx=(mnx+mxx)/2;
  const cxs=charComps.map(c2=>c2.tabCx);
  const mid=cxs.length?(Math.min.apply(null,cxs)+Math.max.apply(null,cxs))/2:bcx;
  const rel=cxs.length?cxs.map(x=>x-mid):[0];
  const wallAt=(px2,py2)=>slotWallAtBuf(depth,src,W,H,px2,py2,slotW,slotH);
  // 逐行测量壁厚，在足够厚的行中选靠中间的一行。
  // （不会为了居中而大幅削减强度 — 壁厚优先）
  const midY=(mny+mxy)/2;
  const rows=[];
  for(let y=mny;y<=mxy;y++){
    let sc=1e9;
    for(const r of rel)sc=Math.min(sc,wallAt(bcx+r,y));
    rows.push({y,sc});
  }
  const maxW=rows.reduce((a,r)=>Math.max(a,r.sc),0);
  const good=rows.filter(r=>r.sc>=Math.max(wall,maxW*0.8));
  const pickFrom=good.length?good:rows;
  let bestRow=pickFrom[0];
  for(const r of pickFrom){
    if(!good.length){if(r.sc>bestRow.sc)bestRow=r;}
    else if(Math.abs(r.y-midY)<Math.abs(bestRow.y-midY))bestRow=r;
  }
  const bestY=bestRow.y;
  const yOffG=px(+$('slotOff').value||0);
  const slots=[],boss=[];
  let minWall=1e9,fixed=0;
  rel.forEach((r,k)=>{
    const ci=charComps.length?charComps[k].__i:0;
    const per=px(((S.slotOffs[ci]||{}).y)||0);
    const cyL=bestY+yOffG+per, cxL=bcx+r;
    const wv=wallAt(cxL,cyL);
    minWall=Math.min(minWall,wv);
    slots.push({i:ci,cx:cxL-bp,cy:cyL-bp+y0,w:slotW,h:slotH,wall:wv}); // 去掉内边距 + 换算到板坐标
    if(wv<wall-0.51){boss.push({cx:cxL,cy:cyL,w:slotW+wall*2,h:slotH+wall*2});fixed++;}
  });
  // 刀线：与主体相同的整理（留白·倒圆）后的轮廓
  let MT=src;
  if(boss.length){
    MT=new Uint8Array(W*H);MT.set(src);
    for(const b of boss){
      const r=b.h/2;
      stampRect(MT,W,H,b.cx-b.w/2+r,b.cy-b.h/2,b.cx+b.w/2-r,b.cy+b.h/2);
      stampCircle(MT,W,H,b.cx-b.w/2+r,b.cy,r);
      stampCircle(MT,W,H,b.cx+b.w/2-r,b.cy,r);
    }
  }
  let D,T;
  if(off<0){D=signedDist2d(MT,W,H);T=off;}
  else{D=edt2d(MT,W,H);T=Math.max(0.75,off);}
  let loops=linkLoops(marchingSquares(D,W,H,T));
  const minP=Math.max(12,off*1.2);
  const smWin=[0,0,px(0.3),px(0.8),px(1.8),px(3.2)][sm]||0;
  loops=loops.filter(l=>l.length>=4&&perim(l)>=minP)
    .map(l=>sm>0?chaikin(l,Math.min(2,sm)):l)
    .map(l=>smWin>1?smoothLoop(l,smWin):l)
    .filter(l=>l.length>=3)
    .map(l=>l.map(p=>[p[0]-bp,p[1]-bp+y0])); // 去掉内边距 + 移到画板位置
  return {loops,slots,boss,minWall,fixed,x0,y0,sw,sh,mask:src,W,H,bp,
    wMm:tomm(mxx-mnx+1),hMm:tomm(mxy-mny+1)};
}
function slotWallAtBuf(depth,bm,W,H,cx,cy,w,h){
  const x0=Math.round(cx-w/2),x1=Math.round(cx+w/2),y0=Math.round(cy-h/2),y1=Math.round(cy+h/2);
  let mn=1e9;
  const at=(x,y)=>{if(x<0||y<0||x>=W||y>=H)return 0;const i=y*W+x;return bm[i]?depth[i]:0;};
  for(let x=x0;x<=x1;x++)mn=Math.min(mn,at(x,y0),at(x,y1));
  for(let y=y0;y<=y1;y++)mn=Math.min(mn,at(x0,y),at(x1,y));
  return mn===1e9?0:mn;
}
function slotWallAt(depth,bm,cx,cy,w,h){ // 插槽边缘处的最薄壁厚 (px)。在碎片之外则为 0
  const x0=Math.round(cx-w/2),x1=Math.round(cx+w/2),y0=Math.round(cy-h/2),y1=Math.round(cy+h/2);
  let mn=1e9;
  const at=(x,y)=>{
    if(x<0||y<0||x>=S.pW||y>=S.pcH)return 0;
    const i=y*S.pW+x;
    return bm[i]?depth[i]:0; // 跑到碎片之外的点视为无壁
  };
  for(let x=x0;x<=x1;x++){mn=Math.min(mn,at(x,y0),at(x,y1));}
  for(let y=y0;y<=y1;y++){mn=Math.min(mn,at(x0,y),at(x1,y));}
  return mn===1e9?0:mn;
}
function personComps(mask){ // 以"人物"为单位的连通分量 — 小碎片（辫子·尾巴·装饰件）并入最近的大块
  const lc=labelComponents(mask,S.pW,S.pcH,Math.round(px(4)*px(4)));
  const comps=lc.comps.map(c=>Object.assign({},c));
  if(comps.length<=1)return {comps,labels:lc.labels};
  const area=c=>(c.maxX-c.minX+1)*(c.maxY-c.minY+1);
  const maxA=Math.max.apply(null,comps.map(area));
  const big=comps.filter(c=>area(c)>=maxA*0.18);
  const small=comps.filter(c=>area(c)<maxA*0.18);
  if(!big.length)return {comps,labels:lc.labels};
  for(const s2 of small){
    const cx=(s2.minX+s2.maxX)/2,cy=(s2.minY+s2.maxY)/2;
    let bb=big[0],bd=1e18;
    for(const b2 of big){
      const dx=Math.max(b2.minX-cx,0,cx-b2.maxX),dy=Math.max(b2.minY-cy,0,cy-b2.maxY);
      const d=dx*dx+dy*dy;
      if(d<bd){bd=d;bb=b2;}
    }
    bb.minX=Math.min(bb.minX,s2.minX);bb.maxX=Math.max(bb.maxX,s2.maxX);
    bb.minY=Math.min(bb.minY,s2.minY);bb.maxY=Math.max(bb.maxY,s2.maxY);
  }
  big.sort((a,b)=>a.minX-b.minX); // 从左起依次为人物 1,2,3…
  return {comps:big,labels:lc.labels};
}
// 挂环外半径(px)：孔径/2 + 壁厚。孔径与壁厚都能按孔传（每孔各自独立），缺省用面板当前值。
function earRadius(d,w){const hd=(+d>0?+d:(+$('hd').value||4));const hw=(+w>0?+w:(+$('wall').value||LOOP_DEFAULT_W));return px(hd/2)+px(hw);}
// 按孔取外半径：孔径与壁厚都从该孔上取，选中的孔改尺寸不会影响别的挂环。
function earRadiusOf(h){return earRadius(holeDia(h),holeWall(h));}
function earMaxRadius(){const ls=S.holeList||[];return ls.length?Math.max(...ls.map(h=>earRadiusOf(h))):earRadius();}
function prepareSource(){
  S._srcStamp=(S._srcStamp||0); // 源图戳记 — 下方重建时会自增
  S.pxmm=(+$('dpi').value||300)/25.4;
  if(S.plate&&(S.kind==='plate'||S.plate.tpl==='art')&&(S._plateDpi!==S.pxmm||(S.plate.slotsFrom&&S._slotKey!==slotKey(S))))rebuildPlate(S); // 板型·图形板：dpi·插槽配对变化后需重新合成
  const off=px(+$('offset').value);
  const offPad=Math.max(0,off); // 负留白是向内挖，故在内边距中按 0 处理
  let extra=0;
  if(S.type==='ring_tab'){ // 还没种孔时按默认孔径估，否则按最大的那个挂环留出画板余量
    const ds=(S.holeList||[]).map(h=>holeDia(h));
    const dEst=ds.length?Math.max(...ds):(+S.holeDefaultD||LOOP_DEFAULT_D);
    const rEst=ds.length?Math.max(...(S.holeList||[]).map(h=>earRadiusOf(h))):earRadius(dEst);
    extra=Math.max(extra,rEst*1.7);
  }
  if(S.type==='stand')extra=Math.max(extra,px(+$('tabH').value));
  if(S.type==='korotto')extra=Math.max(extra,px(4));
  const offXpx=px(S.imgOffX||0), offYpx=px(S.imgOffY||0);
  const cushion=Math.max(Math.abs(offXpx),Math.abs(offYpx));
  const smLv=+$('smooth').value;
  const closeR=px(Math.max(+$('gapClose').value||0,smLv>=4?(smLv===4?3:6):0))/2; // 闭运算（收缝/倒圆 4~5 档）的膨胀半径
  S.pad=Math.ceil(offPad+6+extra+cushion+closeR+2); // 避免膨胀被画板边缘压住而截断
  const baseNeed=standHasBase()?(baseStripW()+px(8)):0;
  S.pW=Math.max(S.W+S.pad*2,Math.ceil(baseNeed));
  S.pcH=S.H+S.pad*2;
  S.pH=S.pcH+(standHasBase()?Math.ceil(px(4)+baseStripH()+px(5)):0); // 底座下方 5mm 留白 — 防止看起来被切掉
  S.boardOn=$('boardOn').checked&&+$('boardW').value>=10&&+$('boardH').value>=10;
  if(S.boardOn){ // 固定画板尺寸：文档 = 下单尺寸（印厂规格）
    S.pW=Math.max(Math.round(px(+$('boardW').value)),standHasBase()?Math.ceil(baseNeed):0); // 支架底座比宽度更宽时扩展
    S.pcH=Math.round(px(+$('boardH').value));
    S.pH=S.pcH+(standHasBase()?Math.ceil(px(4)+baseStripH()+px(5)):0); // 底座单独放在画板下方（主体画板保持指定尺寸）
  }
  S.xImg=Math.round((S.pW-S.W)/2)+offXpx;
  S.yImg=(S.boardOn?Math.round((S.pcH-S.H)/2):S.pad)+offYpx;
  const c=document.createElement('canvas');c.width=S.pW;c.height=S.pcH;
  const cx=c.getContext('2d');cx.drawImage(S.img,S.xImg,S.yImg);
  S.srcImageData=cx.getImageData(0,0,S.pW,S.pcH);
}
function buildMask(){
  const th=+$('thresh').value,mode=$('bgmode').value;
  const key=mode+'|'+th+'|'+S.pW+'x'+S.pcH+'|'+(S._srcStamp||0);
  if(S._maskCache&&S._maskCache.key===key)return S._maskCache.mask.slice(); // 灵敏度·模式未变则复用（倒圆等操作时跳过像素扫描）
  const d=S.srcImageData.data;
  const m=new Uint8Array(S.pW*S.pcH);
  for(let i=0,p=0;i<d.length;i+=4,p++){
    if(mode==='alpha')m[p]=d[i+3]>=th?1:0;
    else{if(d[i+3]<th){m[p]=0;continue;}const lum=d[i]*.299+d[i+1]*.587+d[i+2]*.114;m[p]=lum<240?1:0;}
  }
  S._maskCache={key,mask:m.slice()};
  return m;
}
function bboxOf(m){let a=S.pW,b=S.pcH,c=0,e=0,f=false;for(let y=0;y<S.pcH;y++)for(let x=0;x<S.pW;x++)if(m[y*S.pW+x]){f=true;if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>e)e=y;}return f?{minX:a,minY:b,maxX:c,maxY:e}:null;}
let _mcD=null; // morphClose 专用 EDT 暂存区（内部顺序使用、用完即弃，可安全复用）
function morphClose(mask,W,H,r){ // 先膨胀后腐蚀：填平狭窄的海湾状凹槽。原始像素始终保留。
  // 防止画布边缘的边界伪影：外圈加 半径+2 的虚拟背景边框后计算（阻断膨胀被墙压住、腐蚀回不来的"粘连"）
  const p=Math.ceil(r)+2;
  const W2=W+p*2,H2=H+p*2;
  const pm=new Uint8Array(W2*H2);
  for(let y=0;y<H;y++)pm.set(mask.subarray(y*W,y*W+W),(y+p)*W2+p);
  if(!_mcD||_mcD.length<W2*H2)_mcD=new Float64Array(W2*H2);
  const dOut=edt2d(pm,W2,H2,_mcD);
  const dil=new Uint8Array(W2*H2);
  for(let i=0;i<W2*H2;i++)dil[i]=dOut[i]<=r?1:0;
  const inv=new Uint8Array(W2*H2);
  for(let i=0;i<W2*H2;i++)inv[i]=dil[i]?0:1;
  const dIn=edt2d(inv,W2,H2,_mcD); // dOut 在生成 dil 之后不再需要 — 复用同一暂存区
  const out=new Uint8Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const j=(y+p)*W2+(x+p);
    out[y*W+x]=((dil[j]&&dIn[j]>r)||mask[y*W+x])?1:0;
  }
  return out;
}
function floodOutside(mask,W,H){ // 从边缘向外对背景做 flood — 标记与外部连通的背景
  const out=new Uint8Array(W*H);
  const qx=new Int32Array(W*H),qy=new Int32Array(W*H);let head=0,tail=0;
  const push=(x,y)=>{const i=y*W+x;if(!mask[i]&&!out[i]){out[i]=1;qx[tail]=x;qy[tail++]=y;}};
  for(let x=0;x<W;x++){push(x,0);push(x,H-1);}
  for(let y=0;y<H;y++){push(0,y);push(W-1,y);}
  while(head<tail){
    const x=qx[head],y=qy[head++];
    if(x>0)push(x-1,y);if(x<W-1)push(x+1,y);
    if(y>0)push(x,y-1);if(y<H-1)push(x,y+1);
  }
  return out;
}
function fillClosingArtifacts(closed,orig,W,H){ // 补掉因闭运算只封住海湾入口而产生的封闭空洞
  // 原图中与外部连通的区域(origOutside)若在闭运算后被困住(不在 closedOutside) → 属于人造空洞 → 填充
  const origOut=floodOutside(orig,W,H);
  const closedOut=floodOutside(closed,W,H);
  for(let i=0;i<W*H;i++)
    if(!closed[i]&&!closedOut[i]&&origOut[i])closed[i]=1;
  return closed; // 原图本身就是真孔（甜甜圈），origOut=0，予以保留
}
function fillSmallHoles(mask,W,H,maxAreaPx){
  if(maxAreaPx<=0)return {filled:0,total:0};
  const visited=new Uint8Array(W*H);
  const stack=[];
  const idx=(y,x)=>y*W+x;
  const pushIfBgUnvisited=(y,x)=>{const i=idx(y,x);if(!mask[i]&&!visited[i]){visited[i]=1;stack.push(i);}};
  for(let x=0;x<W;x++){pushIfBgUnvisited(0,x);pushIfBgUnvisited(H-1,x);}
  for(let y=0;y<H;y++){pushIfBgUnvisited(y,0);pushIfBgUnvisited(y,W-1);}
  while(stack.length){
    const i=stack.pop();const y=(i/W)|0,x=i%W;
    if(x>0)pushIfBgUnvisited(y,x-1);
    if(x<W-1)pushIfBgUnvisited(y,x+1);
    if(y>0)pushIfBgUnvisited(y-1,x);
    if(y<H-1)pushIfBgUnvisited(y+1,x);
  }
  const holeLabel=new Int32Array(W*H).fill(-1);
  let holeId=0,filled=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=idx(y,x);
    if(!mask[i]&&!visited[i]&&holeLabel[i]===-1){
      const compStack=[i];holeLabel[i]=holeId;const pixels=[i];
      while(compStack.length){
        const j=compStack.pop();const yy=(j/W)|0,xx=j%W;
        const nbrs=[];
        if(xx>0)nbrs.push(j-1);if(xx<W-1)nbrs.push(j+1);
        if(yy>0)nbrs.push(j-W);if(yy<H-1)nbrs.push(j+W);
        for(const n of nbrs)if(!mask[n]&&!visited[n]&&holeLabel[n]===-1){holeLabel[n]=holeId;compStack.push(n);pixels.push(n);}
      }
      if(pixels.length<=maxAreaPx){for(const p of pixels)mask[p]=1;filled++;}
      holeId++;
    }
  }
  return {filled,total:holeId};
}

function countStickers(mask,W,H,minAreaPx){
  const label=new Uint8Array(W*H); // 仅记录是否访问过
  let count=0;
  for(let i=0;i<W*H;i++){
    if(mask[i]&&!label[i]){
      const st=[i];label[i]=1;let sz=0;
      while(st.length){
        const j=st.pop();sz++;
        const y=(j/W)|0,x=j%W;
        if(x>0&&mask[j-1]&&!label[j-1]){label[j-1]=1;st.push(j-1);}
        if(x<W-1&&mask[j+1]&&!label[j+1]){label[j+1]=1;st.push(j+1);}
        if(y>0&&mask[j-W]&&!label[j-W]){label[j-W]=1;st.push(j-W);}
        if(y<H-1&&mask[j+W]&&!label[j+W]){label[j+W]=1;st.push(j+W);}
      }
      if(sz>=minAreaPx)count++;
    }
  }
  return count;
}
function korottoFlatten(mask,W,H,bb,flatHpx){
  const yFlat=Math.max(bb.minY+2,bb.maxY-flatHpx);
  let minX=W,maxX=0;
  for(let y=Math.max(bb.minY,Math.floor(yFlat));y<=bb.maxY;y++)
    for(let x=bb.minX;x<=bb.maxX;x++)
      if(mask[y*W+x]){if(x<minX)minX=x;if(x>maxX)maxX=x;}
  if(minX>maxX)return null;
  stampRect(mask,W,H,minX,yFlat,maxX,bb.maxY);
  return {minX,maxX,yFlat};
}
// ===== 钥匙孔 =====
// holeList 保存以图像为基准的 mm 坐标。DPI·画板尺寸·图像位移变化后
// 仍保持相同的实物位置，只在计算时转换为画布 px。
function newHoleId(){S._holeSeq=(S._holeSeq||0)+1;return 'h'+S._holeSeq;}
// 多设计图片只给「第一个设计」自动播种：阅读顺序 = 纵向重叠的设计算同一行，行内从左到右。
// 不能只按 minY 排 —— 大小悬殊时大设计的 minY 更高，会误选大设计而不是最左边那个。
// 设计划分用 keyringSubjectsOf（含合并/防误并逻辑），拿不到时退回传入的 comps。
function keyringReadOrder(list){
  const items=(list||[]).slice().sort((a,b)=>a.minY-b.minY);
  const rows=[];
  for(const c of items){
    const h=c.maxY-c.minY;
    const row=rows.find(r=>{
      const ov=Math.min(r.y1,c.maxY)-Math.max(r.y0,c.minY);
      return ov>Math.min(r.h,h)*0.5;
    });
    if(row){row.items.push(c);row.y0=Math.min(row.y0,c.minY);row.y1=Math.max(row.y1,c.maxY);row.h=row.y1-row.y0;}
    else rows.push({y0:c.minY,y1:c.maxY,h,items:[c]});
  }
  return rows.flatMap(r=>r.items.sort((a,b)=>a.minX-b.minX));
}
function keyringFirstComp(comps){
  let list=(comps||[]);
  if(typeof keyringSubjectsOf==='function'&&S&&S.srcMaskData){
    const kr=keyringSubjectsOf(S);
    if(kr&&kr.length)list=kr;
  }
  return keyringReadOrder(list)[0]||null;
}
function seedHoles(comps){
  const d=+S.holeDefaultD||HOLE_DEFAULT_D;
  S.holeList=[keyringFirstComp(comps)].filter(Boolean).map(c=>{
    const r=px(d/2);
    const ax=(c.minX+c.maxX)/2;
    const ay=Math.min(c.minY+r+px(3.5),(c.minY+c.maxY)/2);
    return {id:newHoleId(),d,x:(ax-S.xImg)/S.pxmm,y:(ay-S.yImg)/S.pxmm,auto:true};
  });
  S._holesInit=true;
}
// 挂环模式：只给第一个设计生成一个挂环孔。位置坐在该设计顶边上（挂环约 45% 嵌入图形），
// 存的是图像基准的 mm 坐标，所以换 DPI·改画板尺寸后孔位仍跟着图形走。
function seedLoopHoles(comps){
  const d=+S.holeDefaultD||LOOP_DEFAULT_D;
  const w=+S.holeDefaultW||LOOP_DEFAULT_W;
  const er=earRadius(d,w);
  const off=px(+$('offset').value);
  S.holeList=[keyringFirstComp(comps)].filter(Boolean).map(c=>{
    const ax=(c.minX+c.maxX)/2, ay=c.minY-off-er*0.55;
    return {id:newHoleId(),d,w,x:(ax-S.xImg)/S.pxmm,y:(ay-S.yImg)/S.pxmm,auto:true,loop:true};
  });
  S._holesInit=true;
}
// 挂环互不重叠：把某个孔改大后，相邻挂环可能相切甚至粘连成一片。
// 这里做最小位移的分离 — 选中的孔不动，让没选中的邻居让开，避免刀线粘成一个连体挂环。
function separateLoopHoles(){
  const sel=S.selSet||new Set();
  const list=(S.holeList||[]).map((h,i)=>({
    i,x:S.xImg+px(+h.x||0),y:S.yImg+px(+h.y||0),r:earRadiusOf(h),
  }));
  for(let iter=0;iter<6;iter++){
    let moved=false;
    for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
      const A=list[a],B=list[b],need=A.r+B.r+px(0.6);
      let dx=B.x-A.x,dy=B.y-A.y;const d=Math.hypot(dx,dy);
      if(d>=need)continue;
      const ux=d>1e-6?dx/d:1,uy=d>1e-6?dy/d:0;
      if(sel.has(A.i)&&!sel.has(B.i)){B.x=A.x+ux*need;B.y=A.y+uy*need;}
      else if(sel.has(B.i)&&!sel.has(A.i)){A.x=B.x-ux*need;A.y=B.y-uy*need;}
      else{const p2=(need-d)/2;A.x-=ux*p2;A.y-=uy*p2;B.x+=ux*p2;B.y+=uy*p2;}
      moved=true;
    }
    if(!moved)break;
  }
  for(const it of list){
    const h=S.holeList[it.i];if(!h)continue;
    h.x=(it.x-S.xImg)/S.pxmm;h.y=(it.y-S.yImg)/S.pxmm;
  }
}
function syncHolesFromList(){
  S.holes=(S.holeList||[]).map((h,i)=>{
    const d=+h.d>0?+h.d:(+S.holeDefaultD||LOOP_DEFAULT_D);
    const w=+h.w>0?+h.w:LOOP_DEFAULT_W; // 壁厚也随孔带到渲染/导出，别让别的孔共用面板值
    const x=S.xImg+px(+h.x||0),y=S.yImg+px(+h.y||0);
    return {id:h.id||('h'+(i+1)),d,w,x,y,ax:x,ay:y,auto:!!h.auto};
  });
}
let timer=null;
function recompute(reposition,delay){
  if(reposition)S._srcStamp=(S._srcStamp||0)+1; // 源变化的路径（重排·加载图像·DPI 等）都会使蒙版缓存失效
  clearTimeout(timer);$('spin').style.display='inline';
  timer=setTimeout(()=>{
    computeCore(reposition);
    if(typeof flushPendingSpread==='function')flushPendingSpread(); // 上传图像后的多主体间距：拿到蒙版后立刻拉开
    $('spin').style.display='none';fitAndRender();updateInfo();updateSizePanel(); // 几何变了就刷新尺寸面板，避免标注显示冻结旧值
  },delay||30);
}
function computeCore(reposition){
    prepareSource();
    let mask=buildMask();
    S.srcMaskData=mask.slice(); // 修正（收缝·填孔·压平）之前的原始轮廓 — 白墨·设计背景去除的基准
    const smLevel=+$('smooth').value;
    const smoothCloseMm=smLevel>=4?(smLevel===4?3:6):0; // 倒圆 4 档=3mm，5 档=6mm 闭运算
    const gapMm=Math.max(+$('gapClose').value||0,smoothCloseMm);
    const closeKey=(S._srcStamp||0)+'|'+S.pW+'x'+S.pcH+'|'+$('thresh').value+'|'+$('bgmode').value+'|'+gapMm+'|'+($('fillHoles').checked?$('fillHolesMax').value:'x');
    if(gapMm>0&&S._closeCache&&S._closeCache.key===closeKey){
      mask=S._closeCache.mask.slice(); // 输入相同 — 复用逐人物闭运算结果（调整留白·倒圆时节省大量时间）
    }else if(gapMm>0){
      // 按人物（连通分量）分别闭运算 — 防止不同人物被粘成一体
      const r=px(gapMm)/2;
      const lcG=labelComponents(S.srcMaskData,S.pW,S.pcH,4);
      if(lcG.comps.length>1){
        const out=S.srcMaskData.slice();
        for(const c of lcG.comps){
          const m0=Math.ceil(r)+3;
          const x0=Math.max(0,c.minX-m0),y0=Math.max(0,c.minY-m0);
          const x1=Math.min(S.pW-1,c.maxX+m0),y1=Math.min(S.pcH-1,c.maxY+m0);
          const cw2=x1-x0+1,ch2=y1-y0+1;
          const sub=new Uint8Array(cw2*ch2);
          for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)
            if(lcG.labels[y*S.pW+x]===c.id)sub[(y-y0)*cw2+(x-x0)]=1;
          const closedSub=fillClosingArtifacts(morphClose(sub,cw2,ch2,r),sub,cw2,ch2);
          for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)
            if(closedSub[(y-y0)*cw2+(x-x0)])out[y*S.pW+x]=1;
        }
        mask=out;
        S._closeCache={key:closeKey,mask:out.slice()};
      }else{
        mask=morphClose(mask,S.pW,S.pcH,r);
        mask=fillClosingArtifacts(mask,S.srcMaskData,S.pW,S.pcH); // 只被堵住入口的海湾 → 防止形成封闭空洞
        S._closeCache={key:closeKey,mask:mask.slice()};
      }
    }
    if($('fillHoles').checked){
      const maxAreaPx=(+$('fillHolesMax').value||0)*S.pxmm*S.pxmm;
      S.holeFillResult=fillSmallHoles(mask,S.pW,S.pcH,maxAreaPx);
    }else S.holeFillResult=null;
    S.korottoComps=null;S.rolyInfo=null;
    if(S.type==='korotto'){
      const lc=personComps(mask);
      S.korottoComps=[];
      for(const c of lc.comps){
        const kf=korottoFlatten(mask,S.pW,S.pcH,c,px(+$('korottoFlat').value));
        if(kf)S.korottoComps.push({comp:c,kf});
      }
    }
    S.artMaskData=mask.slice(); // 供白墨层使用（不倒翁包含压平后的底部）
    S.stickerCount=(S.type==='sheet')?countStickers(mask,S.pW,S.pcH,px(2)*px(2)):0;
    S.rawBbox=bboxOf(mask);
    const bb=S.rawBbox;
    if(!bb){S.loops=[];S.baseLoops=[];S.mainMaskData=null;S.artMaskData=null;return;}
    const cxC=(bb.minX+bb.maxX)/2;
    if(S.type==='ring_hole'){
      let comps=null; // 钥匙扣按「设计」播种：小设计不并入大设计、点接触设计不拆开
      if(typeof isKeyringItem==='function'&&isKeyringItem(S))comps=keyringSubjectsOf(S);
      else{const pc2=personComps(S.artMaskData);comps=pc2.comps;}
      if(!comps||!comps.length)comps=[{minX:bb.minX,minY:bb.minY,maxX:bb.maxX,maxY:bb.maxY}];
      if(!S._holesInit)seedHoles(comps); // 仅在首次计算时按设计自动生成孔 — 之后的增删移动原样保留
      syncHolesFromList();
      if(typeof refreshHoleUI==='function')refreshHoleUI();
    }
    if(!hasHole())S.holes=[];
    const off=px(+$('offset').value);
    let tabCx=cxC,tabWfinalPx=0;
    S._earStamps=null;
    if(S.type==='ring_tab'){
      let comps=null; // 与打孔一致：按「设计」播种挂环，保证每个设计各一个
      if(typeof isKeyringItem==='function'&&isKeyringItem(S))comps=keyringSubjectsOf(S);
      else{const pc=personComps(mask);comps=pc.comps;}
      if(!comps||!comps.length)comps=[{minX:bb.minX,minY:bb.minY,maxX:bb.maxX,maxY:bb.maxY}];
      if(!S._holesInit)seedLoopHoles(comps); // 首次按设计各生成一个挂环孔 — 之后的增删·移动·改径原样保留
      // 去掉矩形颈后，圆环必须自己"长"在图案上：按该列的真实图案顶边定位（不是组件外接框），
      // 圆形·异形图案两侧才不会悬空。保持不变时跳过，否则会跟"互相让开"来回打架。
      // 手动拖过的孔（auto=false）位置一律不动。
      const topAt=x=>{const xi=Math.round(x);if(xi<0||xi>=S.pW)return -1;
        for(let y=0;y<S.pcH;y++)if(mask[y*S.pW+xi])return y;return -1;};
      separateLoopHoles(); // 孔改大后相邻挂环可能粘连 → 让未选中的邻居让开
      S.holeList.forEach(h=>{
        if(!h.auto)return;
        const d=holeDia(h),w=holeWall(h);
        if(h._autoD===d&&h._autoW===w)return;
        const t2=topAt(S.xImg+px(+h.x||0)); // 原始图案顶边；留白膨胀后还要再向外 off
        if(t2<0)return;
        h._autoD=d;h._autoW=w;
        h.y=(t2-off-earRadius(d,w)*0.55-S.yImg)/S.pxmm;
      });
      syncHolesFromList();
      S._earStamps=[];
      S._earClamped=false;
      S.holes.forEach((h,i)=>{ // 每个孔 = 一个挂环，孔径·壁厚·位置各自独立
        const er=earRadiusOf(h);
        let ex=h.x,ey=h.y;
        const m3=er+3; // 把挂环向内夹紧，避免被画板切掉（会更深地嵌入图形）
        const ex2=Math.min(Math.max(ex,m3),S.pW-m3);
        const ey2=Math.min(Math.max(ey,m3),S.pcH-m3);
        if(ex2!==ex||ey2!==ey)S._earClamped=true;
        h.x=ex2;h.y=ey2;
        // 夹紧结果写回 holeList，否则下次拖动时孔位会突然跳回去
        if(S.holeList[i]){S.holeList[i].x=(ex2-S.xImg)/S.pxmm;S.holeList[i].y=(ey2-S.yImg)/S.pxmm;}
        S._earStamps.push({ex:ex2,ey:ey2,er}); // 只盖圆环 — 下方不再拉矩形颈
      });
      if(typeof refreshHoleUI==='function')refreshHoleUI();
    }
    S.standComps=null;S._tabStamps=null;
    if(S.type==='stand'){
      const lc=personComps(mask);
      const all=lc.comps.length?lc.comps:[{id:0,minX:bb.minX,minY:bb.minY,maxX:bb.maxX,maxY:bb.maxY}];
      all.forEach((c,i)=>{c.__i=i;});
      // 从图中取底座模式：抽出一块碎片作底座，其余部分才加插舌
      let comps=all,baseIdx=-1;
      S.baseArt=null;S._baseBoss=null;S._baseWarn=null;S.baseUp=null;
      if(baseSrcMode()==='art'){
        if(all.length<2)S._baseWarn='need2';
        else{
          const pick=$('basePick').value;
          baseIdx=(pick==='auto')?pickBaseComp(all,lc.labels):Math.min(all.length-1,Math.max(0,parseInt(pick,10)||0));
          comps=all.filter((c,i)=>i!==baseIdx);
          if(!comps.length){comps=all;baseIdx=-1;S._baseWarn='need2';}
        }
      }
      S.baseCandidates=all.map((c,i)=>({i,wMm:+tomm(c.maxX-c.minX+1).toFixed(1),hMm:+tomm(c.maxY-c.minY+1).toFixed(1)}));
      const tWfinal=px(+$('tabW').value),tH=px(+$('tabH').value),overlap=Math.max(2,px(0.5));
      tabWfinalPx=tWfinal;
      S.tabConnectOK=true;
      S._tabStamps=[]; // 插舌在留白膨胀·倒圆结束之后按最终尺寸盖印（配件 = 设定值本身，与主体选项无关）
      comps.forEach((c,i)=>{ // 每个角色各自的插舌（从左起 1,2,3…）
        const o=S.tabOffs[c.__i]||{x:0,y:0};
        const isOn=all.length>1?((x,y)=>lc.labels[y*S.pW+x]===c.id):((x,y)=>!!mask[y*S.pW+x]);
        const anc=bottomTabAnchor(isOn,S.pW,S.pcH,c,tWfinal); // 不是脚尖，而是能托住插舌的较宽区间的下方
        c.autoCx=anc.cx;c.autoY=anc.y;
        c.tabCx=c.autoCx+px(o.x||0);
        c.attachY=Math.max(c.minY+px(2),Math.min(c.maxY,anc.y+px(o.y||0))); // 从该区间的局部底部开始。向上拖可延伸到臀部·躯干
        if(!checkTabOverlap(S.artMaskData,S.pW,S.pcH,c.tabCx,tWfinal,c.attachY-overlap,c.maxY))S.tabConnectOK=false;
        S._tabStamps.push({x0:c.tabCx-tWfinal/2,y0:c.attachY-overlap,x1:c.tabCx+tWfinal/2,y1:c.maxY+off+tH});
      });
      S.standComps=comps;
      if(baseSrcMode()==='upload'){
        S.baseUp=planBaseUpload(comps,tWfinal,px(+$('acr').value),off,+$('smooth').value);
        if(!S.baseUp)S._baseWarn='upEmpty';
      }
      if(baseIdx>=0){
        const plan=planBaseArt(all[baseIdx],lc.labels,comps,tWfinal,px(+$('acr').value));
        S.baseArt=plan;
        if(plan.boss.length)S._baseBoss=plan.boss; // 插槽周围加肉 — 与插舌同一时机盖印
      }
    }
    S.mainMaskData=mask; // 供刀线使用（含挂环·插舌的最终轮廓）
    S._maskStamp=(S._maskStamp||0)+1; // 蒙版版本号：尺寸标注的刀线避让缓存靠它失效
    const sm=+$('smooth').value;
    let D,T;
    if(off<0){D=signedDist2d(mask,S.pW,S.pcH);T=off;} // 负值：向图形内部挖入的等值线
    else{D=edt2d(mask,S.pW,S.pcH);T=Math.max(0.75,off);}
    if(S._earStamps&&S._earStamps.length){ // 耳朵盖印：在留白膨胀结束后的形态上按最终半径（与留白·收缝无关）
      const MT2=new Uint8Array(S.pW*S.pcH);
      for(let i=0;i<MT2.length;i++)MT2[i]=D[i]<=T?1:0;
      for(const e2 of S._earStamps){
        stampCircle(MT2,S.pW,S.pcH,e2.ex,e2.ey,e2.er); // 挂环 = 一个圆，不额外拉出矩形
      }
      D=edt2d(MT2,S.pW,S.pcH);T=0.5;
    }
    const fil=px(+$('cornerRound').value||0); // 顶点最小半径（刀轮能滚过的曲率）
    if(fil>=1){
      let MT=new Uint8Array(S.pW*S.pcH);
      for(let i=0;i<MT.length;i++)MT[i]=D[i]<=T?1:0; // 把偏移结果二值化
      const filKey=(S._srcStamp||0)+'|'+S.pW+'x'+S.pcH+'|'+$('thresh').value+'|'+$('bgmode').value+'|'+$('gapClose').value+'|'+$('smooth').value+'|'+$('offset').value+'|'+fil.toFixed(2)+'|'+($('fillHoles').checked?$('fillHolesMax').value:'x')
        +'|'+S.type+'|'+$('hd').value+'|'+$('wall').value+'|'+JSON.stringify(S.earOffs||{})
        +'|'+JSON.stringify((S.holeList||[]).map(h=>[+h.x||0,+h.y||0,+h.d||0,+h.w||0])); // 耳朵·挂环孔（含壁厚）参与倒圆"输入" — 尺寸·位置变化时缓存失效
      if(S._filCache&&S._filCache.key===filKey)MT=S._filCache.mask.slice();
      else{
        MT=filletMask(MT,S.pW,S.pcH,fil); // 按人物分别倒圆顶点（防止人物间融合）
        S._filCache={key:filKey,mask:MT.slice()};
      }
      D=edt2d(MT,S.pW,S.pcH);T=0.5; // 以倒圆后的形态重新定义等值线（后续间距保证也以此 D 为准）
    }
    if((S._tabStamps&&S._tabStamps.length)||(S._baseBoss&&S._baseBoss.length)){ // 插舌·底座加肉：在留白·倒圆·倒角结束的形态上按最终尺寸做
      const MT3=new Uint8Array(S.pW*S.pcH);
      for(let i=0;i<MT3.length;i++)MT3[i]=D[i]<=T?1:0;
      for(const t2 of (S._tabStamps||[]))stampRect(MT3,S.pW,S.pcH,t2.x0,t2.y0,t2.x1,t2.y1);
      for(const b2 of (S._baseBoss||[])){ // 胶囊形（两端为圆角的矩形）— 避免变尖
        const r=b2.h/2;
        stampRect(MT3,S.pW,S.pcH,b2.cx-b2.w/2+r,b2.cy-b2.h/2,b2.cx+b2.w/2-r,b2.cy+b2.h/2);
        stampCircle(MT3,S.pW,S.pcH,b2.cx-b2.w/2+r,b2.cy,r);
        stampCircle(MT3,S.pW,S.pcH,b2.cx+b2.w/2-r,b2.cy,r);
      }
      D=edt2d(MT3,S.pW,S.pcH);T=0.5;
    }
    if(S.plate&&S.plate.tpl==='art'&&S.plate.slotsFrom&&typeof slotLayout==='function'){ // 图形板：插舌插槽开在留白·倒圆结束的最终形态上（防止留白把插槽填掉）
      const MT4=new Uint8Array(S.pW*S.pcH);
      for(let i=0;i<MT4.length;i++)MT4[i]=D[i]<=T?1:0;
      for(const sl of slotLayout(S)){if(sl.edgeNotch)continue;
        const x0=Math.round(S.xImg+px(sl.cx-(sl.w+0.1)/2)),x1=Math.round(S.xImg+px(sl.cx+(sl.w+0.1)/2)),y0=Math.round(S.yImg+px(sl.cy-(sl.h+0.1)/2)),y1=Math.round(S.yImg+px(sl.cy+(sl.h+0.1)/2));
        for(let y=Math.max(0,y0);y<Math.min(S.pcH,y1);y++)for(let x=Math.max(0,x0);x<Math.min(S.pW,x1);x++)MT4[y*S.pW+x]=0;}
      D=edt2d(MT4,S.pW,S.pcH);T=0.5;S._slotKey=slotKey(S);
    }
    let loops=linkLoops(marchingSquares(D,S.pW,S.pcH,T));
    const minP=Math.max(12,off*1.2);
    loops=loops.filter(l=>l.length>=4&&perim(l)>=minP).map(l=>(sm>0||fil>=1)?chaikin(l,Math.max(sm>0?Math.min(2,sm):0,fil>=1?2:0)):l); // 倒圆模式下即使是直角也做台阶清理
    const smWin=[0,0,px(0.3),px(0.8),px(1.8),px(3.2)][sm]||0;
    const protect=hasHole()&&S.holes.length?S.holes.map(h=>({x:h.x,y:h.y,
      r:(S.type==='ring_tab'?earRadiusOf(h)+px(1):holeRPx(h)+off+px(1))})):null; // 挂环壁（最终尺寸）/打孔+留白 的保护半径
    S._fitProtect=protect||[]; // 拟合（含锚点最小化）时配件周围也保持精确
    if(smWin>1)loops=loops.map(l=>smoothLoop(l,smWin,protect,(fil>=1?T:off)>px(0.8)||fil>=1?D:null,S.pW,fil>=1?0.4:Math.max(1,off*0.8))); // 移动平均 + 间距保证（倒圆时以倒圆形态为准）
    loops=loops.map(untwistLoop); // 最终安全网 — 去除自交（打结）与凸瘤，保证简单环
    if(loopsCrossEachOther(loops)){ // 倒圆把狭窄处的相邻环撑到互相重叠时 → 取并集重新提取
      const m2=scanlineFill(loops,S.pW,S.pcH);
      const D2=edt2d(m2,S.pW,S.pcH);
      loops=linkLoops(marchingSquares(D2,S.pW,S.pcH,0.5)).filter(l=>l.length>=4&&perim(l)>=minP);
      loops=loops.map(l=>chaikin(l,1)).map(l=>smoothLoop(l,3)).map(untwistLoop);
      toast('✂️ '+t('Overlapping cutlines were merged into one'));
    }
    if(S.type==='stand'&&S.standComps&&tabWfinalPx>0){
      // 留白/倒圆使插舌端变圆是无法避免的特性，故把每个角色的插舌下半部换成直角矩形
      loops=loops.map(l=>{
        const i=loopCompIdx(l,S.standComps);if(i<0)return l;
        const c=S.standComps[i];
        return spliceSharpTab(l,c.tabCx-tabWfinalPx/2,c.tabCx+tabWfinalPx/2,c.maxY+off);
      });
    }
    S.rolyInfo=null;
    if(S.type==='korotto'&&S.korottoComps&&S.korottoComps.length){
      const comps=S.korottoComps.map(k=>k.comp);
      if($('korottoMode').value==='roly'){
        // 把每个角色的底部换成圆弧 — 半径由该角色的重心反推
        const byComp=new Map();
        for(const l of loops){const i=loopCompIdx(l,comps);if(i<0)continue;if(!byComp.has(i))byComp.set(i,[]);byComp.get(i).push(l);}
        const out=loops.slice(),info=[];
        for(const [ci,ls] of byComp){
          const r=planRoly(ls,S.korottoComps[ci],off);
          if(!r)continue;
          ls.forEach((l,j)=>{const idx=out.indexOf(l);if(idx>=0)out[idx]=r.loops[j];});
          info.push(r);
        }
        loops=out;
        if(info.length)S.rolyInfo=info;
      }else{
        // 把每个角色的底部分别换成平的
        loops=loops.map(l=>{
          const i=loopCompIdx(l,comps);if(i<0)return l;
          const k=S.korottoComps[i];
          const yThresh=(k.kf.yFlat+k.comp.maxY)/2;
          return spliceSharpTab(l,k.kf.minX-off,k.kf.maxX+off,yThresh,px(+$('korottoRad').value||0));
        });
      }
    }
    S.loops=loops;
    S.baseLoops=[];
    if(S.type==='stand'&&S.noBase){ /* 无底座 — 仅插舌 */ }
    else if(S.type==='stand'&&S.baseUp){ // 单独上传的底座图
      S.slotRects=[];
      for(const l of S.baseUp.loops)S.baseLoops.push(l);
      for(const s2 of S.baseUp.slots){
        S.slotRects.push({i:s2.i,cx:s2.cx,cy:s2.cy,w:s2.w,h:s2.h});
        S.baseLoops.push(rectLoop(s2.cx,s2.cy,s2.w,s2.h));
      }
    }
    else if(S.type==='stand'&&S.baseArt){ // 底座直接使用图形碎片的刀线，只开插槽
      S.slotRects=[];
      for(const s2 of S.baseArt.slots){
        S.slotRects.push({i:s2.i,cx:s2.cx,cy:s2.cy,w:s2.w,h:s2.h});
        S.baseLoops.push(rectLoop(s2.cx,s2.cy,s2.w,s2.h));
      }
    }else if(S.type==='stand'&&S.standComps){
      const baseW=px(+$('baseW').value),baseH=px(+$('baseH').value),acr=px(+$('acr').value),tW=px(+$('tabW').value);
      const baseCY=S.pcH+px(4)+baseH/2;
      const bShape=$('baseShape').value;
      S.slotRects=[];
      // 底座重叠归组（左→右）— 重叠或相距 1mm 以内则合并为一个底座
      const groups=[];
      S.standComps.forEach((c,ci)=>{
        const L=c.tabCx-baseW/2,R=c.tabCx+baseW/2;
        const g=groups[groups.length-1];
        if(g&&L<=g.R+px(1)){g.R=Math.max(g.R,R);g.slots.push({cx:c.tabCx,i:ci});}
        else groups.push({L,R,slots:[{cx:c.tabCx,i:ci}]});
      });
      for(const g of groups){
        const gcx=(g.L+g.R)/2,gw=g.R-g.L;
        if(g.slots.length>1){ // 合并后的底座：统一为一个药丸形（椭圆模式）/圆角矩形（矩形模式）
          const r=bShape==='ellipse'?baseH/2:px(+$('baseRad').value||0);
          S.baseLoops.push(roundedRectLoop(gcx,baseCY,gw,baseH,r));
        }else{
          if(bShape==='ellipse')S.baseLoops.push(ellipseLoop(gcx,baseCY,gw/2,baseH/2));
          else S.baseLoops.push(roundedRectLoop(gcx,baseCY,gw,baseH,px(+$('baseRad').value||0)));
        }
        const slotLim=Math.max(0,baseH/2-acr/2-px(1.5)); // 保证前后壁至少 1.5mm
        for(const sl2 of g.slots){ // 插槽落在各插舌位置 — 全局滑块 + 各自拖拽偏移
          const yOff=px((+$('slotOff').value||0)+((S.slotOffs[sl2.i]||{}).y||0));
          const slotY=baseCY+Math.max(-slotLim,Math.min(slotLim,yOff));
          S.slotRects=S.slotRects||[];
          S.slotRects.push({i:sl2.i,cx:sl2.cx,cy:slotY,w:tW+px(0.4),h:acr});
          S.baseLoops.push(rectLoop(sl2.cx,slotY,tW+px(0.4),acr));
        }
      }
    }
}

function smoothLoop(loop,winPx,protect,D,W,minD){ // 均匀重采样 + 圆形移动平均。protect=[{x,y,r}] 保持圆形，给出 D+minD 则保证间距（向原位置方向夹紧）
  if(winPx<=1||loop.length<8)return loop;
  const pts=(loop.length>2&&loop[0][0]===loop[loop.length-1][0]&&loop[0][1]===loop[loop.length-1][1])?loop.slice(0,-1):loop.slice();
  const rs=[];const step=1;let acc=0;rs.push([pts[0][0],pts[0][1]]);
  for(let i=1;i<=pts.length;i++){
    let a=[...pts[i-1]];const b=pts[i%pts.length];
    let seg=Math.hypot(b[0]-a[0],b[1]-a[1]);
    while(acc+seg>=step){
      const t=(step-acc)/seg;
      const nx=a[0]+(b[0]-a[0])*t,ny=a[1]+(b[1]-a[1])*t;
      rs.push([nx,ny]);a=[nx,ny];seg=Math.hypot(b[0]-a[0],b[1]-a[1]);acc=0;
    }
    acc+=seg;
  }
  const n=rs.length;if(n<8)return loop;
  const half=Math.max(1,Math.round(winPx/2));
  const F=10; // 保护边界羽化(px)
  const H2=D?Math.floor(D.length/W):0;
  const sampD=D?((x,y)=>{
    x=Math.max(0,Math.min(W-1.001,x));y=Math.max(0,Math.min(H2-1.001,y));
    const x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,i=y0*W+x0;
    return D[i]*(1-fx)*(1-fy)+D[i+1]*fx*(1-fy)+D[i+W]*(1-fx)*fy+D[i+W+1]*fx*fy;
  }):null;
  const out=[];
  for(let i=0;i<n;i++){
    let sx=0,sy=0,c=0;
    for(let k=-half;k<=half;k++){const q=rs[(i+k+n)%n];sx+=q[0];sy+=q[1];c++;}
    let ax=sx/c,ay=sy/c;
    if(protect&&protect.length){ // 打孔·挂环周围保持圆形 — 守住壁厚
      let w=1;
      for(const pr of protect){
        const d=Math.hypot(rs[i][0]-pr.x,rs[i][1]-pr.y);
        w=Math.min(w,Math.max(0,Math.min(1,(d-pr.r)/F)));
      }
      ax=rs[i][0]+(ax-rs[i][0])*w;ay=rs[i][1]+(ay-rs[i][1])*w;
    }
    if(sampD&&minD&&sampD(ax,ay)<minD){
      // 侵入图形：朝原位置（rs，始终满足间距）方向减小平滑量做夹紧
      // — 与沿梯度推挤不同，不可能翻到对面，从根本上杜绝路径打结
      const ox=rs[i][0],oy=rs[i][1];
      let lo=0,hi=1,bx=ox,by=oy;
      for(let it=0;it<7;it++){
        const mid=(lo+hi)/2;
        const mx=ox+(ax-ox)*mid,my=oy+(ay-oy)*mid;
        if(sampD(mx,my)>=minD){lo=mid;bx=mx;by=my;}
        else hi=mid;
      }
      ax=bx;ay=by;
    }
    out.push([ax,ay]);
  }
  out.push(out[0]);
  return out;
}
function scanlineFill(loops,W,H){ // even-odd 扫描线栅格化 — 环集合 → 二值蒙版
  const m=new Uint8Array(W*H);
  const rows=Array.from({length:H},()=>[]);
  for(const l of loops){
    const pts=(l.length>2&&l[0][0]===l[l.length-1][0]&&l[0][1]===l[l.length-1][1])?l.slice(0,-1):l;
    const n=pts.length;
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n];
      if(a[1]===b[1])continue;
      const yMin=Math.min(a[1],b[1]),yMax=Math.max(a[1],b[1]);
      const y0=Math.max(0,Math.ceil(yMin-0.5)),y1=Math.min(H-1,Math.floor(yMax-0.5+0.9999));
      for(let y=y0;y<=y1;y++){
        const yc=y+0.5;
        if((a[1]<=yc&&b[1]>yc)||(b[1]<=yc&&a[1]>yc))
          rows[y].push(a[0]+(yc-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
    }
  }
  for(let y=0;y<H;y++){
    const xs=rows[y];if(xs.length<2)continue;
    xs.sort((a,b)=>a-b);
    for(let k=0;k+1<xs.length;k+=2){
      const x0=Math.max(0,Math.ceil(xs[k]-0.5)),x1=Math.min(W-1,Math.floor(xs[k+1]-0.5));
      for(let x=x0;x<=x1;x++)m[y*W+x]=1;
    }
  }
  return m;
}
function loopsCrossEachOther(loops){ // 不同环之间是否相交（空间哈希）
  if(loops.length<2)return false;
  const cell=14,map=new Map();
  const inter=(p,p2,q,q2)=>{
    const d1x=p2[0]-p[0],d1y=p2[1]-p[1],d2x=q2[0]-q[0],d2y=q2[1]-q[1];
    const den=d1x*d2y-d1y*d2x;if(Math.abs(den)<1e-12)return false;
    const t=((q[0]-p[0])*d2y-(q[1]-p[1])*d2x)/den;
    const u=((q[0]-p[0])*d1y-(q[1]-p[1])*d1x)/den;
    return t>0.001&&t<0.999&&u>0.001&&u<0.999;
  };
  const segs=[];
  loops.forEach((l,li)=>{
    const pts=(l.length>2&&l[0][0]===l[l.length-1][0]&&l[0][1]===l[l.length-1][1])?l.slice(0,-1):l;
    const n=pts.length;
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n],id=segs.length;
      segs.push({a,b,li});
      const x0=Math.floor(Math.min(a[0],b[0])/cell),x1=Math.floor(Math.max(a[0],b[0])/cell);
      const y0=Math.floor(Math.min(a[1],b[1])/cell),y1=Math.floor(Math.max(a[1],b[1])/cell);
      for(let cx=x0;cx<=x1;cx++)for(let cy=y0;cy<=y1;cy++){
        const k=cx+'_'+cy;
        if(!map.has(k))map.set(k,[]);
        map.get(k).push(id);
      }
    }
  });
  for(const arr of map.values()){
    for(let i=0;i<arr.length;i++)for(let j2=i+1;j2<arr.length;j2++){
      const A=segs[arr[i]],B=segs[arr[j2]];
      if(A.li===B.li)continue;
      if(inter(A.a,A.b,B.a,B.b))return true;
    }
  }
  return false;
}
function filletOneMask(sub,cw,ch,fil){ // 单连通分量倒圆：V 型槽闭运算(fil) + 尖刺开运算(fil/2，保留发梢) + 填平入口狭窄的沟
  const sub0=sub.slice();
  let MT=fillClosingArtifacts(morphClose(sub,cw,ch,fil),sub0,cw,ch);
  const inv=new Uint8Array(MT.length);
  for(let i=0;i<MT.length;i++)inv[i]=MT[i]?0:1;
  const invC=morphClose(inv,cw,ch,Math.max(1,fil*0.5)); // 外侧尖点只倒一半半径 — 印厂刁难的通常是内侧 V 形
  for(let i=0;i<MT.length;i++)MT[i]=invC[i]?0:1;
  const bigR=Math.max(fil*3,px(2.5));
  const big=morphClose(MT,cw,ch,bigR);
  const bay=new Uint8Array(MT.length);
  let has=0;
  for(let i=0;i<MT.length;i++){bay[i]=(big[i]&&!MT[i])?1:0;has+=bay[i];}
  if(has){
    // 折返沟判定：以"入口宽度"为准 — 只填入口狭窄(≤2.6×fil)的凹袋。
    // 浅而宽的水波状起伏（头发波浪）入口较宽，予以保留
    const lcB=labelComponents(bay,cw,ch,4);
    const mouth=new Float64Array(lcB.comps.length+1);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const i=y*cw+x,id=lcB.labels[i];
      if(!id)continue;
      const nOut=(x>0&&!big[i-1]&&!MT[i-1])||(x<cw-1&&!big[i+1]&&!MT[i+1])||(y>0&&!big[i-cw]&&!MT[i-cw])||(y<ch-1&&!big[i+cw]&&!MT[i+cw]);
      if(nOut)mouth[id]++;
    }
    for(let i=0;i<MT.length;i++){
      const id=lcB.labels[i];
      if(id&&mouth[id]>0&&mouth[id]<=fil*2.6)MT[i]=1;
    }
  }
  return MT;
}
function filletMask(MT,W,H,fil){ // 顶点倒圆 — 按人物（连通分量）各自应用，防止人物间融合·粘连
  const lcF=labelComponents(MT,W,H,4);
  if(lcF.comps.length<=1)return filletOneMask(MT,W,H,fil);
  const out=new Uint8Array(MT.length);
  const m0=Math.ceil(Math.max(fil*3,px(2.5)))+3;
  for(const cc of lcF.comps){
    const x0=Math.max(0,cc.minX-m0),y0=Math.max(0,cc.minY-m0);
    const x1=Math.min(W-1,cc.maxX+m0),y1=Math.min(H-1,cc.maxY+m0);
    const cw=x1-x0+1,ch=y1-y0+1;
    const sub=new Uint8Array(cw*ch);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)
      if(lcF.labels[y*W+x]===cc.id)sub[(y-y0)*cw+(x-x0)]=1;
    const fs2=filletOneMask(sub,cw,ch,fil);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)
      if(fs2[(y-y0)*cw+(x-x0)])out[y*W+x]=1;
  }
  return out;
}
// CMYK PSD 写入器 — 为 MOA Goods Maker 定制（图层：RGBA ImageData → CMYK 4 通道+Alpha，反相保存）
// CMYK PSD 写入器 — 按 Adobe Photoshop File Formats Specification 手写实现
function writeCmykPsd(opt){
  const {width:W,height:H,dpi=300,layers=[]}=opt;
  const chunks=[];
  const push=b=>chunks.push(b);
  const be16=v=>{const b=new Uint8Array(2);b[0]=v>>8&255;b[1]=v&255;return b;};
  const be32=v=>{const b=new Uint8Array(4);b[0]=v>>>24;b[1]=v>>>16&255;b[2]=v>>>8&255;b[3]=v&255;return b;};
  const ascii=s=>new Uint8Array([...s].map(c=>c.charCodeAt(0)));
  // ---- RGBA → CMYK(反相) + A 平面 ----
  function planesOf(img){
    const n=img.width*img.height,d=img.data;
    const A=new Uint8Array(n),C=new Uint8Array(n),M=new Uint8Array(n),Y=new Uint8Array(n),K=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const r=d[i*4]/255,g=d[i*4+1]/255,b=d[i*4+2]/255;
      A[i]=d[i*4+3];
      const k=1-Math.max(r,g,b);
      let c=0,m=0,y=0;
      if(k<1){c=(1-r-k)/(1-k);m=(1-g-k)/(1-k);y=(1-b-k)/(1-k);}
      C[i]=Math.round(255*(1-c));M[i]=Math.round(255*(1-m));
      Y[i]=Math.round(255*(1-y));K[i]=Math.round(255*(1-k));
    }
    return {A,C,M,Y,K};
  }
  // ---- Header ----
  push(ascii('8BPS'));push(be16(1));push(new Uint8Array(6));
  push(be16(4));push(be32(H));push(be32(W));push(be16(8));push(be16(4)); // 4ch, depth8, CMYK
  push(be32(0)); // color mode data
  // ---- Image resources: 1005 ResolutionInfo ----
  const res=[];
  const fixed=v=>be32(Math.round(v*65536));
  const r1005=[fixed(dpi),be16(1),be16(1),fixed(dpi),be16(1),be16(1)];
  const rlen=r1005.reduce((a,b)=>a+b.length,0);
  res.push(ascii('8BIM'),be16(1005),be16(0),be32(rlen),...r1005);
  if(rlen%2)res.push(new Uint8Array(1));
  const resTotal=res.reduce((a,b)=>a+b.length,0);
  push(be32(resTotal));res.forEach(push);
  // ---- Layer & mask ----
  const layerParts=[];
  const lp=b=>layerParts.push(b);
  lp(be16(layers.length));
  const chanDatas=[];
  for(const L of layers){
    const img=L.imageData;
    const {A,C,M,Y,K}=planesOf(img);
    const top=L.top|0,left=L.left|0,bottom=top+img.height,right=left+img.width;
    lp(be32(top));lp(be32(left));lp(be32(bottom));lp(be32(right));
    const chans=[[-1,A],[0,C],[1,M],[2,Y],[3,K]];
    lp(be16(chans.length));
    for(const [id,plane] of chans){
      lp(be16(id&0xffff));lp(be32(2+plane.length)); // compression(2)+raw
      chanDatas.push(plane);
    }
    lp(ascii('8BIM'));lp(ascii('norm'));
    lp(new Uint8Array([255,0,0,0])); // opacity, clipping, flags, filler
    // extra: mask(0) + blending ranges(0) + pascal name + luni
    const nameAscii='layer';
    const pas=new Uint8Array(1+nameAscii.length);pas[0]=nameAscii.length;
    for(let i=0;i<nameAscii.length;i++)pas[1+i]=nameAscii.charCodeAt(i);
    const pasPadded=new Uint8Array(Math.ceil(pas.length/4)*4);pasPadded.set(pas);
    const uname=L.name||'layer';
    const uni=[be32(uname.length)];
    for(const ch of uname)uni.push(be16(ch.charCodeAt(0)));
    const uniBody=concat(uni);
    const luniLen=uniBody.length;
    const luni=concat([ascii('8BIM'),ascii('luni'),be32(luniLen),uniBody, (luniLen%2? new Uint8Array(1):new Uint8Array(0))]);
    const extra=concat([be32(0),be32(0),pasPadded,luni]);
    lp(be32(extra.length));lp(extra);
  }
  // channel image data（按图层顺序，每个通道 compression0 + raw）
  for(const plane of chanDatas){lp(be16(0));lp(plane);}
  let layerInfo=concat(layerParts);
  if(layerInfo.length%2)layerInfo=concat([layerInfo,new Uint8Array(1)]);
  const lm=concat([be32(layerInfo.length),layerInfo,be32(0)]); // + global mask 0
  push(be32(lm.length));push(lm);
  // ---- Composite（在白底上合成图层） ----
  const comp={width:W,height:H,data:new Uint8ClampedArray(W*H*4).fill(255)};
  for(const L of layers){
    const img=L.imageData,ox=L.left|0,oy=L.top|0;
    for(let y=0;y<img.height;y++){
      const ty=oy+y;if(ty<0||ty>=H)continue;
      for(let x=0;x<img.width;x++){
        const tx=ox+x;if(tx<0||tx>=W)continue;
        const si=(y*img.width+x)*4,di=(ty*W+tx)*4;
        const a=img.data[si+3]/255;
        if(a<=0)continue;
        for(let c2=0;c2<3;c2++)comp.data[di+c2]=Math.round(img.data[si+c2]*a+comp.data[di+c2]*(1-a));
        comp.data[di+3]=255;
      }
    }
  }
  const cp=planesOf(comp);
  push(be16(0)); // raw
  push(cp.C);push(cp.M);push(cp.Y);push(cp.K);
  function concat(arr){
    const t=arr.reduce((a,b)=>a+b.length,0);
    const o=new Uint8Array(t);let p=0;
    for(const b of arr){o.set(b,p);p+=b.length;}
    return o;
  }
  return concat(chunks).buffer;
}


function untwistLoop(loop){ // 去自交（打结）— 裁掉交叉产生的小凸瘤/毛刺，保证简单环
  let pts=(loop.length>2&&loop[0][0]===loop[loop.length-1][0]&&loop[0][1]===loop[loop.length-1][1])?loop.slice(0,-1):loop.slice();
  const inter=(p,p2,q,q2)=>{
    const d1x=p2[0]-p[0],d1y=p2[1]-p[1],d2x=q2[0]-q[0],d2y=q2[1]-q[1];
    const den=d1x*d2y-d1y*d2x;if(Math.abs(den)<1e-12)return null;
    const t=((q[0]-p[0])*d2y-(q[1]-p[1])*d2x)/den;
    const u=((q[0]-p[0])*d1y-(q[1]-p[1])*d1x)/den;
    if(t<=0.001||t>=0.999||u<=0.001||u>=0.999)return null;
    return [p[0]+d1x*t,p[1]+d1y*t];
  };
  let guard=0;
  while(guard++<12){
    const n=pts.length;if(n<4)break;
    // 用空间哈希只检查邻近线段对
    const cell=12,map=new Map();
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n];
      const x0=Math.floor(Math.min(a[0],b[0])/cell),x1=Math.floor(Math.max(a[0],b[0])/cell);
      const y0=Math.floor(Math.min(a[1],b[1])/cell),y1=Math.floor(Math.max(a[1],b[1])/cell);
      for(let cx=x0;cx<=x1;cx++)for(let cy=y0;cy<=y1;cy++){
        const k=cx+'_'+cy;
        if(!map.has(k))map.set(k,[]);
        map.get(k).push(i);
      }
    }
    let hit=null;
    outer:
    for(const arr of map.values()){
      for(let a2=0;a2<arr.length&&!hit;a2++)for(let b2=a2+1;b2<arr.length;b2++){
        const i=Math.min(arr[a2],arr[b2]),j=Math.max(arr[a2],arr[b2]);
        if(j-i<2||(i===0&&j===n-1))continue; // 排除相邻线段
        const X=inter(pts[i],pts[(i+1)%n],pts[j],pts[(j+1)%n]);
        if(X){hit={i,j,X};break outer;}
      }
    }
    if(!hit)break;
    // 以交点为界，去掉两条分支中较短的一侧（凸瘤）
    const {i,j,X}=hit;
    const inside=pts.slice(i+1,j+1);   // i+1..j
    const outside=pts.slice(j+1).concat(pts.slice(0,i+1)); // j+1..i
    const plen=a2=>{let s2=0;for(let k2=1;k2<a2.length;k2++)s2+=Math.hypot(a2[k2][0]-a2[k2-1][0],a2[k2][1]-a2[k2-1][1]);return s2;};
    pts=(plen(inside)<=plen(outside))?outside.concat([X]):inside.concat([X]);
  }
  pts.push(pts[0]);
  return pts;
}
function shapeLoop(){ // 按当前设置生成形状覆盖环（px 坐标）
  if(!$('shapeOn').checked||!S.img)return null;
  if(!S.shapePlaced){ // 首次开启时放在图形中央
    const bb=S.rawBbox;
    S.shapeX=bb?(bb.minX+bb.maxX)/2:S.pW/2;
    S.shapeY=bb?(bb.minY+bb.maxY)/2:S.pcH/2;
    S.shapePlaced=true;
  }
  const sw=px(+$('shapeW').value),sh=px(+$('shapeH').value),sr=px(+$('shapeR').value),kind=$('shapeKind').value;
  if(kind==='circle'){const r=Math.min(sw,sh)/2;return ellipseLoop(S.shapeX,S.shapeY,r,r);}
  if(kind==='ellipse')return ellipseLoop(S.shapeX,S.shapeY,sw/2,sh/2);
  if(kind==='rrect')return roundedRectLoop(S.shapeX,S.shapeY,sw,sh,sr);
  return rectLoop(S.shapeX,S.shapeY,sw,sh);
}
