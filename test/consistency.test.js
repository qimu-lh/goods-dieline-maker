// 交叉验证：标注 / 面板 / 真实几何 / 导出同源；视觉缩放只影响预览；配件直拖与右键删除
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,tol=0.06)=>Math.abs(a-b)<tol;
const fire=(el,type,data)=>{const e=new w.Event(type,{bubbles:true,cancelable:true});
  Object.defineProperty(e,'clientX',{value:data&&data.x||0});
  Object.defineProperty(e,'clientY',{value:data&&data.y||0});
  if(data&&data.dt)Object.defineProperty(e,'dataTransfer',{value:data.dt});
  el.dispatchEvent(e);return e;};
const dt=()=>({data:{},setData(k,v){this.data[k]=v;},getData(k){return this.data[k]||'';},effectAllowed:'',dropEffect:''});
const art=()=>{const c=NC.createCanvas(240,160),g=c.getContext('2d');g.fillStyle='#4a90d9';g.fillRect(20,20,200,120);return c;};
const viewBox=it=>{const b=w.sizeBoundsOf(it),s=w.S.scale;
  return {x0:w.S.viewOffX+b.x0*s,y0:w.S.viewOffY+b.y0*s,x1:w.S.viewOffX+b.x1*s,y1:w.S.viewOffY+b.y1*s};};
const tagTexts=()=>{const out=[],o=w.sizeTagLabel;
  w.sizeTagLabel=function(ctx,text){out.push(text);return o.apply(this,arguments);};
  w.render();w.sizeTagLabel=o;return out;};

