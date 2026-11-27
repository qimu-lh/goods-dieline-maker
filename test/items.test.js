// Project/Item 模型校验（第 2 步）
//   给两个 item 不同的图与设置，来回切换时各自独立计算、面板值按 item 分别保留
const path=require('path');
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const fire=(el,ev)=>el.dispatchEvent(new w.Event(ev,{bubbles:true}));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};

const circle=(r)=>{const c=NC.createCanvas(200,200);const g=c.getContext('2d');g.fillStyle='#36c';g.beginPath();g.arc(100,100,r,0,Math.PI*2);g.fill();return c;};
const rect=()=>{const c=NC.createCanvas(200,200);const g=c.getContext('2d');g.fillStyle='#c63';g.fillRect(30,30,140,140);return c;};
const bboxOf=loops=>loops.flat().reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]).map(Math.round);

(async()=>{
  const P=w.project;
  ok(P.items.length===1&&w.S===P.items[0],'初始：1 个项目，S 指向它');

  // item 1：圆，亚克力，留白 3
  $('dpi').value=300;
  w.S.type='acrylic';w.applyType();
  w.setArtSource(circle(90),200,200);
  $('offset').value=3;fire($('offset'),'input');
  w.computeCore(true);
  const bb1=bboxOf(w.S.loops);const loops1=w.S.loops.length;
  ok(w.S.settings.offset==='3','项目1 设置已保存：offset=3');

  // item 2：矩形，钥匙扣（打孔），留白 6
  const it2=w.addItem('图 2');
  w.setActiveItem(1);
  ok(w.S===it2&&P.selection[0]===it2.id,'切换：S 为项目2');
  ok(it2.settings.offset==='3','新项目继承切换时面板值(offset=3)');
  w.S.type='ring_hole';w.applyType();
  w.setArtSource(rect(),200,200);
  $('offset').value=6;fire($('offset'),'input');
  w.computeCore(true);
  const bb2=bboxOf(w.S.loops);
  ok(w.S.holes.length>=1,'项目2：已生成打孔 (ring_hole)');
  ok(bb2[2]-bb2[0]>bb1[2]-bb1[0],'项目2 刀线 bbox 大于项目1（矩形 + 留白 6）');

  // 回到 item 1 — 设置与计算结果保持不变
  w.setActiveItem(0);
  ok(w.S===P.items[0],'已切回：S 为项目1');
  ok($('offset').value==='3','面板恢复项目1 值(offset=3)');
  ok(w.S.type==='acrylic'&&w.S.holes.length===0,'项目1 类型仍为 acrylic，无打孔');
  ok(JSON.stringify(bboxOf(w.S.loops))===JSON.stringify(bb1)&&w.S.loops.length===loops1,'项目1 刀线重算结果一致');
  ok($('types').querySelector('.on')&&$('types').querySelector('.on').dataset.t==='acrylic','类型按钮高亮为 acrylic');

  // 切到 item2 检查面板值
  w.setActiveItem(1);
  ok($('offset').value==='6','项目2 面板 offset=6');
  ok($('types').querySelector('.on').dataset.t==='ring_hole','类型按钮高亮为 ring_hole');

  // 项目公共设置：dpi 与 item 无关
  $('dpi').value=150;fire($('dpi'),'change');
  w.setActiveItem(0);
  ok($('dpi').value==='150'&&P.sheet.dpi==='150','dpi 存在 project.sheet，切换项目不变');

  // 删除
  w.removeItem(1);
  ok(P.items.length===1&&w.S===P.items[0],'删除项目2 后项目1 激活');
  w.removeItem(0);
  ok(P.items.length===1,'最后一个项目不会被删除');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
