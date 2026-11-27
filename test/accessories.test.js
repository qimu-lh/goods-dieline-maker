const fs=require('fs'),path=require('path');
const {boot}=require('./harness');
let fails=0;
const ok=(c,m)=>{if(!c){fails++;console.log('FAIL '+m);}else console.log('PASS '+m);};
const lib=fs.readFileSync(path.join(__dirname,'..','src','js','15b-accessory-library.js'),'utf8');
const ST=JSON.parse(lib.match(/const ACC_STYLES=(\[[\s\S]*\]);/)[1]);

(async()=>{
  const {w,NC}=boot();
  const P=w.project,$=id=>w.document.getElementById(id);
  const fire=(el,type,data)=>{
    const e=new w.Event(type,{bubbles:true,cancelable:true});
    Object.defineProperty(e,'clientX',{value:data&&data.x||0});
    Object.defineProperty(e,'clientY',{value:data&&data.y||0});
    if(data&&data.dt)Object.defineProperty(e,'dataTransfer',{value:data.dt});
    el.dispatchEvent(e);return e;
  };
  const dt=()=>({data:{},setData(k,v){this.data[k]=v;},getData(k){return this.data[k]||'';},effectAllowed:'',dropEffect:''});

  ok(ST.length===16,'配件库共 16 个款式');
  ok(ST.reduce((n,s)=>n+s.colors.length,0)===126,'共 126 个颜色配件');
  ok(ST.every(s=>s.icon&&s.colors.every(c=>c.src.indexOf('assets/accessories/')===0&&c.pxW>0&&c.pxH>0)),'所有款式图标/颜色图均来自 accessory-photos 且带原始像素比例');

  const c=NC.createCanvas(300,220),g=c.getContext('2d');g.fillStyle='#fc0';g.fillRect(60,40,180,140);
  $('dpi').value='300';w.S.type='ring_hole';w.applyType();w.setArtSource(c,300,220);w.computeCore(true);w.fitAndRender();
  w.goStep(6);
  ok(P.ui.step===6&&$('accGroup').closest('.step-page').id==='step6','钥匙扣产品：配件面板在第 6 步显示');
  w.S.type='acrylic';w.applyType();w.refreshStepVisibility();
  ok(P.ui.step!==6&&w.stepHidden(6),'非钥匙扣产品：第 6 步配件被隐藏并自动跳走');
  w.S.type='ring_hole';w.applyType();w.goStep(6);
  ok($('accStyles').children.length===16,'款式区渲染 16 个款式卡片');
  ok(P.accPick.style===ST[0].id&&$('accColors').children.length===ST[0].colors.length,'默认选中第一个款式并列出其颜色');

  const styleTile=[...$('accStyles').children].find(el=>el.dataset.style==='U style');
  fire(styleTile,'click');
  ok(P.accPick.style==='U style'&&$('accColors').children.length===14,'选择 U style 后列出 14 个颜色');
  const red=[...$('accColors').children].find(el=>el.dataset.color==='103');
  fire(red,'click');
  ok(P.accSelected.length===1&&P.accSelected[0]==='U style::103','选到最后一个颜色后生成可拖拽配件卡片');
  ok($('accSelected').children.length===1&&$('accSelected').querySelector('[data-key]').getAttribute('draggable')==='true','已选配件卡片可拖拽');

  const im=NC.createCanvas(400,400);im.complete=true;im.naturalWidth=400;im.naturalHeight=400;
  w.accUseImage('assets/accessories/U style/Red/103_Red.jpg',im);
  const card=$('accSelected').querySelector('[data-key]'),d=dt();
  fire(card,'dragstart',{dt:d});
  ok(d.getData('text/plain')==='U style::103','拖拽携带款式与颜色 ID');
  const dropX=w.S.xImg+w.S.pxmm*10,dropY=w.S.yImg+w.S.pxmm*12;
  fire($('view'),'drop',{dt:d,x:dropX,y:dropY});
  ok(w.S.accessories.length===1&&w.S.accessories[0].model==='U style / Red','拖入后画布携带款式/颜色信息');
  ok(Math.abs(w.S.accessories[0].xMm-10)<0.2&&Math.abs(w.S.accessories[0].yMm-12)<0.2,'拖入位置换算为图像相对 mm');
  ok($('accPlacedCount').textContent==='1','画布配件列表计数正确');

  // 画布上继续拖动已放置的配件：命中、位移换算、松手收尾
  $('view').setPointerCapture=()=>{};
  const placed=w.S.accessories[0];
  const toClient=(x,y)=>({x:x*w.S.scale+(w.S.viewOffX||0),y:y*w.S.scale+(w.S.viewOffY||0)});
  const from=toClient(w.S.xImg+w.S.pxmm*placed.xMm,w.S.yImg+w.S.pxmm*placed.yMm);
  fire($('view'),'pointerdown',{x:from.x,y:from.y});
  ok(w.S.dragging==='accessory'&&w.S._accSel===0,'点击画布配件进入拖动状态并选中');
  fire($('view'),'pointermove',{x:from.x+w.S.pxmm*6*w.S.scale,y:from.y-w.S.pxmm*3*w.S.scale});
  ok(Math.abs(w.S.accessories[0].xMm-16)<0.2&&Math.abs(w.S.accessories[0].yMm-9)<0.2,'拖动按图像 mm 更新位置（+6mm / -3mm）');
  fire($('view'),'pointerup',{x:from.x+w.S.pxmm*6*w.S.scale,y:from.y-w.S.pxmm*3*w.S.scale});
  ok(!w.S.dragging&&!w.S.dragStart,'松手后退出拖动状态');

  const calls=[];const orig=NC.CanvasRenderingContext2D.prototype.drawImage;
  NC.CanvasRenderingContext2D.prototype.drawImage=function(...a){if(a[0]===im)calls.push(a);return orig.apply(this,a);};
  w.render();
  const draw=calls.find(a=>a.length===5);
  ok(!!draw,'草稿预览按原图画布绘制配件');
  ok(!!draw&&Math.abs(draw[3]/draw[4]-1)<0.01,'配件按图片原始宽高比绘制，未拉伸变形');
  calls.length=0;w.layerCanvas('design');
  ok(calls.some(a=>a.length===5),'设计导出图层带配件');
  calls.length=0;w.layerCanvas('cut');
  ok(!calls.some(a=>a.length===5),'刀线图层不带配件');
  NC.CanvasRenderingContext2D.prototype.drawImage=orig;

  const base=w.accBaseSize('U style::103');
  ok(Math.abs(base.w-24)<0.01&&Math.abs(base.h-24)<0.01,'默认使用占位最长边 24mm');
  P.accStyleSizes['U style']={longest:40,w:0,h:0};
  ok(Math.abs(w.accBaseSize('U style::103').w-40)<0.01,'尺寸参数可覆盖更新');
  P.accStyleSizes['U style']={longest:40,w:30,h:20};
  const fit=w.accBaseSize('U style::103');
  ok(Math.abs(fit.w/fit.h-1)<0.01&&fit.w<=30.01,'宽高同时填写时仍按原比例装入，不会变形');

  fire($('accClear'),'click');
  ok(w.S.accessories.length===0&&P.accSelected.length===0,'一键清空已选与画布配件');

  const css=fs.readFileSync(path.join(__dirname,'..','src','styles.css'),'utf8');
  ok(/\.acc-tile span\{[^}]*white-space:normal/.test(css)&&!/\.acc-tile span\{[^}]*text-overflow:ellipsis/.test(css),'款式/颜色名称改为自动换行，不再单行省略');
  ok(/\.acc-pick b\{[^}]*white-space:normal/.test(css)&&/\.acc-size-table \.row span\{[^}]*white-space:normal/.test(css),'已选卡片与尺寸表的长名称也可换行显示');

  $('langSel').value='zh';fire($('langSel'),'change');
  ok(w.t('Accessories Colour')==='配件颜色'&&w.t('Selected accessories')==='已选配件','中文字段已翻译');
  ok(w.t('acc:U style')==='U形扣'&&w.t('acc:White')==='白色','款式/颜色名有中文翻译，且与白墨 White 不冲突');
  ok($('accStyles').textContent.includes('苹果')&&$('accStyles').textContent.includes('U形扣'),'中文下款式卡片显示中文名称');
  ok($('accColors').textContent.includes('黑色')&&!$('accColors').textContent.includes('Black'),'中文下颜色卡片无英文残留');
  ok($('accSizeTable').textContent.includes('苹果')&&$('accSizeTable').querySelector('input[data-k=longest]').title==='最长边 mm','尺寸表的款式名与输入提示也是中文');
  $('langSel').value='en';fire($('langSel'),'change');
  ok($('accStyles').textContent.includes('U style')&&$('accColors').textContent.includes('Black')&&!w.document.getElementById('accStyles').textContent.includes('acc:'),'切回英文后显示英文源名，不显示翻译键');
  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
