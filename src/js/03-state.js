// ===== 状态 =====
// 2.0 数据模型 (DESIGN_2.0.md §3)。第二阶段：实际只用 1 个 item，但结构按 N 个设计。
//   project  — 一份文档：产品·类型·画板(公共设置)·item 列表·选中·UI 状态
//   Item     — 原先全局 S 持有的全部内容(原图·蒙版·环·偏移) + settings(面板值)
//   S        — "当前 item" 的绑定。旧代码照旧写 S.xxx，切换 item 只改变 S 指向的对象。
//              （用 let 绑定而非 Proxy：像素循环里访问 S.pW 不能有额外开销）
// 钥匙孔五金规格 (mm) — 实际售卖的 5 款挂件五金，只改这一个数组即可增删档位。
//   hole  = 打孔直径：五金内孔，也就是穿透亚克力的那个孔径
//   outer = 五金外圈直径：挂环外缘按这个尺寸做，装上去刚好齐平
//   挂环壁厚 = (outer − hole) / 2
const HOLE_PRESETS=[
  {id:'wire',   en:'Wire rope',   hole:3.8, outer:7.5},
  {id:'small',  en:'Small size',  hole:2.1, outer:4.5},
  {id:'eyelet', en:'Eyelet',      hole:4.5, outer:8.0},
  {id:'chain',  en:'Ball chain',  hole:3.5, outer:7.0},
  {id:'std',    en:'Regular',     hole:2.3, outer:7.0}
];
const HOLE_DEFAULT_D=4; // 打孔还没选定尺寸时的默认孔径（mm）
// Keyring·Loop 默认挂环 = 常规五金：内孔 2.3mm、外圈 7.0mm → 壁厚 (7.0−2.3)/2 = 2.35mm。
// 与 HOLE_PRESETS 里 id:'std' 一致；首次进入挂环模式与新增挂环都从这里取。
const LOOP_DEFAULT_D=2.3, LOOP_DEFAULT_W=2.35;
let _itemSeq=0;
function newItem(name){
  return {
    id:'it'+(++_itemSeq),name:name||('Item '+_itemSeq),
    kind:'art',            // 'art' 图形型 | 'plate' 板型（第三阶段起）
    role:'body',
    settings:{},           // 面板控件值 (id → value)。通过 syncSettingsFromDOM / applySettingsToDOM 与 DOM 往返
    placement:{x:0,y:0,rot:0},
    links:[],
    // ---- 以下为原有 S 字段（原图·计算结果·操作状态） ----
    img:null,W:0,H:0,type:'ring_hole',pad:0,pW:0,pcH:0,pH:0,xImg:0,yImg:0,
    loops:[],baseLoops:[],rawBbox:null,pxmm:300/25.4,scale:1,mainMaskData:null,artMaskData:null,srcImageData:null,moveImgMode:false,
    imgOffX:0,imgOffY:0,tabOffs:{},moveTabMode:false,tabConnectOK:true,standComps:null,korottoComps:null,rolyInfo:null,imgOrig:null,oW:0,oH:0,rot:0,baseArt:null,noBase:false,baseImg:null,baseUp:null,
    shapeX:0,shapeY:0,shapePlaced:false,moveShapeMode:false,
    holes:[],holeOffs:{},earOffs:{},dragging:null,selKind:null,selSet:new Set(),customWhite:null,slotOffs:{},anchorMin:false,
    holeList:[],holeDefaultD:HOLE_DEFAULT_D,holeDefaultW:LOOP_DEFAULT_W,_holesInit:false,_holeSeq:0, // 孔：图像基准 mm 坐标 + 各自直径·挂环壁厚
    // 尺寸标注：on=是否在画布显示；manual=true 时 w/h 用手动值，否则每次按真实刀线实时测量
    sizeTag:{on:false,manual:false,w:0,h:0},
    // 等比缩放累计倍率（相对原图）；缩放只改像素尺寸与 mm 设定，DPI 保持不变
    sizeScale:1,
    // 第 4 步调尺寸后锁定棋盘格底图尺寸；viewOffX/Y = 产品画板在固定画布里的居中偏移
    viewFixed:null,viewOffX:0,viewOffY:0,
    // 第 6 步配件：{id,model,xMm,yMm} —— 坐标为图像相对 mm，型号与图像一起携带
    accessories:[],
  };
}
const project={
  version:2,
  product:null,kind:null,     // 由向导(第 4 步)填充
  sheet:{},                   // 公共设置 (dpi·画板尺寸·PSD/刀线颜色模式 …) — PROJECT_SETTING_IDS
  accSizes:{},                // 旧版按型号 id 的手工尺寸（兼容保留）
  accStyleSizes:{},           // 新版按款式覆盖的 mm 尺寸：{style:{longest,w,h}}
  accPick:null,               // 当前选择的 {style,colorId}
  accSelected:[],             // 已选中的配件 key 列表（款式::颜色）
  items:[],selection:[],
  ui:{step:1,view:'draft',zoom:1}, // zoom = 纯视觉查看倍率（相对自动适配）；不写入 item/settings，也不参与任何导出计算
};
let S=null;
function addItem(name){const it=newItem(name);project.items.push(it);if(!S){S=it;project.selection=[it.id];}return it;}
function activeIndex(){return project.items.indexOf(S);}
// 钥匙扣专属判据：仅亚克力产品线下的 ring_hole / ring_tab 才是钥匙扣。
// 带 product 守卫是为 assembly（组装谷子）兜底——那里 S.type 会残留旧值，不能误判为钥匙扣。
function isKeyringType(){
  if(!S||(S.type!=='ring_hole'&&S.type!=='ring_tab'))return false;
  // product 未定（首屏/单元测试）时按类型本身判断；一旦明确产品则必须 acrylic，挡住 assembly 残留类型。
  return !project.product||project.product==='acrylic';
}
addItem('Art 1');

