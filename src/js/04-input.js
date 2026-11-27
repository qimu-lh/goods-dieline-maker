// ===== 输入 =====
async function openImages(multiple,pickerId){ // 新版文件选择器 — 浏览器会记住上次打开的文件夹
  if(window.showOpenFilePicker){
    try{
      const hs=await showOpenFilePicker({id:pickerId,multiple,types:[{description:'Images',accept:{'image/*':['.png','.jpg','.jpeg','.webp','.gif']}}]});
      return Promise.all(hs.map(h=>h.getFile()));
    }catch(err){return null;} // 取消
  }
  return new Promise(res=>{ // 降级方案(Android·iOS·Firefox·Safari)：每个选择器用独立 input — 本图/白墨/底座共用一个 input 时，重选同一文件不触发 change，会被静默忽略
    let inp=document.getElementById('fb_'+pickerId);
    if(!inp){inp=document.createElement('input');inp.type='file';inp.id='fb_'+pickerId;inp.accept='image/*';inp.hidden=true;inp.multiple=!!multiple;document.body.appendChild(inp);}
    inp.value=''; // 清空上次选择 → 重选同一文件也能触发 change
    inp.onchange=e=>{const fs=[...e.target.files];e.target.value='';res(fs);};
    inp.click();
  });
}
$('pick').onclick=$('drop').onclick=async()=>{const fs=await openImages(true,'goods-img');if(fs&&fs.length)addImagesAsItems(fs);}; // 多张图 → 多个 item
$('file').onchange=e=>{if(e.target.files[0])loadImage(e.target.files[0]);};
['dragenter','dragover'].forEach(ev=>$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.add('hover');}));
['dragleave','drop'].forEach(ev=>$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.remove('hover');}));
$('drop').addEventListener('drop',e=>{const fs=e.dataTransfer.files;if(fs&&fs.length)addImagesAsItems(fs);});

// PNG pHYs / JPEG JFIF 密度解析 — 按各格式公开规范手写实现
async function detectDpi(file){ // 从 PNG pHYs / JPEG JFIF 读取已保存的 DPI（自动沿用 Clip Studio 等原稿分辨率）
  try{
    const buf=new Uint8Array(await file.arrayBuffer());
    if(buf[0]===0x89&&buf[1]===0x50){ // PNG
      let i=8;
      while(i+8<buf.length){
        const len=(buf[i]<<24|buf[i+1]<<16|buf[i+2]<<8|buf[i+3])>>>0;
        const type=String.fromCharCode(buf[i+4],buf[i+5],buf[i+6],buf[i+7]);
        if(type==='pHYs'&&len>=9){
          const ppuX=(buf[i+8]<<24|buf[i+9]<<16|buf[i+10]<<8|buf[i+11])>>>0;
          const unit=buf[i+16];
          if(unit===1&&ppuX>0)return Math.round(ppuX*0.0254);
          return null;
        }
        if(type==='IDAT')break;
        i+=12+len;
      }
    }else if(buf[0]===0xFF&&buf[1]===0xD8){ // JPEG JFIF
      let i=2;
      while(i+4<buf.length){
        if(buf[i]!==0xFF)break;
        const m=buf[i+1],len=(buf[i+2]<<8|buf[i+3]);
        if(m===0xE0&&len>=16&&String.fromCharCode(buf[i+4],buf[i+5],buf[i+6],buf[i+7])==='JFIF'){
          const unit=buf[i+11],dx=(buf[i+12]<<8|buf[i+13]);
          if(unit===1&&dx>0)return dx;
          if(unit===2&&dx>0)return Math.round(dx*2.54);
          return null;
        }
        if(m===0xDA)break;
        i+=2+len;
      }
    }
  }catch(e){}
  return null;
}
function loadImage(file,done){ // done：计算完成后调用（用于多张顺序加载 — 此时不用延迟 recompute，改为立即计算）
  S.name=(file&&file.name)||S.name;
  detectDpi(file).then(d=>{
    if(d&&d>=72&&d<=1200&&+$('dpi').value!==d){
      $('dpi').value=d;S.dpiDetected=d;
      if(S.img){presetSizes();recompute(true);}
    }else if(d)S.dpiDetected=d;
  });
  const img=new Image();img.onload=()=>{
  if(S.kind==='plate'&&S.plate){S.plate.art=img;rebuildPlate(S);computeCore(true);fitAndRender();updateInfo();renderPlatePanel();renderItemBar();if(done)done();return;} // 板型：放进板里的图
  S.rot=0;setRotUI();setArtSource(img,img.naturalWidth,img.naturalHeight);S.holeOffs={};S.holeList=[];S._holesInit=false;S._holeSeq=0;S.earOffs={};S.selKind=null;S.selSet=new Set();S.customWhite=null;$('whiteUpRow').style.display='none';$('whiteUpRow').classList.add('hide');
  S.tabOffs={};S.imgOffX=0;S.imgOffY=0;S.shapePlaced=false;
  if(S.moveTabMode){S.moveTabMode=false;setTabBtnUI();}
  $('drop').style.display='none';view.style.display='block';$('stageInfo').style.display='block';$('sizeInfo').style.display='block';$('sizeCtrl').style.display='block';
  ['expPsd','expZip','expPdf','expSvg','expPreview','batchPick'].forEach(id=>$(id).disabled=false);
  presetSizes();
  // 上传后就把一张图里的多个设计拉开间距（与「一键生成尺寸」共用同一套排版）。
  // 必须先 computeCore 拿到 srcMaskData；拉开会重建刀线，所以放在 fitAndRender 之前。
  S._spreadPending=true;
  if(done){clearTimeout(timer);S._srcStamp=(S._srcStamp||0)+1;computeCore(true);flushPendingSpread();$('spin').style.display='none';fitAndRender();updateInfo();renderItemBar();done();}
  else{recompute(true);renderItemBar();}
  if(typeof goStep==='function')goStep(project.ui.step||2); // 解锁·刷新步骤轨
};img.src=URL.createObjectURL(file);}

