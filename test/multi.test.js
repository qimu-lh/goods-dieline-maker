// 多 item（第 3 步）：多个文件 → 多个 item，拆分单图
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const png=(draw,W=200,H=200,name='a.png')=>{const c=NC.createCanvas(W,H);draw(c.getContext('2d'));const buf=c.toBuffer('image/png');const f=new w.File([buf],name,{type:'image/png'});return f;};
// jsdom 的 Image 无法读取 blob URL，故把 loadImage 使用的 URL.createObjectURL/Image 换成 node-canvas
const fileCanvas=new Map();
w.URL.createObjectURL=f=>{const k='blob:'+Math.random();fileCanvas.set(k,f);return k;};
const origImage=w.Image;
w.Image=function(){const img={};let _src='';Object.defineProperty(img,'src',{set(v){_src=v;const f=fileCanvas.get(v);f.arrayBuffer().then(ab=>NC.loadImage(Buffer.from(ab))).then(ci=>{img.naturalWidth=ci.width;img.naturalHeight=ci.height;img.width=ci.width;img.height=ci.height;img.__nc=ci;img.onload&&img.onload();});},get(){return _src;}});return img;};
// drawImage 收到这个假 Image 时换成 node-canvas Image
const CTX=NC.CanvasRenderingContext2D.prototype,od=CTX.drawImage;
CTX.drawImage=function(i,...a){return od.call(this,(i&&i.__nc)?i.__nc:i,...a);};

(async()=>{
  const P=w.project;
  $('dpi').value=300;w.S.type='acrylic';w.applyType();
  // 1) 3 个文件 → 3 个 item
  const f1=png(g=>{g.fillStyle='#36c';g.beginPath();g.arc(100,100,80,0,7);g.fill();},200,200,'circle.png');
  const f2=png(g=>{g.fillStyle='#c63';g.fillRect(20,20,160,100);},200,140,'rect.png');
  const f3=png(g=>{g.fillStyle='#3a3';g.fillRect(50,10,40,180);},120,200,'bar.png');
  await w.addImagesAsItems([f1,f2,f3]);
  ok(P.items.length===3,'3 个文件 → 3 个项目 ('+P.items.length+')');
  ok(P.items.map(i=>i.name).join(',')==='circle.png,rect.png,bar.png','项目名 = 文件名');
  ok(P.items.every(i=>i.img&&i.loops&&i.loops.length>0),'三个项目都已计算刀线');
  ok(w.S===P.items[2],'最后上传的处于激活');
  const bar=$('itemBar');ok(bar.style.display==='flex'&&bar.querySelectorAll('.item[data-i]').length===3,'项目栏有 3 个标签');
  // 点击卡片切换
  bar.querySelector('.item[data-i="0"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  ok(w.S===P.items[0]&&w.S.W===200&&w.S.H===200,'点击标签 → 项目1 激活');

  // 2) 一张图里有 3 个个体 → 拆分
  const f4=png(g=>{g.fillStyle='#c36';g.beginPath();g.arc(60,80,40,0,7);g.fill();g.fillStyle='#63c';g.fillRect(150,40,80,110);g.fillStyle='#3c6';g.beginPath();g.arc(300,90,45,0,7);g.fill();g.fillRect(290,140,20,40);},360,200,'trio.png');
  await w.addImagesAsItems([f4]);
  ok(P.items.length===4&&w.S.name==='trio.png','trio.png 作为第 4 个项目加入');
  const before=P.items.length;
  const r=w.splitCurrentItem();
  ok(r===true&&P.items.length===before+2,'拆分 → 替换为 3 个项目 (共 '+P.items.length+')');
  const parts=P.items.slice(3);
  ok(parts.map(p=>p.name).join(',')==='trio-1,trio-2,trio-3','碎片名 trio-1..3（从左起）');
  ok(parts.every(p=>p.img&&p.loops.length>0),'每个碎片都已计算刀线');
  ok(parts[0].W<parts[2].W&&parts[1].W<parts[2].W,'碎片尺寸为各自 bbox（第三个最大）');
  ok(w.S===parts[0],'拆分后第一个碎片激活');
  // 检查原本附着在碎片 3 上的小方块（碎块）是否包含在碎片 3 中：高度大于圆直径(90)
  ok(parts[2].H>95,'被吸收的碎片并入同一块 (H='+parts[2].H+')');
  // 没有可拆的内容时
  ok(w.splitCurrentItem()===false,'单个个体时拒绝拆分');

  // 3) 删除后刷新栏
  w.removeItem(P.items.indexOf(w.S));
  ok(P.items.length===5&&bar.querySelectorAll('.item[data-i]').length===5,'删除后 5 个标签');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
