// 上传完成后的间距钩子：computeCore 先拿到 srcMaskData，再由 spread 重建刀线。
// pending 标记由 loadImage 设置；延迟 recompute 分支在 computeCore 之后统一 flush。
function flushPendingSpread(){
  if(!S||!S._spreadPending)return false;
  S._spreadPending=false; // 先清标记，避免 spread → setArtSource → computeCore 再次进入
  const done=typeof spreadSubjectsWithGaps==='function'?spreadSubjectsWithGaps(S):false;
  if(done&&typeof presetSizes==='function')presetSizes(); // 新画板尺寸变化后刷新底座默认尺寸
  return done;
}

// ===== 一张图多个设计：生成尺寸前拉开间距 =====
// 只平移每个设计的像素，不缩放、不改尺寸数值、不拆成多个 item / 画布。
// 孔、配件跟随所属设计一起平移；刀线在重算后自然跟随新位置。
// 采用「行 / 列槽位」排布：同一行共用基线、同一列共用竖线，视觉上整齐。
function subjectCardsOf(it){
  // 钥匙扣用「设计级」识别：小设计不并入大设计、点接触的对称设计不拆开 —— 拉开间距与加孔一致。
  const pc=isKeyringItem(it)?keyringSubjectPartsOf(it):withItem(it,()=>personComps(it.srcMaskData));
  if(!pc||!pc.comps||pc.comps.length<2)return null;
  const {comps,labels}=pc,W=it.pW,H=it.pcH;
  const off=withItem(it,()=>px(+(($('offset')||{}).value)||0));
  const cards=comps.map(c=>({
    id:c.id,
    x0:Math.max(0,Math.round(c.minX-off-2)),y0:Math.max(0,Math.round(c.minY-off-2)),
    x1:Math.min(W-1,Math.round(c.maxX+off+2)),y1:Math.min(H-1,Math.round(c.maxY+off+2)),
  }));
  // 把不属于大块的小碎片（高光、装饰、悬空笔画）归给最近的主体，保证像素不丢。
  const bigIds=new Set(cards.map(c=>c.id)),lbb=new Map();
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const l=labels[y*W+x];if(!l||bigIds.has(l))continue;
    let b=lbb.get(l);if(!b){b={minX:x,minY:y,maxX:x,maxY:y};lbb.set(l,b);}
    else{if(x<b.minX)b.minX=x;if(x>b.maxX)b.maxX=x;if(y<b.minY)b.minY=y;if(y>b.maxY)b.maxY=y;}
  }
  const own=new Map(cards.map(c=>[c.id,new Set([c.id])]));
  for(const [l,b] of lbb){
    const cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;
    let best=cards[0],bd=1e18;
    for(const c of cards){
      const dx=Math.max(c.x0-cx,0,cx-c.x1),dy=Math.max(c.y0-cy,0,cy-c.y1);
      const d=dx*dx+dy*dy;if(d<bd){bd=d;best=c;}
    }
    own.get(best.id).add(l);
    best.x0=Math.min(best.x0,Math.round(b.minX));best.x1=Math.max(best.x1,Math.round(b.maxX));
    best.y0=Math.min(best.y0,Math.round(b.minY));best.y1=Math.max(best.y1,Math.round(b.maxY));
  }
  return {cards,labels,own};
}
// 按纵向重叠聚类成行；行内按 x 排序。返回每个主体的目标平移量（画板 px）。
function planSubjectSpacing(it,info,gapX,gapY){
  const cards=info.cards.slice().sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1));
  const rows=[];
  for(const c of cards){
    const cy=(c.y0+c.y1)/2,ch=c.y1-c.y0;
    let row=rows.find(r=>Math.abs(cy-r.cy)<Math.max(ch,r.ch)*0.55);
    if(!row){row={cards:[],cy,ch:0};rows.push(row);}
    row.cards.push(c);
    row.cy=(row.cy*(row.cards.length-1)+cy)/row.cards.length;
    row.ch=Math.max(row.ch,ch);
  }
  rows.forEach(r=>r.cards.sort((a,b)=>a.x0-b.x0));
  const cols=Math.max.apply(null,rows.map(r=>r.cards.length));
  const colW=[],rowH=[];
  for(let i=0;i<cols;i++)colW[i]=Math.max.apply(null,rows.map(r=>r.cards[i]?r.cards[i].x1-r.cards[i].x0:0));
  rows.forEach((r,i)=>{rowH[i]=Math.max.apply(null,r.cards.map(c=>c.y1-c.y0));});
  const colX=[],rowY=[];let x=0,y=0;
  for(let i=0;i<cols;i++){colX[i]=x;x+=colW[i]+gapX;}
  rows.forEach((r,i)=>{rowY[i]=y;y+=rowH[i]+gapY;});
  rows.forEach((r,i)=>r.cards.forEach((c,j)=>{
    c.dx=Math.round(colX[j]+(colW[j]-(c.x1-c.x0))/2-(c.x0-it.xImg));
    c.dy=Math.round(rowY[i]+(rowH[i]-(c.y1-c.y0))/2-(c.y0-it.yImg));
  }));
  return {cards,rows,newW:Math.max(1,Math.ceil(x-gapX)),newH:Math.max(1,Math.ceil(y-gapY))};
}
// 孔/配件归属：挂环圆心在设计上方，不能只用「点落在框内」判断；
// 先看 x 是否落在设计宽度内（多设计横向排列时最可靠），再看纵向最近，最后退回外框距离。
function cardOwnerOf(cards,p){
  const inX=cards.filter(c=>p.x>=c.x0-2&&p.x<=c.x1+2);
  const nearY=list=>{let best=null,bd=1e18;
    for(const c of list){const d=Math.abs(p.y-(c.y0+c.y1)/2);if(d<bd){bd=d;best=c;}}
    return best;};
  if(inX.length)return nearY(inX);
  let best=null,bd=1e18;
  for(const c of cards){
    const dx=Math.max(c.x0-p.x,0,p.x-c.x1),dy=Math.max(c.y0-p.y,0,p.y-c.y1);
    const d=dx*dx+dy*dy;if(d<bd){bd=d;best=c;}
  }
  return best;
}
function spreadSubjectsWithGaps(it){
  if(!it||!it.img||!it.srcMaskData||!PER_SUBJECT_TYPES[it.type])return false;
  if(it._spreadLayout)return false;                 // 同一张图只拉一次，重复点生成不会越拉越远
  const info=withItem(it,()=>subjectCardsOf(it));
  if(!info||info.cards.length<2)return false;
  const pm=it.pxmm||300/25.4;
  const gap=withItem(it,()=>Math.max(px(10),Math.round(72/Math.max(0.25,it.scale||1))));
  const plan=withItem(it,()=>planSubjectSpacing(it,info,gap,gap));
  const {cards,newW,newH}=plan,W=it.pW,H=it.pcH;
  const srcC=document.createElement('canvas');srcC.width=W;srcC.height=H;
  const sg=srcC.getContext('2d');sg.drawImage(it.img,it.xImg,it.yImg,it.W,it.H);
  const sd=sg.getImageData(0,0,W,H).data;
  const out=document.createElement('canvas');out.width=newW;out.height=newH;
  const og=out.getContext('2d'),od=og.createImageData(newW,newH),dd=od.data;
  const inside=(x,y,c,m)=>x>=c.x0-m&&x<=c.x1+m&&y>=c.y0-m&&y<=c.y1+m;
  for(const c of cards){
    const mine=info.own.get(c.id)||new Set([c.id]);
    for(let y=c.y0;y<=c.y1;y++)for(let x=c.x0;x<=c.x1;x++){
      const lab=info.labels[y*W+x];
      // 掩码内的像素按归属复制；掩码外但落在本主体框里的近白细节也带上。
      // 落在其它主体框里的像素一律跳过，避免相邻设计互相污染。
      if(lab&&!mine.has(lab))continue;
      if(!lab&&cards.some(q=>q!==c&&inside(x,y,q,0)))continue;
      const tx=Math.round(x-it.xImg+c.dx),ty=Math.round(y-it.yImg+c.dy);
      if(tx<0||ty<0||tx>=newW||ty>=newH)continue;
      const si=(y*W+x)*4,di=(ty*newW+tx)*4;
      dd[di]=sd[si];dd[di+1]=sd[si+1];dd[di+2]=sd[si+2];dd[di+3]=sd[si+3];
    }
  }
  og.putImageData(od,0,0);
  withItem(it,()=>{
    const owner=px=>cardOwnerOf(cards,px);
    for(const h of it.holeList||[]){
      const c=owner({x:it.xImg+px(h.x||0),y:it.yImg+px(h.y||0)});
      if(c){h.x=Math.round(((h.x||0)+c.dx/pm)*1000)/1000;h.y=Math.round(((h.y||0)+c.dy/pm)*1000)/1000;}
    }
    for(const a of it.accessories||[]){
      const c=owner({x:it.xImg+px(+a.xMm||0),y:it.yImg+px(+a.yMm||0)});
      if(c){a.xMm=Math.round(((+a.xMm||0)+c.dx/pm)*10)/10;a.yMm=Math.round(((+a.yMm||0)+c.dy/pm)*10)/10;}
    }
    if(it.customWhite){
      const wc=document.createElement('canvas');wc.width=newW;wc.height=newH;
      const wx=wc.getContext('2d');
      for(const c of cards)wx.drawImage(it.customWhite,(c.x0-it.xImg),(c.y0-it.yImg),c.x1-c.x0+1,c.y1-c.y0+1,
        (c.x0-it.xImg)+c.dx,(c.y0-it.yImg)+c.dy,c.x1-c.x0+1,c.y1-c.y0+1);
      it.customWhite=wc;it._cwCache=null;
    }
    const oldScale=it.sizeScale||1,oldRot=+it.rot||0;
    if(oldRot)it.rot=0; // 旋转已烤进新图，之后按未旋转处理
    setArtSource(out,newW,newH);
    if(Math.abs(oldScale-1)>0.001)applyPhysicalScale(oldScale);
    it._spreadLayout=true;it.viewFixed=null;it._tagLay=null;it._tagPlate=null;
    computeCore(true);
    if(oldRot&&typeof setRotUI==='function')setRotUI();
  });
  return true;
}
