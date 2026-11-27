// 画板排布 + 合版导出（第 3 步）
const fs=require('fs'),path=require('path'),os=require('os');
const {boot}=require('./harness');
const {w,NC,captured}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const cv=(draw,W,H)=>{const c=NC.createCanvas(W,H);draw(c.getContext('2d'));return c;};
const fire=(el,ev)=>el.dispatchEvent(new w.Event(ev,{bubbles:true}));

(async()=>{
  const P=w.project;
  $('dpi').value=300;
  // item 1：圆（亚克力，留白 3，开白墨）
  w.S.type='acrylic';w.applyType();w.S.name='circle';
  w.setArtSource(cv(g=>{g.fillStyle='#36c';g.beginPath();g.arc(100,100,80,0,7);g.fill();},200,200),200,200);
  $('offset').value=3;fire($('offset'),'input');$('whiteLayer').checked=true;fire($('whiteLayer'),'change');
  w.computeCore(true);
  // item 2：矩形（钥匙扣，留白 5，关白墨）
  const it2=w.addItem('rect');w.setActiveItem(1);
  w.S.type='ring_hole';w.applyType();
  w.setArtSource(cv(g=>{g.fillStyle='#c63';g.fillRect(20,20,260,120);},300,160),300,160);
  $('offset').value=5;fire($('offset'),'input');$('whiteLayer').checked=false;fire($('whiteLayer'),'change');
  w.computeCore(true);
  // item 3：竖条
  const it3=w.addItem('bar');w.setActiveItem(2);
  w.S.type='acrylic';w.applyType();
  w.setArtSource(cv(g=>{g.fillStyle='#3a3';g.fillRect(30,10,60,220);},120,240),120,240);
  w.computeCore(true);
  w.renderItemBar();

  ok($('multiExpRow').style.display==='block'&&$('multiExp').value==='board','2 个以上项目 → 显示合版选项，默认 = 单张画板');
  ok(!!$('itemBoard'),'存在整体视图按钮');

  // 自动排布
  const B=w.autoLayout();
  const its=w.itemsWithImg();
  ok(its.length===3&&B.w>0&&B.h>0,`排版画板 ${B.w}×${B.h}px`);
  const gap=w.boardGapPx();
  const rects=its.map(i=>[i.placement.x,i.placement.y,i.pW,i.pH]);
  let overlap=false;for(let a=0;a<3;a++)for(let b=a+1;b<3;b++){const [ax,ay,aw,ah]=rects[a],[bx,by,bw,bh]=rects[b];if(ax<bx+bw&&bx<ax+aw&&ay<by+bh&&by<ay+ah)overlap=true;}
  ok(!overlap,'项目之间不重叠');
  ok(its.every(i=>i.placement.x>=gap-0.5&&i.placement.y>=gap-0.5&&i.placement.x+i.pW<=B.w+0.5&&i.placement.y+i.pH<=B.h+0.5),'全部在画板内，保留留白');
  ok(w.boardOverflow().length===0,'无溢出（自动尺寸）');

  // 总览视图渲染
  w.setBoardView(true);
  ok(P.ui.view==='board'&&$('view').width>0&&$('stageInfo').innerHTML.includes('Board view'),'整体视图渲染 + 信息显示');
  // 在总览视图中点击选择 item
  const r0=its[0];const sc=$('view').width/B.w;
  $('view').getBoundingClientRect=()=>({left:0,top:0});
  $('view').dispatchEvent(new w.MouseEvent('pointerdown',{clientX:(r0.placement.x+r0.pW/2)*sc,clientY:(r0.placement.y+r0.pH/2)*sc,bubbles:true}));
  ok(w.S===r0,'整体视图中点击 → 该项目激活');
  w.setBoardView(false);
  ok(P.ui.view==='draft','已回到图案视图');

  // 固定画板：太小时给出溢出警告
  $('boardOn').checked=true;$('boardW').value=30;$('boardH').value=30;
  const Bf=w.autoLayout();
  ok(Bf.fixed&&w.boardOverflow().length>0,'固定 30×30mm → 检测到溢出项目 ('+w.boardOverflow().length+')');
  $('boardOn').checked=false;w.autoLayout();

  // withItem：用其他 item 的设置绘制后能否还原
  w.setActiveItem(0);
  const seen=w.withItem(it2,()=>$('offset').value);
  ok(seen==='5'&&$('offset').value==='3'&&w.S===P.items[0],'withItem：以项目2设置(5)执行后恢复为项目1(3)');

  // 合版 PDF
  await $('expPdf').onclick();await new Promise(r=>setTimeout(r,200));
  ok(captured()&&captured().name==='goods_board.pdf','合版 PDF 已保存');
  const pdfPath=path.join(os.tmpdir(),'moa-board.pdf');fs.writeFileSync(pdfPath,Buffer.from(await captured().blob.arrayBuffer()));
  console.log('  pdf →',pdfPath);

  // 合版 SVG
  $('expSvg').onclick();
  const svg=await captured().blob.text();
  ok(captured().name==='goods_board.svg'&&(svg.match(/<g id="it\d+"/g)||[]).length===3&&svg.includes(`viewBox="0 0 ${B.w} ${B.h}"`),'合版 SVG：3 个分组，viewBox = 画板');
  ok(svg.includes('<circle'),'合版 SVG 含钥匙扣打孔圆');

  // 合版 ZIP
  await $('expZip').onclick();await new Promise(r=>setTimeout(r,300));
  ok(captured().name==='goods_board.zip','合版 ZIP 已保存');
  const JSZip=w.JSZip;const zab=await captured().blob.arrayBuffer();const z=await JSZip.loadAsync(new w.Uint8Array(zab)); // 必须传入窗口上下文的类型，JSZip 才能识别
  const names=Object.keys(z.files).sort();
  ok(names.join(',')==='cutline.png,design.png,preview.png,white.png','ZIP 文件构成：'+names.join(','));
  const cutPng=await NC.loadImage(Buffer.from(await z.file('cutline.png').async('uint8array')));
  ok(cutPng.width===B.w&&cutPng.height===B.h,'cutline.png 尺寸 = 画板');

  // 合版 PSD
  await $('expPsd').onclick();await new Promise(r=>setTimeout(r,300));
  ok(captured().name==='goods_board.psd','合版 PSD 已保存');
  const psdBuf=Buffer.from(await captured().blob.arrayBuffer());
  const psd=w.agPsd.readPsd(psdBuf.buffer.slice(psdBuf.byteOffset,psdBuf.byteOffset+psdBuf.byteLength),{skipLayerImageData:true,skipCompositeImageData:true,skipThumbnail:true});
  const lnames=psd.children.map(c=>c.name);
  ok(psd.width===B.w&&psd.height===B.h,'PSD 尺寸 = 画板');
  ok(lnames.includes('Cutline path (vector)')&&lnames.includes('White path (vector)')&&lnames.includes('Design'),'PSD 图层：'+lnames.join(' / '));
  const cutLayer=psd.children.find(c=>c.name==='Cutline path (vector)');
  ok(cutLayer.vectorMask&&cutLayer.vectorMask.paths.length>=4,'刀线路径数 ≥ 4（3 外轮廓 + 打孔）→ '+cutLayer.vectorMask.paths.length);

  // 仅当前 item 模式则沿用原有的单件导出
  $('multiExp').value='each';
  $('expSvg').onclick();
  ok(captured().name==='cutline.svg','仅当前项目 → 沿用单件 SVG');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
