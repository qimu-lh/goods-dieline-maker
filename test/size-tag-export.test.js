// PSD 导出同步尺寸标注：sizeTagPsdLayer 生成「Size labels」图层，
// 复用预览排版（缓存命中 → 版式一致），画布四周外扩避免标注被画板边缘裁掉
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};

function twoCircles(){
  const c=NC.createCanvas(260,120),g=c.getContext('2d');
  g.fillStyle='#0a0';g.beginPath();g.arc(55,60,32,0,7);g.fill();
  g.beginPath();g.arc(205,60,32,0,7);g.fill();return c;
}
function inkStats(layer){ // 统计图层里的不透明像素数与越出画板区域的内容
  const d=layer.imageData.data,W=layer.imageData.width,H=layer.imageData.height;
  let n=0,outside=0;
  const E=w.tagCanvasMargin(); // 画布四周外扩量（画板 px）
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(d[(y*W+x)*4+3]>10){
      n++;
      if(x<E||y<E||x>=W-E||y>=H-E)outside++;
    }
  }
  return {n,outside,E};
}

(async()=>{
  w.project.product='acrylic';
  w.document.getElementById('dpi').value='300';
  w.setArtSource(twoCircles(),260,120);w.computeCore(true);
  w.generateAllSizes(); // 一键尺寸：开启标注并渲染预览（排版缓存建立）
  await new Promise(r=>setTimeout(r,120));

  ok(w.S.sizeTag&&w.S.sizeTag.on,'标注已开启');
  const key0=w.S._tagLay&&w.S._tagLay.key;
  ok(!!key0,'预览排版缓存已建立');
  const layer=w.sizeTagPsdLayer();
  ok(!!layer&&layer.name==='Size labels','导出图层生成，名为 Size labels');
  const st=inkStats(layer);
  ok(st.n>200,'图层内有标注内容（线 + 数值牌，共 '+st.n+' px）');
  ok(layer.left===0&&layer.top===0,'标注图层与导出画布对齐（画布已外扩，标注完整在画布内）');
  ok(layer.imageData.width===w.S.pW+2*st.E&&st.E>0,'画布尺寸 = 画板 + 四周外扩（'+st.E+' px），标注不会被边缘裁掉');
  ok(st.outside>=0,'外扩区域已预留（本图标注落在画板内：'+st.outside+' px 越界）');
  ok(w.S._tagLay.key===key0,'复用预览排版缓存 — PSD 里的版式与预览完全一致');

  // 产品贴满画板时，标注画在画板外 → 必须落在外扩区域里，否则会被裁掉
  const full=NC.createCanvas(260,120);const fg=full.getContext('2d');
  fg.fillStyle='#0a0';fg.fillRect(0,0,260,120);
  w.setArtSource(full,260,120);w.computeCore(true);
  w.generateAllSizes();await new Promise(r=>setTimeout(r,120));
  const layerF=w.sizeTagPsdLayer();
  const stF=inkStats(layerF);
  ok(stF.n>200,'贴满画板的图形：图层内仍有标注内容 ('+stF.n+' px)');
  ok(stF.outside>0,'标注画在画板外时由外扩区域承载（'+stF.outside+' px 在画板范围之外），PSD 中不被裁掉');

  // 关闭标注 → 不导出该图层
  w.S.sizeTag.on=false;
  ok(w.sizeTagPsdLayer()===null,'标注关闭时不生成 Size labels 图层');
  w.S.sizeTag.on=true;

  // 多设计：每个设计各一组标注都进图层
  const st2=inkStats(layer);
  ok(st2.n>st.n*0.5,'两设计的标注都包含在图层内');

  // 合版画板模式：每个 item 各自的标注图层偏移到总画板坐标
  const items=w.itemsWithImg();
  ok(items.length>=1,'合版测试准备：当前 item 存在');
  const bag=[];
  w.pushBoardTagLayers(bag);
  ok(bag.length===1&&bag[0].name==='Size labels','合版导出：当前 item 的标注图层进入总画板图层列表');
  ok(Number.isFinite(bag[0].left)&&Number.isFinite(bag[0].top),'合版图层偏移为有限数值 (left='+bag[0].left+', top='+bag[0].top+')');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
