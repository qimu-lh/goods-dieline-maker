// 多主体尺寸标注排版：不重叠、不遮挡、偏移统一、画布与主体不动
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};

const art=(W,H,fn)=>{const c=NC.createCanvas(W,H),g=c.getContext('2d');g.fillStyle='#0a7';fn(g);return c;};
const gridArt=(cols,rows,W,H,spread)=>art(W,H,g=>{
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const cx=W*(c+0.5)/cols, cy=H*(r+0.5)/rows, rx=W/cols*0.30*spread, ry=H/rows*0.28*spread;
    g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.fill();
  }
});
// 关掉标注渲染一次，拿到「只有产品」的像素，用于判断遮挡
const productPixels=()=>{
  $('sizeTags').checked=false;w.render();$('sizeTags').checked=true;
  const el=$('view'),Wv=el.width,Hv=el.height,d=el.getContext('2d').getImageData(0,0,Wv,Hv).data;
  const kind=(x,y)=>{x=Math.round(x);y=Math.round(y);
    if(x<0||y<0||x>=Wv||y>=Hv)return 0;
    const i=(y*Wv+x)*4,R=d[i],G=d[i+1],B=d[i+2];
    if(G>110&&R<120)return 2;                    // 图形本体
    if(R>190&&B>90&&G<150)return 1;              // 刀线（含抗锯齿）
    return 0;};
  return {W:Wv,H:Hv,kind,
    countIn(r){let art2=0,cut=0,tot=0;
      for(let y=Math.max(0,Math.round(r.y0));y<Math.min(Hv,Math.round(r.y1));y++)
        for(let x=Math.max(0,Math.round(r.x0));x<Math.min(Wv,Math.round(r.x1));x++){
          tot++;const k=kind(x,y);if(k===2)art2++;else if(k===1)cut++;
        }
      return {art:art2,cut,tot};}};
};
const capture=()=>{
  const labels=[],lines=[];
  let cur=null;
  const stub=new Proxy({},{get:(o,k)=>{
    if(typeof k==='symbol')return undefined;
    if(k==='measureText')return t=>({width:String(t).length*6.2});
    if(k==='canvas')return {width:$('view').width,height:$('view').height};
    return (...a)=>{
      if(k==='moveTo')cur=a;
      else if(k==='lineTo'){if(cur)lines.push({a:cur,b:a});cur=a;}
    };
  }});
  const orig=w.sizeTagLabel;
  w.sizeTagLabel=function(ctx,text,cx,cy,vertical){labels.push({text,cx,cy,vertical});return orig.apply(this,arguments);};
  w.drawSizeTag(stub,w.S.scale,w.S.viewOffX||0,w.S.viewOffY||0);
  w.sizeTagLabel=orig;
  return {labels,lines};
};

