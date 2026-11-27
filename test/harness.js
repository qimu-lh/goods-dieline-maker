// 测试用公共引导：用 jsdom + node-canvas 启动 app/index.html。boot() → {w, NC, captured}
const fs=require('fs'),path=require('path');
const {JSDOM}=require('jsdom');
const NC=require('canvas');

function boot(APP){
APP=APP||path.join(__dirname,'..','app','index.html');
const html=fs.readFileSync(APP,'utf8');
const js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).pop();
const dom=new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g,''),{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
w.TextEncoder=w.TextEncoder||TextEncoder;w.TextDecoder=w.TextDecoder||TextDecoder; // Node 22 + 某些 jsdom 版本下全局对象为空
// 兼容没有 arrayBuffer() 的 jsdom Blob — 用 jsdom FileReader 读取，以保持 jsdom 类型
if(w.Blob&&!w.Blob.prototype.arrayBuffer){
  w.Blob.prototype.arrayBuffer=function(){return new Promise((res,rej)=>{
    const fr=new w.FileReader();fr.onload=()=>res(fr.result);fr.onerror=()=>rej(fr.error);fr.readAsArrayBuffer(this);
  });};
}
if(w.Blob&&!w.Blob.prototype.text){
  w.Blob.prototype.text=function(){return new Promise((res,rej)=>{
    const fr=new w.FileReader();fr.onload=()=>res(fr.result);fr.onerror=()=>rej(fr.error);fr.readAsText(this);
  });};
}
// canvas 替换：jsdom HTMLCanvasElement → 委托给 node-canvas（通过 width/height setter 调整后备缓冲）
const map=new WeakMap();
const nc=el=>{let c=map.get(el);if(!c){c=NC.createCanvas(el.getAttribute('width')|0||300,el.getAttribute('height')|0||150);map.set(el,c);}return c;};
const CP=w.HTMLCanvasElement.prototype;
CP.getContext=function(t){return nc(this).getContext(t);};
CP.toDataURL=function(...a){return nc(this).toDataURL(...a);};
CP.toBlob=function(cb,type){const buf=nc(this).toBuffer(type||'image/png');cb(new w.Blob([buf],{type:type||'image/png'}));};
Object.defineProperty(CP,'width',{get(){return nc(this).width;},set(v){nc(this).width=v;this.setAttribute('width',v);}});
Object.defineProperty(CP,'height',{get(){return nc(this).height;},set(v){nc(this).height=v;this.setAttribute('height',v);}});
// drawImage 收到 jsdom canvas 元素时换成 node-canvas
const CTX=NC.CanvasRenderingContext2D.prototype,origDraw=CTX.drawImage,origPattern=CTX.createPattern;
const unwrap=i=>(i&&map.has(i))?map.get(i):i;
CTX.drawImage=function(i,...a){return origDraw.call(this,unwrap(i),...a);};
CTX.createPattern=function(i,...a){return origPattern.call(this,unwrap(i),...a);};
Object.defineProperty(w.Element.prototype,'clientWidth',{get(){return 900}});
Object.defineProperty(w.Element.prototype,'clientHeight',{get(){return 700}});
w.URL.createObjectURL=()=>'about:blank';w.URL.revokeObjectURL=()=>{};
w.indexedDB={open(){const r={};setTimeout(()=>r.onerror&&r.onerror(),0);return r;}};
w.requestAnimationFrame=f=>setTimeout(f,0);
w.HTMLElement.prototype.scrollIntoView=function(){};
let captured=null;
w.__capture=(blob,name)=>{captured={blob,name};};
w.setImmediate=setImmediate;w.MessageChannel=MessageChannel; // 避免 JSZip 的异步调度器在 jsdom 中卡住
// 加载库
for(const lib of ['ag-psd.js','jszip.js','jspdf.js'])w.eval(fs.readFileSync(path.join(path.dirname(APP),lib),'utf8'));
// 加载应用（把 saveBlob 换成捕获）
w.eval(js.replace(/^async function saveBlob\(blob,name\)\{/m,'async function saveBlob(blob,name){return __capture(blob,name);/*'+'*/}\nasync function __saveBlobOrig(blob,name){')+'\n;Object.defineProperty(window,"S",{get:()=>S});window.project=project;window.__ok=1;');
return {w,NC,captured:()=>captured};
}
module.exports={boot};
