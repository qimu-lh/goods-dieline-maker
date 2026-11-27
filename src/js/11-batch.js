// ===== 批量处理 =====
function loadImageFile(file){return new Promise((res,rej)=>{
  const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src=URL.createObjectURL(file);});}
function safeName(name){return name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_');}
$('batchPick').onclick=async()=>{const fs=await openImages(true,'goods-batch');if(fs&&fs.length)runBatch(fs);};
$('batchFiles').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)runBatch(files);};
async function runBatch(files){
  if(!files.length)return;
  let JSZip;try{JSZip=await loadJSZip();}catch(_){showExpWarn('Could not load the ZIP module (internet required).');return;}
  const st=$('batchStatus');st.style.display='block';
  // 备份当前状态
  const bak={imgOrig:S.imgOrig,oW:S.oW,oH:S.oH,imgOffX:S.imgOffX,imgOffY:S.imgOffY,tabOffs:S.tabOffs,
    holeOffs:S.holeOffs,holeList:S.holeList,_holesInit:S._holesInit,_holeSeq:S._holeSeq,earOffs:S.earOffs};
  const zip=new JSZip();
  const withWhite=$('whiteLayer').checked;
  for(let i=0;i<files.length;i++){
    st.innerHTML=`Processing… <b>${i+1} / ${files.length}</b> (${files[i].name})`;
    await new Promise(r=>setTimeout(r,20)); // 留出 UI 刷新的间隙
    try{
      const img=await loadImageFile(files[i]);
      setArtSource(img,img.naturalWidth,img.naturalHeight); // 旋转角度对全部统一应用
      S.imgOffX=0;S.imgOffY=0;S.tabOffs={};S.holeOffs={};S.holeList=[];S._holesInit=false;S._holeSeq=0;S.earOffs={};
      computeCore(true);
      const folder=zip.folder(safeName(files[i].name));
      folder.file('design.png',await canvasBlob(layerCanvas('design')));
      folder.file('cutline.png',await canvasBlob(layerCanvas('cut')));
      folder.file('cutline.svg',buildSvgString());
      if(withWhite)folder.file('white.png',await canvasBlob(whiteLayerCanvas()));
      folder.file('preview.png',await canvasBlob(layerCanvas('preview')));
    }catch(err){
      zip.file(safeName(files[i].name)+'_error.txt','Failed: '+err.message);
    }
  }
  st.innerHTML='Compressing ZIP…';
  const blob=await zip.generateAsync({type:'blob'});
  saveBlob(blob,'goods_batch.zip');
  // 恢复最初的图像状态
  S.imgOrig=bak.imgOrig;S.oW=bak.oW;S.oH=bak.oH;applyRotation();
  S.imgOffX=bak.imgOffX;S.imgOffY=bak.imgOffY;
  S.tabOffs=bak.tabOffs;S.holeOffs=bak.holeOffs;S.holeList=bak.holeList;S._holesInit=bak._holesInit;S._holeSeq=bak._holeSeq;S.earOffs=bak.earOffs;
  if(S.img){computeCore(false);fitAndRender();updateInfo();}
  st.innerHTML=`Done! <b>${files.length}</b> file(s) processed · ZIP download started.`;
};