(async()=>{
  // ---------- 1. 密集多主体：9 个设计，标注不重叠、不遮挡 ----------
  {
    const W=1000,H=720;
    $('dpi').value='300';w.S.type='acrylic';w.applyType();
    w.setArtSource(gridArt(3,3,W,H,1),W,H);w.computeCore(true);w.fitAndRender();
    const partsBefore=JSON.stringify(w.sizePartsOf(w.S));
    const cw=$('view').width,ch=$('view').height;
    w.generateAllSizes();w.renderItemBar();w.render();
    const cw2=$('view').width,ch2=$('view').height;
    const pb=JSON.parse(partsBefore),pa=w.S.sizeTag.parts;
    ok(pa.length===pb.length&&pa.every((p,i)=>Math.abs((p.x1-p.x0)-(pb[i].x1-pb[i].x0))<2&&Math.abs((p.y1-p.y0)-(pb[i].y1-pb[i].y0))<2),
      '拉开间距不改变任何主体的真实宽高');
    const minGap=(arr,ax)=>{
      const v=arr.map(p=>ax==='x'?[p.x0,p.x1]:[p.y0,p.y1]);
      let best=Infinity;
      for(let i=0;i<v.length;i++)for(let j=0;j<v.length;j++){
        const g=v[j][0]-v[i][1];if(g>0)best=Math.min(best,g);
      }
      return best;
    };
    const gapX0=minGap(pb,'x'),gapX1=minGap(pa,'x'),gapY0=minGap(pb,'y'),gapY1=minGap(pa,'y');
    ok(gapX1>gapX0&&gapY1>gapY0&&gapX1>=80&&gapY1>=80,
      '横向与纵向空隙都增大（'+Math.round(gapX0)+'→'+Math.round(gapX1)+' / '+Math.round(gapY0)+'→'+Math.round(gapY1)+'px）');
    w.render();w.render();
    ok($('view').width===cw2&&$('view').height===ch2,'重复渲染不改画布范围（'+cw2+'×'+ch2+'）');

    const px=productPixels();
    const {labels}=capture();
    ok(labels.length===18,'9 个设计各画宽/高两组标注（18 个数值牌）');
    const vg=$('view').getContext('2d');
    vg.save();vg.font='600 11px system-ui, -apple-system, sans-serif';
    const rects=labels.map(l=>{const tw=vg.measureText(l.text).width+10;
      return {text:l.text,vert:l.vertical,
        x0:l.cx-(l.vertical?9:tw/2),x1:l.cx+(l.vertical?9:tw/2),
        y0:l.cy-(l.vertical?tw/2:9),y1:l.cy+(l.vertical?tw/2:9)};});
    vg.restore();
    let pair=null;
    for(let i=0;i<rects.length&&!pair;i++)for(let j=i+1;j<rects.length;j++){
      const a=rects[i],b=rects[j];
      if(a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0){pair=[a.text,b.text];break;}
    }
    ok(!pair,'标注牌彼此不重叠'+(pair?'（'+pair.join(' / ')+'）':''));

    const hits=rects.map(r=>Object.assign({text:r.text},px.countIn(r)));
    const overArt=hits.filter(h=>h.art>0).map(h=>h.text);
    ok(!overArt.length,'标注牌不遮挡任何产品图形'+(overArt.length?'（'+overArt.join(' ')+'）':''));
    const badCut=hits.filter(h=>h.cut>h.tot*0.12).map(h=>h.text+':'+h.cut);
    ok(!badCut.length,'标注牌最多只擦到刀线边缘，不会压住整条线'+(badCut.length?'（'+badCut.join(' ')+'）':''));

    // 尺寸线：逐段采样，不许穿过产品图形（端点刻度与引出线起点天然压在产品边上，按长度/起点跳过）
    const {lines}=capture();
    let cross=0;
    for(const {a,b} of lines){
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(len<=10)continue;                       // 端点刻度短线
      const n=Math.max(1,Math.ceil(len/2));
      for(let k=0;k<=n;k++){
        const t=k/n;if(t*len<4||t*len>len-4)continue; // 跳过贴着主体边缘的起止点
        if(px.kind(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)===2){cross++;break;}
      }
    }
    ok(cross===0,'尺寸线 / 引出线不穿过任何产品（'+cross+' 条越界）');
    ok(rects.every(r=>r.x0>=0&&r.y0>=0&&r.x1<=$('view').width&&r.y1<=$('view').height),'标注完整落在画布内');
  }

  // ---------- 2. 宽松多主体：偏移距离、行/列对齐必须一致 ----------
  {
    const w2=boot(process.argv[2]).w;
    const $2=id=>w2.document.getElementById(id);
    $2('dpi').value='300';w2.S.type='acrylic';w2.applyType();
    w2.setArtSource(gridArt(2,2,900,900,0.55),900,900);
    w2.computeCore(true);w2.fitAndRender();w2.generateAllSizes();w2.render();
    const sc=w2.S.scale,ox=w2.S.viewOffX||0,oy=w2.S.viewOffY||0;
    const parts=w2.S.sizeTag.parts||[];
    const boxes=parts.map(p=>({x0:ox+p.x0*sc,y0:oy+p.y0*sc,x1:ox+p.x1*sc,y1:oy+p.y1*sc}));
    const labels=[],orig=w2.sizeTagLabel;
    w2.sizeTagLabel=function(ctx,text,cx,cy,vertical){labels.push({text,cx,cy,vertical});return orig.apply(this,arguments);};
    w2.render();w2.sizeTagLabel=orig;
    const widths=labels.filter(l=>!l.vertical),heights=labels.filter(l=>l.vertical);
    ok(widths.length===4&&heights.length===4,'4 个设计各 4 个宽标 + 4 个高标');
    ok(widths.every(l=>boxes.some(q=>l.cy>q.y1-1&&Math.abs(l.cx-(q.x0+q.x1)/2)<40)),'宽标都在主体正下方居中');
    ok(heights.every(l=>boxes.some(q=>l.cx>q.x1-1&&Math.abs(l.cy-(q.y0+q.y1)/2)<40)),'高标都在主体右侧居中');
    const wOff=widths.map(l=>{
      const c=boxes.filter(q=>l.cx>=q.x0-2&&l.cx<=q.x1+2&&l.cy>q.y1-1).sort((a,b)=>b.y1-a.y1)[0];
      return c?l.cy-c.y1:NaN;});
    ok(wOff.every(v=>isFinite(v))&&Math.max(...wOff)-Math.min(...wOff)<0.6,
      '宽标统一贴在主体下方同一偏移（'+wOff.map(v=>v.toFixed(1)).join('/')+'px）');
    const hOff=heights.map(l=>{
      const c=boxes.filter(q=>l.cy>=q.y0-2&&l.cy<=q.y1+2&&l.cx>q.x1-1).sort((a,b)=>b.x1-a.x1)[0];
      return c?l.cx-c.x1:NaN;});
    ok(hOff.every(v=>isFinite(v))&&Math.max(...hOff)-Math.min(...hOff)<0.6,
      '高标统一贴在主体右侧同一偏移（'+hOff.map(v=>v.toFixed(1)).join('/')+'px）');
    const rowY=[...new Set(widths.map(l=>Math.round(l.cy)))];
    ok(rowY.length===2,'同一行的宽标共用一条基线（'+rowY.join('/')+'）');
    const colX=[...new Set(heights.map(l=>Math.round(l.cx)))];
    ok(colX.length===2,'同一列的高标共用一条竖线（'+colX.join('/')+'）');
  }

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