const $=id=>document.getElementById(id);
const view=$('view'),vctx=view.getContext('2d');
const px=mm=>mm*S.pxmm, tomm=p=>p/S.pxmm;
// 钥匙孔直径(mm) — 打孔与挂环都支持「每孔独立」，孔上没有 d 时才回落到面板上的当前值。
function holeDia(h){return (S&&(S.type==='ring_hole'||S.type==='ring_tab')&&h&&+h.d>0)?+h.d:(+$('hd').value||4);}
// 挂环壁厚(mm) — 与直径一样按孔存放；没有 w 时才回落到面板当前值。
function holeWall(h){return (S&&S.type==='ring_tab'&&h&&+h.w>0)?+h.w:(+$('wall').value||LOOP_DEFAULT_W);}
function holeRPx(h){return px(holeDia(h)/2);}

// ---- 设置同步：面板控件 ↔ item.settings / project.sheet ----
// 计算代码暂时仍直接读 DOM 的 $('id').value（第三阶段改为直接读 settings）。
// 在此之前，让 DOM 充当"当前 item 的视图"：值变化时保存，切换 item 时写回。
const PROJECT_SETTING_IDS=new Set(['langSel','dpi','dpiPreset','boardOn','boardW','boardH','psdColorMode','cutColorMode','sizeTags']);
const NON_SETTING_IDS=new Set(['file','batchFiles','baseImgFile','whiteFile','mShapeKind','mShapeW','mShapeH','sizeW','sizeH']); // 文件输入·弹窗·尺寸标注的临时值（标注存在 item.sizeTag）
function settingControls(){
  return [...document.querySelectorAll('input[id],select[id]')].filter(el=>!NON_SETTING_IDS.has(el.id)&&el.type!=='file');
}
function readCtl(el){return el.type==='checkbox'?el.checked:el.value;}
function writeCtl(el,v){if(el.type==='checkbox')el.checked=!!v;else el.value=v;}
function settingBag(id){return PROJECT_SETTING_IDS.has(id)?project.sheet:S.settings;}
function syncSettingsFromDOM(it){for(const el of settingControls()){(PROJECT_SETTING_IDS.has(el.id)?project.sheet:(it||S).settings)[el.id]=readCtl(el);}}
function applySettingsToDOM(it){for(const el of settingControls()){const bag=PROJECT_SETTING_IDS.has(el.id)?project.sheet:(it||S).settings;if(el.id in bag)writeCtl(el,bag[el.id]);}}
// 每次控件变化就保存（在捕获阶段，早于已有的 oninput/onchange 处理器）
for(const ev of ['input','change'])document.addEventListener(ev,e=>{const el=e.target;if(!el||!el.id||NON_SETTING_IDS.has(el.id)||el.type==='file')return;if(el.tagName==='INPUT'||el.tagName==='SELECT')settingBag(el.id)[el.id]=readCtl(el);},true);