function applyRotation(){ // 旋转原图后烤入 S.img。之后流水线（蒙版·刀线·白墨·导出）无需知道旋转。
  if(!S.imgOrig){S.img=null;return;}
  const bump=()=>{S._srcStamp=(S._srcStamp||0)+1;S._maskCache=null;S._whitePrevC=null;};
  const a=((+S.rot||0)%360+360)%360;
  if(a===0){S.img=S.imgOrig;S.W=S.oW;S.H=S.oH;bump();return;}
  const oW=S.oW,oH=S.oH,r=a*Math.PI/180;
  const quarter=(a%90===0)?Math.round(a/90):0;   // 1·2·3 = 90·180·270°
  const W=quarter?((quarter%2)?oH:oW):Math.max(1,Math.round(oW*Math.abs(Math.cos(r))+oH*Math.abs(Math.sin(r))));
  const H=quarter?((quarter%2)?oW:oH):Math.max(1,Math.round(oW*Math.abs(Math.sin(r))+oH*Math.abs(Math.cos(r))));
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const cx=cv.getContext('2d');
  cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';
  // 直角旋转用整数变换 — 完全不做插值，外轮廓与原图逐像素一致
  if(quarter===1)cx.setTransform(0,1,-1,0,oH,0);
  else if(quarter===2)cx.setTransform(-1,0,0,-1,oW,oH);
  else if(quarter===3)cx.setTransform(0,-1,1,0,0,oW);
  else{cx.translate(W/2,H/2);cx.rotate(r);cx.translate(-oW/2,-oH/2);}
  cx.drawImage(S.imgOrig,0,0);
  S.img=cv;S.W=W;S.H=H;bump();
}
function setRotUI(){const v=+S.rot||0;$('rot').value=v;$('rotSl').value=v;}
function setRot(v,live){
  let a=+v; if(!isFinite(a))a=0;
  a=Math.max(-180,Math.min(180,Math.round(a*2)/2));
  if(a!==(+S.rot||0)){S.sizeScale=1;S._sizeSrc=null;} // 旋转后以新图为基准，避免累计倍率重复套用
  S.rot=a; setRotUI();
  if(!S.imgOrig)return;
  applyRotation(); presetSizes(); recompute(true,live?90:30);
}
function setArtSource(img,w,h){ // 替换原图（保留旋转角度）
  S.imgOrig=img;S.oW=w;S.oH=h;S._sizeSrc=null;S.sizeScale=1;S._spreadLayout=false;applyRotation(); // 新图从原始比例开始
}
function presetSizes(){
  S.pxmm=(+$('dpi').value||300)/25.4;
  const wmm=tomm(S.W);
  $('baseW').value=Math.round(Math.min(140,Math.max(15,wmm*0.55)));
  $('tabW').value=Math.round(Math.min(60,Math.max(8,wmm*0.22)));
}
