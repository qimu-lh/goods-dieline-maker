// 导出完整性：导出画布必须装下所有产品、尺寸线与配件 —— 什么都不被裁掉
// 1) 标注开启时导出画布四周外扩；2) 预览 PNG 带标注且画板外内容由外扩区承载；
// 3) 配件计入设计区域（PSD/PDF Design 层不裁配件）；4) 合版画板自动装下标注与配件外伸。
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

function fullRect(W,H){ // 贴满画板的图形 → 标注必然画在画板外
  const c=NC.createCanvas(W,H),g=c.getContext('2d');
  g.fillStyle='#0a0';g.fillRect(0,0,W,H);return c;
}

(async()=>{
  w.project.product='acrylic';
  w.document.getElementById('dpi').value='300';
  w.setArtSource(fullRect(260,120),260,120);w.computeCore(true);

  // ---------- 1. 导出画布外扩 ----------
  w.S.sizeTag={on:false,manual:false,w:0,h:0};
  const cut0=w.layerCanvas('cut');
  ok(cut0.width===w.S.pW&&cut0.height===w.S.pH,'标注关闭：导出画布 = 画板');
  w.generateAllSizes();await sleep(120);
  const E=w.tagCanvasMargin();
  ok(E>0,'标注开启：外扩量已计算 ('+E+' px)');
  const cut1=w.layerCanvas('cut');
  ok(cut1.width===w.S.pW+2*E&&cut1.height===w.S.pH+2*E,'标注开启：导出画布 = 画板 + 四周外扩');
  const r=w.docRect();
  ok(r.x===-E&&r.y===-E,'画布原点外移 — 画板内容整体居中，刀线几何不变');

  // ---------- 2. 预览 PNG 带标注，画板外内容不被裁 ----------
  const pv=w.previewWithTags();
  ok(pv.width===w.S.pW+2*E&&pv.height===w.S.pH+2*E,'预览 PNG 画布外扩');
  const g=pv.getContext('2d'),im=g.getImageData(0,0,pv.width,pv.height),d=im.data;
  let outside=0,inside=0;
  for(let y=0;y<pv.height;y++)for(let x=0;x<pv.width;x++){
    if(d[(y*pv.width+x)*4+3]>10){(x<E||y<E||x>=pv.width-E||y>=pv.height-E)?outside++:inside++;}
  }
  ok(outside>0,'尺寸线/数值牌画在画板外并由外扩区承载（'+outside+' px），导出不再不完整');
  ok(inside>1000,'预览 PNG 同时包含产品内容');

  // ---------- 3. 配件计入设计区域 ----------
  w.S.sizeTag.on=false; // 排除标注外扩干扰
  const dr0=w.designRect();
  w.S.accessories=[{id:'U style::103',xMm:(w.S.pW+40)/w.S.pxmm,yMm:(w.S.pH+40)/w.S.pxmm}]; // 配件挂在画板外角
  const dr1=w.designRect();
  ok(dr1.w>dr0.w&&dr1.h>dr0.h,'配件伸出画板时 designRect 覆盖配件（'+dr0.w+'x'+dr0.h+' → '+dr1.w+'x'+dr1.h+'），PSD/PDF Design 层不裁配件');
  ok(dr1.x<=dr0.x&&dr1.y<=dr0.y,'designRect 向配件方向扩展');

  // 配件像素真的进了 Design 层，且位置不偏（原色绘制、不拉伸）
  const fakeAcc=NC.createCanvas(40,40),fg0=fakeAcc.getContext('2d');
  fg0.fillStyle='#ff0000';fg0.fillRect(0,0,40,40);
  fakeAcc.complete=true;fakeAcc.naturalWidth=40;fakeAcc.naturalHeight=40;
  const accImg0=w.accImage;w.accImage=()=>fakeAcc;
  const cxMm=(w.S.xImg+w.S.pW/2)/w.S.pxmm,cyMm=(w.S.yImg+w.S.pH/2)/w.S.pxmm;
  w.S.accessories=[{id:'U style::103',xMm:cxMm,yMm:cyMm}];
  const dc=w.layerCanvas('design'),dg=dc.getContext('2d'),dd=dg.getImageData(0,0,dc.width,dc.height).data;
  // 配件中心在画布上的位置（画布原点 = 画板 - 标注外扩）
  const pcx=w.S.xImg+w.S.pW/2-w.docRect().x,pcy=w.S.yImg+w.S.pH/2-w.docRect().y;
  const px0=Math.round((pcy*dc.width+pcx)*4);
  ok(dd[px0]>200&&dd[px0+1]<60&&dd[px0+2]<60,'配件像素进入 Design 导出层，位置落在拖放点（原色）');
  w.accImage=accImg0;
  w.S.accessories=[];

  // 配件伸到画板外很远时：导出画布随之扩大，配件不会被画布边缘裁掉
  w.S.sizeTag.on=false;
  const farMm={id:'U style::103',xMm:(w.S.pW+160)/w.S.pxmm,yMm:w.S.pH/(2*w.S.pxmm)};
  w.S.accessories=[farMm];
  const R2=w.docRect();
  const bs=w.accBaseSize(farMm.id),kk=w.S.sizeScale||1;
  const accRight=w.S.xImg+(farMm.xMm+bs.w*kk/2)*w.S.pxmm;
  ok(R2.x+R2.w>=Math.floor(accRight)-1,'配件伸出画板外：导出画布自动扩大装下配件（右边界 '+(R2.x+R2.w)+' ≥ '+Math.floor(accRight)+'）');
  w.S.accessories=[];
  w.S.sizeTag.on=true;

  // ---------- 4. 合版画板自动装下所有产品 + 标注 + 配件 ----------
  const it2=w.addItem('P2');w.setActiveItem(1);
  w.setArtSource(fullRect(200,200),200,200);w.computeCore(true);
  w.setActiveItem(0);w.generateAllSizes();await sleep(120);
  w.setBoardView(true);
  const B=w.boardSize(),its=w.itemsWithImg();
  const i1=its[1];
  const fits=its.every(it=>{
    const m=it.sizeTag&&it.sizeTag.on?E:0;
    return it.placement.x>=0&&it.placement.y>=0
      &&it.placement.x+it.pW+m<=B.w&&it.placement.y+it.pH+m<=B.h;
  });
  ok(fits,'画板装下所有产品及其标注外扩（画板 '+B.w+'x'+B.h+' px）');
  ok(w.boardOverflow().length===0,'没有产品超出画板（无 ⚠ 警告）');
  const B0w=B.w;
  i1.accessories=[{id:'U style::103',xMm:(i1.pW+30)/i1.pxmm,yMm:i1.pH/(2*i1.pxmm)}]; // 配件伸出产品右缘
  const B1=w.autoLayout();
  ok(B1.w>B0w,'配件伸出画板边缘时画板自动加宽（'+B0w+' → '+B1.w+'）');
  ok(w.boardOverflow().length===0,'加宽后配件也在画板内');
  i1.accessories=[];w.autoLayout();

  // ---------- 5. 合版 PSD：画布外扩 + 标注图层在画布内 ----------
  const M=w.boardTagMargin();
  ok(M>=E,'合版外扩量 = 各产品标注外扩的最大值');
  const bag=[];w.pushBoardTagLayers(bag,M);
  ok(bag.every(l=>l.left>=0&&l.top>=0),'外扩后标注图层 left/top 落在画布内（left='+bag.map(l=>l.left).join(',')+'）');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