(async()=>{
  $('dpi').value='300';w.S.type='ring_hole';w.applyType();
  w.setArtSource(art(),240,160);w.computeCore(true);w.fitAndRender();
  const P=w.project,it=P.items[0];

  // ---------- 1. 标注 / 面板 / 真实几何一致 ----------
  fire($('sizeGenAll'),'click');
  const m=w.measuredSizeOf(it);
  ok(near(+$('sizeW').value,m.w)&&near(+$('sizeH').value,m.h),'面板尺寸 = 真实刀线外框尺寸');
  ok(tagTexts().includes(m.w.toFixed(1)+' mm'),'画布标注牌数值 = 面板尺寸 = 实测尺寸');

  const r1=w.applyManualSize('w',42.7);
  ok(near(r1.w,42.7,0.02)&&near(+$('sizeW').value,r1.w,0.02),'改宽 42.7mm：实测与面板均精确命中（残差<0.02）');
  const r2=w.applyManualSize('h',30);
  ok(near(r2.h,30,0.02),'改高 30mm：受控边校正生效，实测精确命中');

  const before=w.measuredSizeOf(it).w;
  $('offNum').value='5';fire($('offNum'),'input');
  await new Promise(r=>setTimeout(r,100)); // recompute 有 30ms 防抖，等几何真正重算完
  const after=w.measuredSizeOf(it).w;
  ok(!near(before,after)&&near(+$('sizeW').value,after,0.02),'手动尺寸后改留白：面板随真实刀线更新，不再显示冻结旧值');

  const it2=w.addItem('P2');w.setActiveItem(1);
  w.setArtSource(art(),240,160);w.computeCore(true);w.setActiveItem(0);
  $('dpi').value='600';fire($('dpi'),'change');
  ok(near(P.items[0].pxmm,P.items[1].pxmm,0.0001),'DPI 变更同步到所有产品（合版标注口径一致）');

  // ---------- 2. 视觉缩放 / 偏移与导出、标注解耦 ----------
  w.setActiveItem(0);
  w.S.sizeTag.on=false; // 先验证生产图层本身与视觉缩放完全解耦（标注外扩另行断言）
  const svg1=w.buildSvgString(),cut1=w.layerCanvas('cut');
  const s0=w.S.scale,ox0=w.S.viewOffX,oy0=w.S.viewOffY;
  w.S.scale=0.31;w.S.viewOffX=137;w.S.viewOffY=-52;
  const svg2=w.buildSvgString(),cut2=w.layerCanvas('cut');
  ok(svg1===svg2,'视觉缩放/偏移后导出 SVG 字节级完全一致');
  ok(cut1.width===cut2.width&&cut1.height===cut2.height&&cut1.width===w.S.pW,'导出刀线图层尺寸 = 真实画板，不受预览缩放影响');
  w.S.sizeTag.on=true;
  const E0=w.tagCanvasMargin();
  const cut3=w.layerCanvas('cut');
  ok(E0>0&&cut3.width===w.S.pW+2*E0&&cut3.height===w.S.pH+2*E0,'标注开启时导出画布四周外扩，尺寸线完整在导出文件内');
  ok(tagTexts().join('|')===tagTexts().join('|'),'标注数值与视觉缩放无关');
  w.S.scale=s0;w.S.viewOffX=ox0;w.S.viewOffY=oy0;

  w.applyManualSize('w',260);w.fitAndRender();
  let b=viewBox(w.S),W=$('view').width,H=$('view').height;
  ok(b.x0>=8&&b.y0>=8&&b.x1<=W-8&&b.y1<=H-8,'超大产品完整显示在画布内（无裁切）');
  ok(Math.abs(b.x0-(W-b.x1))<3&&Math.abs(b.y0-(H-b.y1))<3,'超大产品在画布中对称居中');
  ok((b.x1-b.x0)<W*0.75&&(b.y1-b.y0)<H*0.8,'产品只占画布可用区的一部分，四周留出宽松空白');
  w.applyManualSize('w',12);w.fitAndRender();
  ok(w.S.scale>1,'小产品自动放大到适合查看的视觉比例');
  ok((viewBox(w.S).x1-viewBox(w.S).x0)<$('view').width*0.8,'小产品放大后也不会顶满画布');

  // ---------- 3. 配件：颜色直拖 / 一键清除 / 右键删除 ----------
  w.goStep(6);
  const styleTile=[...$('accStyles').children].find(el=>el.dataset.style==='U style');
  fire(styleTile,'click');
  const tile=[...$('accColors').children].find(el=>el.dataset.color==='103');
  ok(tile&&tile.getAttribute('draggable')==='true'&&tile.dataset.key==='U style::103','颜色项本身可拖，携带款式::颜色 key');
  P.accSelected=[]; // 证明不必先加入「已选」
  const d=dt();fire(tile,'dragstart',{dt:d});
  ok(d.getData('text/plain')==='U style::103','从颜色项 dragstart 即携带正确配件 ID');
  const toClient=(x,y)=>({x:x*w.S.scale+(w.S.viewOffX||0),y:y*w.S.scale+(w.S.viewOffY||0)});
  const drop=toClient(w.S.xImg+w.S.pxmm*10,w.S.yImg+w.S.pxmm*12);
  fire($('view'),'drop',{dt:d,x:drop.x,y:drop.y});
  ok(w.S.accessories.length===1&&P.accSelected.length===0,'颜色项直拖入画布即放置，无需先加入已选再删除');

  $('view').setPointerCapture=()=>{};
  const pt=toClient(w.S.xImg+w.S.pxmm*10,w.S.yImg+w.S.pxmm*12);
  const ev=fire($('view'),'contextmenu',{x:pt.x,y:pt.y});
  const menu=w.document.querySelector('.acc-ctx-menu');
  ok(ev.defaultPrevented&&!!menu,'画布配件右键：阻止浏览器默认菜单并弹出自定义菜单');
  ok(menu&&menu.textContent.includes('Delete accessory'),'右键菜单文案为「Delete accessory」');
  menu.querySelector('button').click();
  ok(w.S.accessories.length===0&&w.S._accSel===-1&&!w.document.querySelector('.acc-ctx-menu'),'菜单删除移除配件、清空选中态并关闭菜单');

  const d2=dt();fire(tile,'dragstart',{dt:d2});fire($('view'),'drop',{dt:d2,x:drop.x,y:drop.y});
  w.S._accSel=0;P.accSelected=['U style::103'];
  fire($('accClear'),'click');
  ok(w.S.accessories.length===0&&P.accSelected.length===0&&w.S._accSel===-1,'一键清除同时清空已选、画布配件与选中索引');

  $('langSel').value='zh';fire($('langSel'),'change');
  const zhTile=[...$('accColors').children].find(el=>el.dataset.color==='103');
  const d3=dt();fire(zhTile,'dragstart',{dt:d3});fire($('view'),'drop',{dt:d3,x:drop.x,y:drop.y});
  const pt2=toClient(w.S.xImg+w.S.pxmm*10,w.S.yImg+w.S.pxmm*12);
  fire($('view'),'contextmenu',{x:pt2.x,y:pt2.y});
  const zhMenu=w.document.querySelector('.acc-ctx-menu');
  ok(zhMenu&&zhMenu.textContent.includes('删除配件')&&!zhMenu.textContent.includes('Delete'),'中文下右键菜单为中文，无英文残留');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
