#!/usr/bin/env node
// MOA Goods Maker 构建 — 合并 src/ 生成 app/index.html 与单文件 HTML。
//   node scripts/build.js          → app/index.html + goods-dieline-maker.single.html
// 源码结构：
//   src/head.html   <!doctype> ~ <style> 之前
//   src/styles.css  <style> 内容
//   src/body.html   </style> 之后 ~ <script> 之前（标记 + 库 <script src>）
//   src/js/*.js     应用脚本（按文件名顺序拼接）
//   src/tail.html   </script> 之后
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),SRC=path.join(ROOT,'src');
const r=p=>fs.readFileSync(p,'utf8');
const js=fs.readdirSync(path.join(SRC,'js')).filter(f=>f.endsWith('.js')).sort().map(f=>r(path.join(SRC,'js',f))).join('\n');
const app=[r(path.join(SRC,'head.html')),'<style>',r(path.join(SRC,'styles.css')),'</style>',r(path.join(SRC,'body.html')),'<script>',js,'</script>',r(path.join(SRC,'tail.html'))].join('\n');
fs.writeFileSync(path.join(ROOT,'app','index.html'),app);
// 单文件：把 <script src="x.js"> 内联（可离线运行）
const LIBS=[['ag-psd.js','/* ag-psd 31.0.2 (MIT) — https://github.com/Agamnentzar/ag-psd — 可离线运行 */'],
            ['jszip.js','/* JSZip 3.10.1 (MIT or GPL-3.0-or-later) — https://stuk.github.io/jszip/ — 可离线运行 */'],
            ['jspdf.js','/* jsPDF 4.2.1 (MIT) — https://github.com/parallax/jsPDF — 可离线运行 */']];
let single=app;
for(const [f,hdr] of LIBS){
  const tag=`<script src="${f}"></script>`;
  if(!single.includes(tag))throw new Error('missing '+tag);
  single=single.replace(tag,()=>`<script>${hdr}\n${r(path.join(ROOT,'app',f))}\n</script>`); // 函数式替换：避免库里的 '$$' 模式被当成替换符
}
// 配件精灵图内联到单文件版（app/index.html 仍用相对路径）
const acc=path.join(ROOT,'app','assets','accessory-sprite.png');
if(fs.existsSync(acc)){
  const uri='data:image/png;base64,'+fs.readFileSync(acc).toString('base64');
  single=single.replace("const ACC_SPRITE='assets/accessory-sprite.png'",()=>`const ACC_SPRITE='${uri}'`);
}
// 新版配件库：把 accessory-photos 的全部原色图片内联到单文件版
const accDir=path.join(ROOT,'app','assets','accessories');
if(fs.existsSync(accDir)){
  const map={};
  const walk=(dir,rel='')=>fs.readdirSync(dir,{withFileTypes:true}).forEach(e=>{
    const p=path.join(dir,e.name),r=rel?rel+'/'+e.name:e.name;
    if(e.isDirectory())walk(p,r);
    else if(/\.(png|jpe?g)$/i.test(e.name)){
      const mime=/\.png$/i.test(e.name)?'image/png':'image/jpeg';
      map['assets/accessories/'+r]='data:'+mime+';base64,'+fs.readFileSync(p).toString('base64');
    }
  });
  walk(accDir);
  single=single.replace('const ACC_STYLES=',()=>`const ACC_IMG_DATA=${JSON.stringify(map)};\nconst ACC_STYLES=`);
}
fs.writeFileSync(path.join(ROOT,'goods-dieline-maker.single.html'),single);
const ver=(app.match(/APP_VER='([^']+)'/)||[])[1];
console.log(`built v${ver}: app/index.html (${(app.length/1024).toFixed(0)}KB), single (${(single.length/1024/1024).toFixed(2)}MB)`);
