// ===== 导出 =====
function paintCut(ctx){ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=$('cutcol').value;ctx.lineWidth=Math.max(1,px(+$('cutw').value));
  if(S._imgDragPreview)ctx.globalAlpha=0.25; // 图形移动中 — 松手后重算
  if(docWantsMain())for(const l of S.loops)strokeLoop(ctx,l,1);
  if(docWantsBase())for(const l of S.baseLoops)strokeLoop(ctx,l,1);
  if(hasHole()&&docWantsMain())for(const h of S.holes){ctx.beginPath();ctx.arc(h.x,h.y,holeRPx(h),0,7);ctx.stroke();}
  const sl=docWantsMain()?shapeLoop():null;
  if(sl){ctx.strokeStyle=$('shapeCol').value;strokeLoop(ctx,sl,1);ctx.strokeStyle=$('cutcol').value;}
  const fr=fullCutRect();if(fr){ctx.strokeRect(fr.x+ctx.lineWidth/2,fr.y+ctx.lineWidth/2,fr.w-ctx.lineWidth,fr.h-ctx.lineWidth);} // 画板外框全切
  ctx.globalAlpha=1;}
function maskDesignToArt(ctx){ // 白底原图：把轮廓之外变透明（1px 羽化让边缘柔和）
  const m=S.srcMaskData||S.artMaskData;
  if($('bgmode').value!=='white'||!m)return;
  const r0=docRect();
  const im=ctx.getImageData(0,0,r0.w,r0.h);const d=im.data;
  const dist=edt2d(m,S.pW,S.pcH); // 到原始轮廓的距离（内部=0）
  for(let y=0;y<S.pcH;y++)for(let x=0;x<S.pW;x++){
    const i=y*S.pW+x;
    const cx0=x-r0.x,cy0=y-r0.y;
    if(cx0<0||cy0<0||cx0>=r0.w||cy0>=r0.h)continue; // 画板之外跳过
    const j=cy0*r0.w+cx0;
    if(dist[i]>0){
      const a=Math.max(0,1.5-dist[i]); // 向内 1.5px 处渐隐
      d[j*4+3]=Math.min(d[j*4+3],Math.round(a*255));
    }
  }
  for(let y=S.pcH;y<S.pH;y++)for(let x=0;x<S.pW;x++)d[(y*S.pW+x)*4+3]=0; // 底座区域没有设计
  ctx.putImageData(im,0,0);
}
function designRect(){ // 设计对象实际占据的区域（图形 + 上传的底座画板 + 配件外伸），夹紧到当前画板内
  const R=docRect();
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  if(docWantsMain()){x0=S.xImg;y0=S.yImg;x1=S.xImg+S.W;y1=S.yImg+S.H;}
  const b=S.baseUp;
  if(b&&S.baseImg&&docWantsBase()){
    x0=Math.min(x0,b.x0);y0=Math.min(y0,b.y0);
    x1=Math.max(x1,b.x0+b.sw);y1=Math.max(y1,b.y0+b.sh);
  }
  if(docWantsMain()){ // 配件也是设计的一部分：挂在图形边缘外时不能被 Design 层裁掉
    for(const a of (S.accessories||[])){
      const key=a.id||accKey(a.style,a.colorId),base=accBaseSize(key),k=S.sizeScale||1;
      const cx=S.xImg+px(+a.xMm||0),cy=S.yImg+px(+a.yMm||0);
      x0=Math.min(x0,cx-px(base.w*k)/2);y0=Math.min(y0,cy-px(base.h*k)/2);
      x1=Math.max(x1,cx+px(base.w*k)/2);y1=Math.max(y1,cy+px(base.h*k)/2);
    }
  }
  if(x1<x0)return {x:R.x,y:R.y,w:1,h:1};
  x0=Math.max(R.x,Math.floor(x0));y0=Math.max(R.y,Math.floor(y0));
  x1=Math.min(R.x+R.w,Math.ceil(x1));y1=Math.min(R.y+R.h,Math.ceil(y1));
  return {x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};
}
function paintBaseStrip(ctx,kind,colorHex){ // 把底座画板（上传的底座）的设计/白墨画到板的下方
  const b=S.baseUp;
  if(!b||!S.baseImg)return;
  if(kind==='design'||kind==='preview'){
    ctx.save();ctx.imageSmoothingQuality='high';
    ctx.drawImage(S.baseImg,b.x0,b.y0,b.sw,b.sh);
    ctx.restore();
    return;
  }
  if(kind!=='white')return;
  // 白墨：直接使用底座图的 alpha，只替换颜色（与主体白墨同一规则）
  const t=document.createElement('canvas');t.width=b.sw;t.height=b.sh;
  const tc=t.getContext('2d');tc.imageSmoothingQuality='high';
  tc.drawImage(S.baseImg,0,0,b.sw,b.sh);
  const im=tc.getImageData(0,0,b.sw,b.sh),d=im.data;
  let r=255,g=255,bl=255;
  if(colorHex){r=parseInt(colorHex.slice(1,3),16);g=parseInt(colorHex.slice(3,5),16);bl=parseInt(colorHex.slice(5,7),16);}
  for(let i=0;i<b.sw*b.sh;i++){const a=d[i*4+3];if(a){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=bl;}}
  tc.putImageData(im,0,0);
  // 插槽是挖穿的孔 — 排除白墨
  tc.save();tc.globalCompositeOperation='destination-out';tc.fillStyle='#000';
  for(const s2 of b.slots)tc.fillRect(s2.cx-b.x0-s2.w/2,s2.cy-b.y0-s2.h/2,s2.w,s2.h);
  tc.restore();
  ctx.drawImage(t,b.x0,b.y0);
}
// ===== 导出画板范围 =====
// 默认是整份文档（主体+底座）。开启'底座单独画板'后，分主体/底座导出两次。
// 开启尺寸标注时，导出画布向外扩一圈（tagCanvasMargin）——标注画在产品下方/右侧、
// 配件也可能伸出画板，画布必须装下它们，否则导出文件不完整。刀线几何不受影响。
let DOC=null;
function accBoundsDoc(){ // 配件在文档坐标下的外接范围（画板 px）；无配件返回 null
  let b=null;
  for(const a of (S.accessories||[])){
    const key=a.id||accKey(a.style,a.colorId),base=accBaseSize(key),k=S.sizeScale||1;
    const cx=S.xImg+px(+a.xMm||0),cy=S.yImg+px(+a.yMm||0);
    const hw=px(base.w*k)/2,hh=px(base.h*k)/2;
    if(!b)b={x0:cx,y0:cy,x1:cx,y1:cy};
    b.x0=Math.min(b.x0,cx-hw);b.y0=Math.min(b.y0,cy-hh);
    b.x1=Math.max(b.x1,cx+hw);b.y1=Math.max(b.y1,cy+hh);
  }
  return b;
}
function docRect(){
  if(DOC)return DOC;
  const E=typeof tagCanvasMargin==='function'?tagCanvasMargin():0;
  let x0=-E,y0=-E,x1=S.pW+E,y1=S.pH+E;
  const ab=typeof accBoundsDoc==='function'?accBoundsDoc():null;
  if(ab){ // 配件也是要导出的内容：画布必须装下它伸到画板外的部分
    const p=px(1);
    x0=Math.min(x0,ab.x0-p);y0=Math.min(y0,ab.y0-p);
    x1=Math.max(x1,ab.x1+p);y1=Math.max(y1,ab.y1+p);
  }
  return {x:Math.floor(x0),y:Math.floor(y0),w:Math.ceil(x1-x0),h:Math.ceil(y1-y0),part:'all',name:''};
}
function withDoc(r,fn){const bak=DOC;DOC=r;try{return fn();}finally{DOC=bak;}}
function docWantsMain(){return docRect().part!=='base';}
function docWantsBase(){return docRect().part!=='body';}
function baseSepOn(){
  return standHasBase()&&$('baseSeparate').checked&&S.baseLoops.length>0&&baseSrcMode()!=='art';
}
function baseDocRect(){ // 底座画板 = 包住底座刀线与图形的矩形 + 余量
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const l of S.baseLoops)for(const p of l){
    if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1];
  }
  // 若把图形透明留白也算进去，画板会比实际碎片更大 — 以刀线为准，只加余量(bleed)
  if(x1<x0)return {x:0,y:S.pcH,w:S.pW,h:Math.max(1,S.pH-S.pcH),part:'base',name:'base'};
  const pad=Math.max(px(2),px(+$('cutw').value||0.1)*2);
  x0=Math.max(0,Math.floor(x0-pad));y0=Math.max(0,Math.floor(y0-pad));
  x1=Math.min(S.pW,Math.ceil(x1+pad));y1=Math.min(S.pH,Math.ceil(y1+pad));
  return {x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0),part:'base',name:'base'};
}
function exportParts(){ // 要导出的画板列表
  if(!baseSepOn())return [docRect()];
  return [{x:0,y:0,w:S.pW,h:S.pcH,part:'body',name:'body'},baseDocRect()];
}
function layerCanvas(kind){const r=docRect();
  const c=document.createElement('canvas');c.width=r.w;c.height=r.h;const ctx=c.getContext('2d');
  ctx.translate(-r.x,-r.y); // 按画板范围平移 — 把主体/底座各自裁到自己的画板时
  if((kind==='design'||kind==='preview')&&docWantsMain())ctx.drawImage(S.img,S.xImg,S.yImg,S.W,S.H);
  if(kind==='design'&&docWantsMain())maskDesignToArt(ctx); // 导出用设计必须背景透明
  if((kind==='design'||kind==='preview')&&docWantsMain())paintAccessories(ctx,1); // 配件随产品一起导出（原色）
  if((kind==='design'||kind==='preview')&&docWantsBase())paintBaseStrip(ctx,kind); // 底座画板在轮廓蒙版之后（单独图形）
  if(kind==='cut'||kind==='preview')paintCut(ctx);
  ctx.setTransform(1,0,0,1,0,0);
  return c;}