// 切换 item：保存当前面板值 → 换 S → 把该 item 的值写入面板 → 刷新类型 UI·预览
function setActiveItem(i){
  const it=typeof i==='number'?project.items[i]:project.items.find(x=>x.id===i);
  if(!it||it===S)return;
  if(S)syncSettingsFromDOM(S);
  S=it;project.selection=[it.id];
  applySettingsToDOM(S);
  syncSettingsFromDOM(S); // 尚无值的项继承当前面板值并固定（避免下次切换时抖动）
  syncTypeButtons();
  if(typeof applyType==='function')applyType();
  if(typeof setRotUI==='function')setRotUI();
  showStage(!!S.img);
  if(typeof ensurePlateFresh==='function'&&ensurePlateFresh(S)){}
  if(S.img){computeCore(false);fitAndRender();updateInfo();}
  if(typeof renderItemBar==='function')renderItemBar();
  if(typeof refreshStepVisibility==='function')refreshStepVisibility();
  else if(typeof renderRail==='function')renderRail();
  if(typeof renderPlatePanel==='function')renderPlatePanel();
  if(typeof refreshHoleUI==='function')refreshHoleUI();
  if(typeof updateSizePanel==='function')updateSizePanel();
}
function showStage(on){ // 有图则显示画布，无图则显示拖放区（与 loadImage 的显示切换用同一批元素）
  $('drop').style.display=on?'none':'';view.style.display=on?'block':'none';
  for(const id of ['stageInfo','sizeInfo','sizeCtrl'])if($(id))$(id).style.display=on?'block':'none';
}
function syncTypeButtons(){ // 按 S.type/S.noBase 同步类型按钮高亮
  const tb=$('types');if(!tb)return;
  [...tb.children].forEach(b=>b.classList.toggle('on',b.dataset&&b.dataset.t===S.type&&((b.dataset.nb==='1')===!!S.noBase)));
}
// 删除图片：唯一一张时保留空 item 并彻底重置画布状态（回到上传区），多张时移除该 item 并切到相邻的一张。
// 只清「当前图像 + 派生结果」，不动项目级设置（DPI / 产品选择 / 画板规格）。
function clearCurrentImage(){
  if(!S)return;
  S.img=null;S.imgOrig=null;S.oW=0;S.oH=0;S.W=0;S.H=0;S.xImg=0;S.yImg=0;
  S.loops=[];S.baseLoops=[];S.rawBbox=null;S.srcMaskData=null;S.artMaskData=null;S.mainMaskData=null;S.srcImageData=null;
  S.holeList=[];S.holes=[];S._holesInit=false;S._holeSeq=0;S.holeOffs={};S.earOffs={};
  S.selKind=null;S.selSet=new Set();S.dragging=null;S.moveTabMode=false;S.moveShapeMode=false;
  S.accessories=[];S._accSel=-1;S.tabOffs={};S.slotOffs={};S.imgOffX=0;S.imgOffY=0;S.shapePlaced=false;
  S.customWhite=null;S.baseImg=null;S.baseArt=null;S.baseUp=null;S._whitePrevC=null;S._maskCache=null;
  S.sizeTag={on:false,manual:false,w:0,h:0};S.viewFixed=null;S.sizeScale=1;S.scale=1;S.viewOffX=0;S.viewOffY=0;
  S.placement={x:0,y:0,rot:0};S.name='Art '+Math.max(1,project.items.indexOf(S)+1);
  S._srcStamp=(S._srcStamp||0)+1;
  if($('whitePreview'))$('whitePreview').checked=false;
  if($('whiteUpRow')){$('whiteUpRow').style.display='none';$('whiteUpRow').classList.add('hide');}
  ['expPsd','expZip','expPdf','expSvg','expPreview','batchPick'].forEach(id=>{const el=$(id);if(el)el.disabled=true;});
  vctx.setTransform(1,0,0,1,0,0);vctx.clearRect(0,0,view.width,view.height);
  showStage(false);
  if(typeof goStep==='function')goStep(2);
  if(typeof refreshStepVisibility==='function')refreshStepVisibility();
  renderItemBar();
  toast('🗑 '+t('Image removed'));
}
function removeItem(i){
  const idx=typeof i==='number'?i:project.items.findIndex(x=>x.id===i);
  if(idx<0)return;
  if(project.items.length<=1){clearCurrentImage();return;} // 第一张/唯一一张也允许删除
  const wasActive=project.items[idx]===S;
  project.items.splice(idx,1);
  if(wasActive){S=null;setActiveItem(Math.max(0,idx-1));}
  else renderItemBar();
}
