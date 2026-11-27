// 刀线预览视觉补偿：画布任何缩放下都清晰可见；导出线宽/位置/尺寸保持真实值
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};

(async()=>{
  const c=NC.createCanvas(300,220),g=c.getContext('2d');g.fillStyle='#36c';g.fillRect(40,30,220,160);
  $('dpi').value='300';w.S.type='acrylic';w.applyType();
  w.setArtSource(c,300,220);w.computeCore(true);w.fitAndRender();
  $('cutw').value='0.3';

  // ---- 预览：小缩放也有可见下限，正常缩放不夸大 ----
  w.S.scale=0.08;
  ok(w.previewCutWidth()>=3,'极小缩放下预览刀线至少 3px，不再细到看不见');
  ok(w.previewCutWidth()<4,'补偿保持克制，不会粗到失真');
  w.S.scale=1;
  const real=(+$('dpi').value||300)/25.4*0.3; // px(mm) = mm * dpi/25.4
  ok(Math.abs(w.previewCutWidth()-real)<0.001,'正常缩放下预览线宽 = 真实线宽，不做多余补偿');

  let called=0;const orig=w.previewCutWidth;
  w.previewCutWidth=function(){called++;return orig.apply(this,arguments);};
  w.S.scale=0.08;w.render();w.previewCutWidth=orig;
  ok(called>0,'画布渲染实际走视觉补偿后的线宽');

  // ---- 导出：真实线宽、真实坐标，完全不受预览缩放影响 ----
  const svg1=w.buildSvgString(),loops1=JSON.stringify(w.S.loops);
  ok(svg1.includes('stroke-width="'+real.toFixed(2)+'"'),'SVG 导出线宽 = 真实 px(cutw)，不含预览补偿');
  w.S.scale=0.35;w.S.viewOffX=88;w.S.viewOffY=-33;
  ok(w.buildSvgString()===svg1,'视觉缩放/偏移后导出 SVG 字节级一致');
  ok(JSON.stringify(w.S.loops)===loops1,'预览补偿未改动实际刀线几何数据');
  ok(w.layerCanvas('cut').width===w.S.pW,'导出刀线图层仍按真实画板尺寸');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
