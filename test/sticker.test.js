// 贴纸模型（4b）：背景 = 整张画板，贴纸半切 + 画板外框全切，背景文件 = 画板尺寸
const fs=require('fs'),path=require('path'),os=require('os');
const {boot}=require('./harness');
const {w,NC,captured}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const fire=(el,ev)=>el.dispatchEvent(new w.Event(ev,{bubbles:true}));

(async()=>{
  $('dpi').value=300;
  w.S.type='sticker';w.applyType();
  const art=NC.createCanvas(200,200);{const g=art.getContext('2d');g.fillStyle='#c36';g.beginPath();g.arc(100,100,70,0,7);g.fill();}
  w.setArtSource(art,200,200);
  $('offset').value=2;fire($('offset'),'input');
  $('whiteLayer').checked=true;fire($('whiteLayer'),'change');
  $('whiteInkCol').value='#ffee88';fire($('whiteInkCol'),'input');
  w.computeCore(true);
  ok($('whiteTitle').textContent==='Background'&&$('whiteToggleTxt').textContent==='Print background','贴纸：第5步标签为 背景/打印背景');
  ok($('whiteOff').classList.contains('hide')&&$('whiteFormat').closest('label').classList.contains('hide'),'贴纸：隐藏白墨留白·格式');
  const fr=w.fullCutRect();
  ok(fr&&fr.w===w.S.pW&&fr.h===w.S.pcH,'全切矩形 = 画板尺寸');
  // 背景画布：整张画板为纯色
  const wc=w.whiteLayerCanvas();const px=wc.getContext('2d').getImageData(0,0,wc.width,wc.height).data;
  let filled=0;for(let i=3;i<px.length;i+=4)if(px[i]===255)filled++;
  ok(filled===wc.width*wc.height,'背景填满整张画板 ('+filled+'/'+wc.width*wc.height+')');
  ok(px[0]===0xff&&px[1]===0xee&&px[2]===0x88,'背景色 = 指定颜色');
  const vl=w.whiteVectorLoops();
  ok(vl.length===1&&vl[0].length===4,'背景矢量 = 矩形 1 个');
  // PDF：刀线页含半切 + 全切（矩形），背景页填充印刷色
  await $('expPdf').onclick();await new Promise(r=>setTimeout(r,200));
  const pdfPath=path.join(os.tmpdir(),'moa-sticker.pdf');fs.writeFileSync(pdfPath,Buffer.from(await captured().blob.arrayBuffer()));
  console.log('  pdf →',pdfPath);
  // SVG
  $('expSvg').onclick();const svg=await captured().blob.text();
  ok(svg.includes('id="fullcut"')&&/<rect id="fullcut"[^>]*width="(\d+)"/.test(svg)&&+RegExp.$1===w.S.pW,'SVG 含全切 rect（画板宽）');
  ok(/<g id="white"><path d="[^"]*" fill="#ffee88"/.test(svg),'SVG 背景 = 印刷色');
  // PSD 路径：外框 + 全切
  await $('expPsd').onclick();await new Promise(r=>setTimeout(r,300));
  const buf=Buffer.from(await captured().blob.arrayBuffer());
  const psd=w.agPsd.readPsd(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),{skipLayerImageData:true,skipCompositeImageData:true,skipThumbnail:true});
  const cutL=psd.children.find(c=>c.name==='Cutline path (vector)');
  ok(cutL&&cutL.vectorMask.paths.length===2,'PSD 刀线路径 = 半切 1 + 全切 1 ('+(cutL?cutL.vectorMask.paths.length:0)+')');
  // 背景文件 → 画板尺寸 = 文件尺寸
  const bg=NC.createCanvas(600,360);{const g=bg.getContext('2d');g.fillStyle='#8cf';g.fillRect(0,0,600,360);}
  ok(!$('boardOn').checked,'初始未固定画板尺寸');
  // 绕过 whiteUpBtn 处理器的文件选择，直接执行相同逻辑
  w.S.customWhite=bg;w.S._cwCache=null;
  $('boardOn').checked=true;$('boardW').value=(600/w.S.pxmm).toFixed(1);$('boardH').value=(360/w.S.pxmm).toFixed(1);w.computeCore(true);
  ok(Math.abs(w.S.pW-600)<=1&&Math.abs(w.S.pcH-360)<=1,`画板 = 文件尺寸 (${w.S.pW}×${w.S.pcH})`);
  const wc2=w.whiteLayerCanvas();const p2=wc2.getContext('2d').getImageData(0,0,wc2.width,wc2.height).data;
  let blue=0;for(let i=0;i<p2.length;i+=4)if(p2[i]===0x88&&p2[i+1]===0xcc&&p2[i+2]===0xff)blue++;
  ok(blue>=wc2.width*wc2.height*0.99,'背景文件整张画板保留原色 ('+Math.round(blue/(wc2.width*wc2.height)*100)+'%)');
  ok(w.keepCustomColors(),'背景文件 = 颜色保留模式');
  // 亚克力不受影响
  w.S.type='acrylic';w.applyType();w.S.customWhite=null;$('boardOn').checked=false;w.computeCore(true);
  ok(w.fullCutRect()===null&&w.whiteVectorLoops().length>=1&&w.whiteVectorLoops()[0].length>4,'亚克力：无全切，白墨为轮廓');
  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