// 预览 PNG：白底 + 预览图层 + 尺寸标注。画布与标注图层共用同一外扩基准，
// 标注画在产品下方/右侧、甚至画板外也完整可见（与 PSD 的 Size labels 图层同一套排版）。
function previewWithTags(){
  const L=sizeTagExportCanvas();
  const R=docRect(); // 已含标注外扩与配件外伸
  if(!L)return layerCanvas('preview');
  // 画布 = 预览画布（docRect）∪ 标注图层范围，任何一方更大都不会被裁
  const x0=Math.min(R.x,L.dx),y0=Math.min(R.y,L.dy);
  const x1=Math.max(R.x+R.w,L.dx+L.canvas.width),y1=Math.max(R.y+R.h,L.dy+L.canvas.height);
  const c=document.createElement('canvas');c.width=x1-x0;c.height=y1-y0;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.drawImage(layerCanvas('preview'),R.x-x0,R.y-y0);
  g.drawImage(L.canvas,L.dx-x0,L.dy-y0);
  return c;
}
function customWhiteAlpha(){ // 把上传白墨的 alpha 换算到板坐标系（同一板·同一位置则缓存 — 单次导出会调用 3~4 次，省移动端内存）
  if(!S.customWhite)return null;
  const cw=S.customWhite;
  const key=[S.pW,S.pcH,S.xImg,S.yImg,S.W,S.H].join('|');
  const c0=S._cwCache;
  if(c0&&c0.src===cw&&c0.key===key)return c0.data;
  const t=document.createElement('canvas');t.width=S.pW;t.height=S.pcH;
  const tctx=t.getContext('2d');
  // 白墨与原图'像素尺寸相同'时 = 由同一画布导出的配对图层。
  // 此时用与原图完全一致的方式（不缩放、同一坐标）绘制，保证逐像素对齐。
  if(isStickerType()){tctx.drawImage(cw,0,0,S.pW,S.pcH);} // 贴纸背景文件 = 整张画板（文件尺寸已按画板尺寸裁好）
  else if(cw.width===S.W&&cw.height===S.H){
    tctx.drawImage(cw,S.xImg,S.yImg);
  }else{
    tctx.drawImage(cw,S.xImg,S.yImg,S.W,S.H);
  }
  const data=tctx.getImageData(0,0,S.pW,S.pcH).data;
  let on=0;for(let i=3;i<data.length;i+=4)if(data[i])on++;
  S._cwCache={src:cw,key,data,on}; // on = 不透明像素数。为 0 说明白墨没读到（移动端画布限制·空文件）
  return data;
}
function customWhiteEmpty(){ // 上传了白墨却板上一个不透明像素都没有 → 不能默默导出空白墨，必须提示
  if(!S.customWhite)return false;
  customWhiteAlpha();
  return !!(S._cwCache&&S._cwCache.on===0);
}
function whiteLayerCanvas(colorHex){ // 白版 = 原图只换颜色（忽略刀线修正 — 没有油墨的地方也没有白墨）
  const dr0=docRect();
  const c=document.createElement('canvas');c.width=dr0.w;c.height=dr0.h;const ctx=c.getContext('2d');
  let r=255,g=255,b=255;
  if(colorHex){r=parseInt(colorHex.slice(1,3),16);g=parseInt(colorHex.slice(3,5),16);b=parseInt(colorHex.slice(5,7),16);}
  const m=S.srcMaskData||S.artMaskData;
  if(!m)return c;
  if(!colorHex){const ic=$('whiteInkCol').value;r=parseInt(ic.slice(1,3),16);g=parseInt(ic.slice(3,5),16);b=parseInt(ic.slice(5,7),16);}
  const img=ctx.createImageData(S.pW,S.pcH);const d=img.data;
  const wOff=isStickerType()?0:px(+$('whiteOff').value||0);
  const cw=customWhiteAlpha();
  const keepCol=keepCustomColors();
  if(isStickerType()){ // 贴纸：整张画板即背景 — 纯色或背景文件（保留原色）
    if(cw){for(let i=0;i<S.pW*S.pcH;i++){const a=cw[i*4+3];d[i*4]=cw[i*4];d[i*4+1]=cw[i*4+1];d[i*4+2]=cw[i*4+2];d[i*4+3]=a;}}
    else{for(let i=0;i<S.pW*S.pcH;i++){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=255;}}
    if(docWantsMain())ctx.putImageData(img,-dr0.x,-dr0.y);
    return c;
  }
  if(Math.abs(wOff)>=0.5){ // 指定留白：把二值轮廓扩张/收缩后渲染（贴纸画板 = 向外扩张）
    const om=offsetMask(whiteBaseMask(),S.pW,S.pcH,wOff);
    for(let i=0;i<om.length;i++){if(om[i]){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=255;}}
    if(keepCol&&cw){ // 扩张部分用图层色，原始区域保留上传的颜色
      for(let i=0;i<S.pW*S.pcH;i++){const a=cw[i*4+3];if(a){d[i*4]=cw[i*4];d[i*4+1]=cw[i*4+1];d[i*4+2]=cw[i*4+2];d[i*4+3]=255;}}
    }
    if(docWantsMain())ctx.putImageData(img,-dr0.x,-dr0.y);
    if(docWantsBase()){ctx.save();ctx.translate(-dr0.x,-dr0.y);paintBaseStrip(ctx,'white',colorHex||$('whiteCol').value);ctx.restore();}
    return c;
  }
  if(cw){ // 用户上传的白墨/画板
    if(keepCol){ // 贴纸·贴纸页：保留上传的颜色
      for(let i=0;i<S.pW*S.pcH;i++){const a=cw[i*4+3];if(a){d[i*4]=cw[i*4];d[i*4+1]=cw[i*4+1];d[i*4+2]=cw[i*4+2];d[i*4+3]=a;}}
    }else{ // 亚克力类：表示白色油墨 — 只替换颜色
      for(let i=0;i<S.pW*S.pcH;i++){const a=cw[i*4+3];if(a){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=a;}}
    }
  }else if($('bgmode').value==='alpha'&&S.img){
    // 直接使用原始 alpha — 半透明·抗锯齿边缘也能跟随白墨
    const t=document.createElement('canvas');t.width=S.pW;t.height=S.pcH;
    const tctx=t.getContext('2d');tctx.drawImage(S.img,S.xImg,S.yImg,S.W,S.H);
    const src=tctx.getImageData(0,0,S.pW,S.pcH).data;
    for(let i=0;i<S.pW*S.pcH;i++){const a=src[i*4+3];if(a){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=a;}}
  }else{
    for(let i=0;i<m.length;i++){if(m[i]){d[i*4]=r;d[i*4+1]=g;d[i*4+2]=b;d[i*4+3]=255;}}
  }
  if(docWantsMain())ctx.putImageData(img,-dr0.x,-dr0.y);
  if(docWantsBase()){ctx.save();ctx.translate(-dr0.x,-dr0.y);paintBaseStrip(ctx,'white',colorHex||$('whiteCol').value);ctx.restore();}
  return c;
}
function dl(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
let dirHandle=null;
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('goods-settings',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('kv');
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
async function idbSet(k,v){const db=await idb();return new Promise((res,rej)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
async function idbGet(k){const db=await idb();return new Promise((res,rej)=>{const tx=db.transaction('kv','readonly');const g=tx.objectStore('kv').get(k);g.onsuccess=()=>res(g.result);g.onerror=()=>rej(g.error);});}
async function saveBlob(blob,name){ // 指定了目录则存入该目录，否则走普通下载
  if(dirHandle){
    try{
      if(await dirHandle.queryPermission({mode:'readwrite'})!=='granted')
        if(await dirHandle.requestPermission({mode:'readwrite'})!=='granted')throw 0;
      const fh=await dirHandle.getFileHandle(name,{create:true});
      const w=await fh.createWritable();await w.write(blob);await w.close();
      toast('💾 '+t('Saved')+': '+name);return;
    }catch(err){/* 权限被拒/失败 → 退回普通下载 */}
  }
  dl(URL.createObjectURL(blob),name);
}
const REPO='1000sbin/moa-goods-maker'; // 用于检查更新的仓库
const APP_VER='2.0.0'; // 发布时与版本徽标一同更新
function verCmp(a,b){ // 'v1.5.7' vs '1.4.6' → 1/0/-1
  const pa=String(a).replace(/^v/,'').split('.').map(n=>parseInt(n)||0);
  const pb=String(b).replace(/^v/,'').split('.').map(n=>parseInt(n)||0);
  for(let i=0;i<Math.max(pa.length,pb.length);i++){
    const d=(pa[i]||0)-(pb[i]||0);
    if(d)return d>0?1:-1;
  }
  return 0;
}
function isWinInstaller(){ // Electron Windows 安装版由 electron-updater 自动处理 → 无需横幅
  try{
    const ua=navigator.userAgent||'';
    if(!/Electron/i.test(ua))return false;      // 网页浏览器始终显示横幅
    if(!/Windows/i.test(ua))return false;       // Mac·Linux 用横幅提示
    return !/portable/i.test(location.href);    // portable 版无法自动更新 → 显示横幅
  }catch(e){return false;}
}
async function checkUpdate(){ // 静默检查 — 失败也不影响应用运行
  if(isWinInstaller())return; // 由自动更新代为提示
  try{
    const today=new Date().toISOString().slice(0,10);
    const cache=JSON.parse(localStorage.getItem('moa_upd_cache')||'null');
    let latest=null,url=null;
    if(cache&&cache.day===today&&cache.tag){ // 今天已查询过 — 可省略 API，但'判断'每次都要做（版本可能已变）
      latest=cache.tag;url=cache.url;
    }else{
      const r=await fetch(`https://api.github.com/repos/${REPO}/releases/latest`,{headers:{'Accept':'application/vnd.github+json'}});
      if(!r.ok)return;
      const j=await r.json();
      latest=j.tag_name||j.name;url=j.html_url;
      if(latest)localStorage.setItem('moa_upd_cache',JSON.stringify({day:today,tag:latest,url}));
    }
    if(!latest||verCmp(latest,APP_VER)<=0)return; // 已是最新或相同则静默
    if(localStorage.getItem('moa_upd_hide')===String(latest))return; // 已选择不再提示此版本
    $('updMsg').innerHTML=`🍓 <b>${latest}</b> ${t('is out')}`;
    $('updGo').href=url||`https://github.com/${REPO}/releases/latest`;
    $('updGo').textContent=t('Get it');
    $('updLater').onclick=()=>{localStorage.setItem('moa_upd_hide',String(latest));$('updBanner').style.display='none';};
    $('updBanner').style.display='flex';
  }catch(e){/* 离线·API 受限 — 忽略 */}
}
window.moaCheckUpdate=()=>{localStorage.removeItem('moa_upd_cache');localStorage.removeItem('moa_upd_hide');return checkUpdate();}; // 供手动重新检查
setTimeout(checkUpdate,1500); // 应用加载后留出余量再执行
function toast(msg){const el=$('spin');el.textContent=msg;el.style.display='inline';clearTimeout(toast._t);toast._t=setTimeout(()=>{el.style.display='none';el.textContent='🍓 '+t('Computing cutline…');},1800);}
function crc32(buf){ // PNG 块 CRC（标准多项式 0xEDB88320）
  let t=crc32._t;
  if(!t){t=crc32._t=new Uint32Array(256);
    for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0;}}
  let c=0xFFFFFFFF;
  for(let i=0;i<buf.length;i++)c=t[(c^buf[i])&0xFF]^(c>>>8);
  return (c^0xFFFFFFFF)>>>0;
}
async function pngWithDpi(blob){ // 向 PNG 注入 pHYs（分辨率）块 — canvas toBlob 不写入 DPI
  try{
    const src=new Uint8Array(await blob.arrayBuffer());
    if(!(src[0]===0x89&&src[1]===0x50))return blob;
    const ppm=Math.round((+$('dpi').value||300)/0.0254); // px per meter
    const data=new Uint8Array(9);
    const dv=new DataView(data.buffer);
    dv.setUint32(0,ppm);dv.setUint32(4,ppm);data[8]=1; // unit=meter
    const type=new Uint8Array([0x70,0x48,0x59,0x73]); // 'pHYs'
    const body=new Uint8Array(4+9);body.set(type);body.set(data,4);
    const chunk=new Uint8Array(4+4+9+4);
    const cv=new DataView(chunk.buffer);
    cv.setUint32(0,9);chunk.set(type,4);chunk.set(data,8);
    cv.setUint32(17,crc32(body));
    // 插在 IHDR(8+25) 之后 — 已有 pHYs 则替换
    let ins=8+25,rm=0;
    let i=8;
    while(i+8<src.length){
      const len=(src[i]<<24|src[i+1]<<16|src[i+2]<<8|src[i+3])>>>0;
      const t2=String.fromCharCode(src[i+4],src[i+5],src[i+6],src[i+7]);
      if(t2==='pHYs'){ins=i;rm=12+len;break;}
      if(t2==='IDAT')break;
      i+=12+len;
    }
    const out=new Uint8Array(src.length-rm+chunk.length);
    out.set(src.subarray(0,ins),0);
    out.set(chunk,ins);
    out.set(src.subarray(ins+rm),ins+chunk.length);
    return new Blob([out],{type:'image/png'});
  }catch(e){return blob;}
}
function canvasBlob(c){return new Promise(res=>c.toBlob(b=>pngWithDpi(b).then(res),'image/png'));}
$('expPreview').onclick=()=>previewWithTags().toBlob(b=>pngWithDpi(b).then(b2=>saveBlob(b2,'preview.png')),'image/png');

function loadScript(globalName,url){
  return window[globalName]?Promise.resolve(window[globalName]):new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=url;
    s.onload=()=>window[globalName]?res(window[globalName]):rej(new Error('Failed to load '+globalName));
    s.onerror=()=>rej(new Error('Failed to load '+globalName));document.head.appendChild(s);});
}
function loadAgPsd(){return loadScript('agPsd','https://cdn.jsdelivr.net/npm/ag-psd/dist/bundle.js');}
function loadJSZip(){return loadScript('JSZip','https://cdn.jsdelivr.net/npm/jszip@3/dist/jszip.min.js');}
function loadJsPdf(){return window.jspdf?Promise.resolve(window.jspdf):loadScript('jspdf','https://cdn.jsdelivr.net/npm/jspdf@2/dist/jspdf.umd.min.js');}
function showExpWarn(msg){$('psdWarn').textContent=msg;$('psdWarn').style.display='block';}

$('expZip').onclick=async()=>{
  $('psdWarn').style.display='none';
  let JSZip;try{JSZip=await loadJSZip();}catch(_){showExpWarn('Could not load the ZIP module (internet required).');return;}
  const zip=new JSZip();
  if(multiBoardMode()){await exportZipBoard(zip);return;} // 多个 item 放在一张画板上
  const backingAsArtZip=keepCustomColors()&&$('whiteLayer').checked;
  for(const part of exportParts()){
    const dir=part.name?part.name+'/':''; // 若为单独画板，则分到 主体/ · 底座/ 目录
    const [dsg,cut,wht,prv]=withDoc(part,()=>[
      backingAsArtZip?null:layerCanvas('design'),
      layerCanvas('cut'),
      $('whiteLayer').checked?whiteLayerCanvas():null,
      previewWithTags()]);
    if(dsg)zip.file(dir+'design.png',await canvasBlob(dsg)); // 与 刀线.png 保持同一坐标系（叠加时才能对齐）
    zip.file(dir+'cutline.png',await canvasBlob(cut));
    if(wht)zip.file(dir+(backingAsArtZip?'backing_print.png':'white.png'),await canvasBlob(wht));
    zip.file(dir+'preview.png',await canvasBlob(prv));
  }
  const blob=await zip.generateAsync({type:'blob'});
  saveBlob(blob,'goods_cutline.zip');
};

function customWhiteGuard(){ // 导出通用：上传的白墨为空时提示并中止
  if(!$('whiteLayer').checked||!customWhiteEmpty())return true;
  showExpWarn('⚠ '+t('No opaque pixels found in your uploaded white layer. Export was stopped instead of silently falling back to auto white — re-upload the file or press ✕ Back to auto.'));
  return false;
}
const hex2rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
// 以当前 item(S)·当前画板(docRect)为准绘制 PDF 的某一页。kind: 'design'|'cut'|'white'
// 合版（多个 item 一张画板）时，在同一页上为每个 item 平移画板原点后多次调用此函数。
function pdfDrawPage(doc,kind,o){
  o=o||{};
  const R=docRect();
  const wMm=R.w/S.pxmm,hMm=R.h/S.pxmm;
  const mmx=v=>(v-R.x)/S.pxmm, mmy=v=>(v-R.y)/S.pxmm, mmr=v=>v/S.pxmm; // 以画板原点为基准
  const backingAsArt=keepCustomColors()&&$('whiteLayer').checked;
  if(kind==='design'){
    if(backingAsArt){
      doc.addImage(whiteLayerCanvas().toDataURL('image/png'),'PNG',0,0,wMm,hMm); // 画板（实际印刷物，保留原色）
    }else{ // 图像 — 页面尺寸即画板尺寸，对象只按图形区域原位插入（AI 中只选中图形）
      const dr=designRect();
      const dc2=document.createElement('canvas');dc2.width=dr.w;dc2.height=dr.h;
      dc2.getContext('2d').drawImage(layerCanvas('design'),-(dr.x-R.x),-(dr.y-R.y));
      doc.addImage(dc2.toDataURL('image/png'),'PNG',mmx(dr.x),mmy(dr.y),dr.w/S.pxmm,dr.h/S.pxmm);
    }
    return;
  }
  const cm=$('cutColorMode').value;
  const setCut=()=>{
    if(cm==='m100')doc.setDrawColor(0,1,0,0); // CMYK M100
    else if(cm==='c100')doc.setDrawColor(1,0,0,0);
    else if(cm==='k100')doc.setDrawColor(0,0,0,1);
    else{const [r2,g2,b2]=hex2rgb($('cutcol').value);doc.setDrawColor(r2,g2,b2);}
  };
  const drawLoopVec=l=>{ // 用曲线贝塞尔绘制（在 AI 中打开为平滑路径）
    const knots=toBezierKnots(loopForPath(l),l);if(knots.length<2)return;
    const P=k=>k.points,n=knots.length;
    const ops=[{op:'m',c:[mmx(P(knots[0])[2]),mmy(P(knots[0])[3])]}];
    for(let i=0;i<n;i++){
      const a=P(knots[i]),b=P(knots[(i+1)%n]);
      ops.push({op:'c',c:[mmx(a[4]),mmy(a[5]),mmx(b[0]),mmy(b[1]),mmx(b[2]),mmy(b[3])]});
    }
    ops.push({op:'h'});
    doc.path(ops);doc.stroke();
  };
  if(kind==='cut'){ // 刀线 — 真正的矢量路径（在 Illustrator 中作为路径打开，可用于切割机）
    doc.setLineWidth(+$('cutw').value);setCut();
    if(docWantsMain())S.loops.forEach(drawLoopVec);
    if(docWantsBase())S.baseLoops.forEach(drawLoopVec);
    if(hasHole()&&docWantsMain())for(const h of S.holes)doc.circle(mmx(h.x),mmy(h.y),mmr(holeRPx(h)),'S');
    const slv=docWantsMain()?shapeLoop():null;
    if(slv){const [sr,sg,sb]=hex2rgb($('shapeCol').value);doc.setDrawColor(sr,sg,sb);drawLoopVec(slv);setCut();}
    const fr=fullCutRect();if(fr)doc.rect(mmx(fr.x),mmy(fr.y),fr.w/S.pxmm,fr.h/S.pxmm,'S'); // 画板外框全切
    return;
  }
  if(kind==='white'&&$('whiteLayer').checked&&!backingAsArt){ // 白墨（白版）— 纯色时用矢量面，有渐变时用图像以保留浓度
    const ic=$('whiteInkCol').value;
    const icBright=parseInt(ic.slice(1,3),16)>244&&parseInt(ic.slice(3,5),16)>244&&parseInt(ic.slice(5,7),16)>244;
    const pdfWhiteCol=(icBright&&!isStickerType())?$('whiteCol').value:ic; // 纯白在屏幕上看不见，故用标识色（贴纸背景保留印刷色）
    const wFmt=$('whiteFormat').value;
    const wGrad=whiteHasGradient()||keepCustomColors(); // 彩色画板也用栅格以保留颜色
    if(wGrad&&wFmt!=='raster'&&o.warnRaster&&!(o.warned&&o.warned.done)){toast('🎨 '+t('Gradient white detected — exported as image (density) instead of path'));if(o.warned)o.warned.done=true;} // 方案 B：保留栅格降级，但给出提示
    const wl=(wGrad||wFmt==='raster')?[]:whiteVectorLoops();
    if(wl.length&&doc.path&&doc.fillEvenOdd){
      const [wr,wg,wb]=hex2rgb(pdfWhiteCol);doc.setFillColor(wr,wg,wb);
      const ops=[];
      for(const l of wl){
        const knots=withWhiteFit(()=>toBezierKnots(loopForPath(l),l)); // 应用白墨简化设置
        if(knots.length<2)continue;
        const P=k2=>k2.points,n2=knots.length;
        ops.push({op:'m',c:[mmx(P(knots[0])[2]),mmy(P(knots[0])[3])]});
        for(let i=0;i<n2;i++){
          const a=P(knots[i]),b=P(knots[(i+1)%n2]);
          ops.push({op:'c',c:[mmx(a[4]),mmy(a[5]),mmx(b[0]),mmy(b[1]),mmx(b[2]),mmy(b[3])]});
        }
        ops.push({op:'h'});
      }
      doc.path(ops);doc.fillEvenOdd();
    }else{ // 降级：栅格
      doc.addImage(whiteLayerCanvas(pdfWhiteCol).toDataURL('image/png'),'PNG',0,0,wMm,hMm);
    }
  }
}
$('expPdf').onclick=async()=>{
  $('psdWarn').style.display='none';
  if(!customWhiteGuard())return;
  let jspdfNS;try{jspdfNS=await loadJsPdf();}catch(_){showExpWarn('Could not load the PDF module (internet required).');return;}
  const {jsPDF}=jspdfNS;
  if(multiBoardMode()){await exportPdfBoard(jsPDF);return;} // 多个 item 放在一张画板上
  const parts=exportParts();
  const p0=parts[0];
  const doc=new jsPDF({unit:'mm',format:[p0.w/S.pxmm,p0.h/S.pxmm],orientation:p0.w>p0.h?'landscape':'portrait'});
  const backingAsArt=keepCustomColors()&&$('whiteLayer').checked; // 贴纸+彩色画板：画板本身即印刷物 — 省略用于识别的设计页
  if(backingAsArt)toast('🎨 '+t('The backing is the print design — the detection-only image page was omitted'));
  let firstPage=true;
  for(const part of parts){
    withDoc(part,()=>{
      const R=docRect();const wMm=R.w/S.pxmm,hMm=R.h/S.pxmm;
      const newPage=()=>{if(firstPage){firstPage=false;return;}doc.addPage([wMm,hMm],wMm>hMm?'landscape':'portrait');};
      newPage();pdfDrawPage(doc,'design');
      newPage();pdfDrawPage(doc,'cut');
      if($('whiteLayer').checked&&!backingAsArt){newPage();pdfDrawPage(doc,'white',{warnRaster:part===parts[0]});}
    });
  }
  saveBlob(doc.output('blob'),'goods_cutline.pdf');
};


// ===== 矢量路径导出辅助 =====
function rdp(pts,eps){ // Ramer–Douglas–Peucker — 在保持裁切精度的前提下减少点数
  if(pts.length<3)return pts;
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
  const stack=[[0,pts.length-1]];
  while(stack.length){
    const [a,b]=stack.pop();
    let dmax=0,idx=-1;
    const ax=pts[a][0],ay=pts[a][1],bx=pts[b][0],by=pts[b][1];
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy)||1e-9;
    for(let i=a+1;i<b;i++){
      const d=Math.abs(dy*pts[i][0]-dx*pts[i][1]+bx*ay-by*ax)/len;
      if(d>dmax){dmax=d;idx=i;}
    }
    if(dmax>eps&&idx>0){keep[idx]=1;stack.push([a,idx],[idx,b]);}
  }
  return pts.filter((_,i)=>keep[i]);
}
function rdpClosed(pts,eps){ // 闭合环：以最远点分界拆成两条开放链分别简化（防止退化）
  if(pts.length<5)return pts.slice();
  let far=1,fd=-1;
  for(let i=1;i<pts.length;i++){const d=(pts[i][0]-pts[0][0])**2+(pts[i][1]-pts[0][1])**2;if(d>fd){fd=d;far=i;}}
  const a=pts.slice(0,far+1);
  const b=pts.slice(far);b.push(pts[0]);
  const ra=rdp(a,eps),rb=rdp(b,eps);
  return ra.slice(0,-1).concat(rb.slice(0,-1));
}
function loopForPath(l){ // 整理闭合环 + 轻度规整（锚点数由曲线拟合的 tol 决定）
  const pts=(l.length>2&&l[0][0]===l[l.length-1][0]&&l[0][1]===l[l.length-1][1])?l.slice(0,-1):l.slice();
  return rdpClosed(pts,0.4);
}