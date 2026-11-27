// 自定义白墨 → PDF 导出校验
//   node test/export-white.test.js           默认（亚克力·自定义白墨）
//   GTYPE=stand MODE=custom WOFF=1 node test/export-white.test.js
const fs=require('fs'),path=require('path');
const {boot}=require('./harness');
const APP=process.argv[2]||path.join(__dirname,'..','app','index.html');
const OUT=process.argv[3]||path.join(require('os').tmpdir(),'moa-test-out.pdf');
const {w,NC,captured}=boot(APP);
const $=id=>w.document.getElementById(id);
// 成品图：200x200 圆（蓝色）
const art=NC.createCanvas(200,200);{const c=art.getContext('2d');c.fillStyle='#3366cc';c.beginPath();c.arc(100,100,90,0,Math.PI*2);c.fill();}
// 自定义白墨：仅圆内的小矩形（60..140）— 与自动轮廓（圆）明显不同
const cw=NC.createCanvas(200,200);{const c=cw.getContext('2d');c.fillStyle='#fff';c.fillRect(60,60,80,80);}
(async()=>{
  const S=w.S;
  $('dpi').value=300;
  w.setArtSource(art,200,200);
  // 类型：普通亚克力
  S.type=process.env.GTYPE||'acrylic';w.applyType&&w.applyType();
  w.computeCore(true);
  $('whiteLayer').checked=true;$('whiteLayer').onchange();
  const mode=process.env.MODE||'custom';
  if(mode==='custom'){S.customWhite=cw;}
  if(process.env.CWSIZE==='diff'){const c2=NC.createCanvas(400,400);const g=c2.getContext('2d');g.fillStyle='#fff';g.fillRect(120,120,160,160);S.customWhite=c2;}
  if(process.env.CWALPHA==='half'){const c2=NC.createCanvas(200,200);const g=c2.getContext('2d');g.fillStyle='rgba(255,255,255,0.4)';g.fillRect(60,60,80,80);S.customWhite=c2;}
  if(process.env.CWEMPTY){S.customWhite=NC.createCanvas(200,200);} // 完全透明的白墨
  if(process.env.WOFF)$('whiteOff').value=process.env.WOFF;
  if(process.env.WFMT)$('whiteFormat').value=process.env.WFMT;
  if(process.env.WSIMP)$('whiteSimplify').value=process.env.WSIMP;
  w.recompute&&w.computeCore(false);
  console.log('type',S.type,'pW×pcH',S.pW,S.pcH,'custom',!!S.customWhite,'keepCol',w.keepCustomColors(),'grad',w.whiteHasGradient());
  const loops=w.whiteVectorLoops();
  const bb=loops.flat().reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]);
  console.log('whiteVectorLoops',loops.length,'bbox(px)',bb.map(Math.round),'expected custom rect ~',[S.xImg+60,S.yImg+60,S.xImg+140,S.yImg+140]);
  await $('expPdf').onclick();
  await new Promise(r=>setTimeout(r,300));
  if(!captured()){console.log('未捕获 PDF · psdWarn:',$('psdWarn').style.display,$('psdWarn').textContent.slice(0,60));process.exit(0);}
  const buf=Buffer.from(await captured().blob.arrayBuffer());
  fs.writeFileSync(OUT,buf);console.log('PDF 已保存',OUT,buf.length,'bytes');
  if(mode==='custom'&&!process.env.CWEMPTY&&!process.env.CWALPHA){ // 矢量环 bbox 必须与自定义矩形一致（留白 0 时 ±2px）
    const exp=[S.xImg+60,S.yImg+60,S.xImg+140,S.yImg+140];const off=(+(process.env.WOFF||0))*S.pxmm;
    const ok=bb.every((v,i)=>Math.abs(v-exp[i]-(i<2?-off:off))<=2.5);
    console.log(ok?'PASS':'FAIL','白墨轮廓 bbox');process.exit(ok?0:1);
  }
  process.exit(0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
