// ===== 向导（7 步） =====
// 把原面板的各组搬进分步页面（处理器·id 保持不变）。步骤可自由跳转，上传图像前第 3 步起锁定。
//   1 产品 → 2 类型·图像 → 3 刀线 → 4 部件与尺寸（贴纸无） → 5 白墨 → 6 配件 → 7 保存
const WIZ_STEPS=[
  {n:1,t:'Product',s:'Sticker / Acrylic / Assembly'},
  {n:2,t:'Type · Image',s:'Goods type and artwork'},
  {n:3,t:'Cutline',s:'Margin · smoothing'},
  {n:4,t:'Parts & Size',s:'Holes · tabs · shapes · size'},
  {n:5,t:'White',s:'Backing · background'},
  {n:6,t:'Accessories',s:'Drag hardware onto art'},
  {n:7,t:'Export',s:'PDF · PSD · SVG'},
];
const PRODUCT_TYPES={sticker:['sticker','sheet'],acrylic:['ring_hole','ring_tab','stand','stand_nb','korotto','acrylic'],assembly:[]};
function typeKey(b){return b.dataset.t+(b.dataset.nb==='1'?'_nb':'');}

function buildWizard(){
  const panel=$('panelLeft');if(!panel||$('rail'))return;
  // 查找分组（按 id — 即使标记顺序变化也安全）
  const G=id=>{const el=$(id);return el?el.closest('.grp'):null;};
  const groups={
    image:G('file'),types:G('types'),
    cut:G('offset'),detect:G('bgmode'),tidy:G('gapClose'),size:G('sizeGenAll'),
    hole:$('holeGroup'),korotto:G('korottoMode'),stand:G('tabW'),shape:$('shapeGroup'),
    white:G('whiteLayer'),exp:G('expPdf'),batch:G('batchPick'),
  };
  // 步骤页面
  const pages={};
  for(const st of WIZ_STEPS){const d=document.createElement('div');d.className='step-page';d.id='step'+st.n;pages[st.n]=d;}
  // 1 产品
  const ko=(k)=>`<span data-i18n="${k}">${t(k)}</span>`;
  pages[1].innerHTML=`<div class="grp"><h3>${ko('What are we making?')}</h3>
    <div class="products" id="products">
      <button data-p="sticker"><b>✄</b>${ko('Sticker')}</button>
      <button data-p="acrylic"><b>◇</b>${ko('Acrylic')}</button>
      <button data-p="assembly"><b>▣</b>${ko('Assembly goods')}</button>
    </div>
    <div class="hint" id="productHint">${ko('Just pick the big category. Details come next.')}</div></div>`;
  const put=(n,...gs)=>{for(const g of gs)if(g)pages[n].appendChild(g);};
  put(2,groups.types,groups.image);
  put(3,groups.cut,groups.detect,groups.tidy);
  put(4,groups.hole,groups.korotto,groups.stand,groups.shape,groups.size);
  put(5,groups.white);
  const acc=$('accGroup');
  if(acc)pages[6].appendChild(acc); // 配件面板只在第 6 步出现
  put(7,groups.exp,groups.batch);
  if(groups.batch)groups.batch.classList.add('hide'); // 由 item 列表替代（因处理器引用而保留在 DOM 中）
  // 若有未能放进页面的分组，则放在最后一步末尾（避免消失）
  panel.querySelectorAll('.tabpage .grp').forEach(g=>pages[WIZ_STEPS.length].appendChild(g));
  // 组装成品说明（第 2 步）
  const asm=document.createElement('div');asm.className='hide';asm.id='assemblyHint';
  asm.innerHTML=`<div class="types" id="assemblyPresets">${Object.entries(ASSEMBLY).map(([k,v])=>`<button data-asm="${k}"><b>▣</b>${ko(v.name)}<span class="s">${ko(v.desc)}</span></button>`).join('')}</div>
    <div class="hint">${ko('Picking a product creates plate and art items. Select an art item below and upload its image.')}</div>`;
  groups.types.appendChild(asm);
  asm.addEventListener('click',e=>{const b=e.target.closest('button[data-asm]');if(!b)return;[...$('assemblyPresets').children].forEach(x=>x.classList.toggle('on',x===b));applyAssemblyPreset(b.dataset.asm);renderRail();});
  // 重建面板
  const tabs=$('tabs');if(tabs)tabs.remove();
  panel.querySelectorAll('.tabpage').forEach(tp=>tp.remove());
  for(const st of WIZ_STEPS)panel.appendChild(pages[st.n]);
  const nav=document.createElement('div');nav.className='wiz-nav';nav.innerHTML=`<button class="btn ghost" id="wizPrev">${ko('Back')}</button><button class="btn primary" id="wizNext">${t('Next')}</button>`;
  panel.appendChild(nav);
  $('wizPrev').onclick=()=>goStep(prevStep());$('wizNext').onclick=()=>goStep(nextStep());
  // 步骤轨
  const rail=document.createElement('nav');rail.className='rail';rail.id='rail';
  rail.innerHTML=`<div class="rail-steps" id="railSteps" data-lbl="${t('Make')}"></div><div class="rail-foot" id="railFoot"></div>`;
  panel.parentElement.insertBefore(rail,panel);
  buildRailFoot();
  const credit=document.querySelector('footer.credit'),tb=$('titlebar');if(credit&&tb)tb.appendChild(credit); // 版权信息放在标题栏右侧
  if(window.moa&&window.moa.isElectron){document.body.classList.add('electron');if(window.moa.platform==='darwin')document.body.classList.add('mac');}
  // 产品按钮
  $('products').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');if(!b)return;setProduct(b.dataset.p);goStep(2);});
  $('railSteps').addEventListener('click',e=>{const b=e.target.closest('button[data-step]');if(!b||b.classList.contains('lock'))return;goStep(+b.dataset.step);});
  // 初始：按当前类型推断产品（兼容既有用户流程与测试）
  if(!project.product)project.product=inferProduct(S.type);
  goStep(project.ui.step||1);
}
function inferProduct(type){return (type==='sticker'||type==='sheet')?'sticker':'acrylic';}
function setProduct(p){
  project.product=p;
  document.querySelectorAll('#products button').forEach(b=>b.classList.toggle('on',b.dataset.p===p));
  const allowed=PRODUCT_TYPES[p]||[];
  const btns=[...$('types').children];
  btns.forEach(b=>b.classList.toggle('hide',!allowed.includes(typeKey(b))));
  $('assemblyHint').classList.toggle('hide',p!=='assembly');
  const cur=btns.find(b=>b.classList.contains('on'));
  if(allowed.length&&(!cur||!allowed.includes(typeKey(cur)))){const first=btns.find(b=>allowed.includes(typeKey(b)));if(first)first.click();}
  refreshStepVisibility();
}
// 第 4 步：贴纸不量尺寸；第 6 步配件/五金仅钥匙扣产品显示（通用产品不出现该选项）。
function stepHidden(n){
  if(n===4&&project.product==='sticker')return true;
  if(n===6&&!isKeyringType())return true;
  return false;
}
// 类型/产品/item 切换后：若当前步变成隐藏步则自动跳到相邻可见步，否则只重绘导航。
function refreshStepVisibility(){
  const n=project.ui.step||1;
  if(stepHidden(n))goStep(n);else renderRail();
}
function stepLocked(n){return n>=3&&!project.items.some(i=>i.img);}
function stepDone(n){
  if(n===1)return !!project.product;
  if(n===2)return project.items.some(i=>i.img);
  return n<(project.ui.step||1);
}
function nextStep(){let n=(project.ui.step||1);do{n++;}while(n<=WIZ_STEPS.length&&stepHidden(n));return Math.min(n,WIZ_STEPS.length);}
function prevStep(){let n=(project.ui.step||1);do{n--;}while(n>=1&&stepHidden(n));return Math.max(n,1);}
function goStep(n){
  if(stepHidden(n))n=n<(project.ui.step||1)?prevStep():nextStep();
  if(stepLocked(n))n=2;
  project.ui.step=n;
  document.querySelectorAll('.step-page').forEach(p=>p.classList.toggle('on',p.id==='step'+n));
  if(n===3&&typeof renderPlatePanel==='function')renderPlatePanel();
  if(n===6&&typeof renderAccessories==='function'){try{renderAccessories();}catch(e){}}
  if($('wizPrev'))$('wizPrev').disabled=n===1;
  if($('wizNext')){const last=n===WIZ_STEPS.length;$('wizNext').textContent=last?t('Done'):t('Next');$('wizNext').disabled=last||stepLocked(nextStep());}
  if(n===1&&project.product)document.querySelectorAll('#products button').forEach(b=>b.classList.toggle('on',b.dataset.p===project.product));
  renderRail();
  const panel=$('panelLeft');if(panel)panel.scrollTop=0;
}
function renderRail(){
  const rs=$('railSteps');if(!rs)return;
  const cur=project.ui.step||1;
  rs.innerHTML=WIZ_STEPS.filter(s=>!stepHidden(s.n)).map(s=>{
    const done=stepDone(s.n)&&s.n!==cur,lock=stepLocked(s.n);
    let sub=t(s.s);
    if(s.n===1&&project.product)sub={sticker:t('Sticker'),acrylic:t('Acrylic'),assembly:t('Assembly goods')}[project.product];
    if(s.n===2&&project.product==='assembly'&&project.kind&&ASSEMBLY[project.kind])sub=t(ASSEMBLY[project.kind].name);
    else if(s.n===2&&S&&S.img){const on=$('types').querySelector('button.on');sub=on?on.textContent.replace(/^./,'').trim():sub;}
    if(s.n===5)sub=project.product==='sticker'?t('Background'):t('White · Margin');
    return `<button data-step="${s.n}" class="${s.n===cur?'cur':''} ${done?'done':''} ${lock?'lock':''}"><span class="n">${done?'✓':s.n}</span><span><span class="t">${s.n===5&&project.product==='sticker'?t('Background'):t(s.t)}</span><span class="s">${sub}</span></span></button>`;
  }).join('');
}
function buildRailFoot(){
  const f=$('railFoot');if(!f)return;
  // 语言·主题从设置面板搬过来（处理器保留）
  const lang=$('langSel');const sw=document.querySelector('.theme-swatches');
  const ko=(k)=>`<span data-i18n="${k}">${t(k)}</span>`;
  f.innerHTML=`<div class="rf-lbl">${ko('Language')}</div><div class="seg lang" id="langSeg"></div><div id="rfLang"></div>
    <div class="seg" id="modeSeg" style="margin-top:8px"><button data-mode="light">☀ ${ko('Light')}</button><button data-mode="dark">☾ ${ko('Dark')}</button></div>
    <div class="rf-lbl">${ko('Accent color')}</div><div id="rfTheme"></div>
    <div class="rf-ver">${ko('Version')} <b>v${APP_VER}</b><button class="rf-upd" id="rfUpd">${ko('Check for updates')}</button></div>
    <div class="rf-note" id="rfNote"></div>
    <a class="rf-news" href="https://github.com/1000sbin/moa-goods-maker/releases" target="_blank" rel="noopener">${ko('News · Changelog')}</a>`;
  if(lang){$('rfLang').appendChild(lang);
    const names={en:'EN',zh:'中文'};
    const paint=()=>{$('langSeg').innerHTML=[...lang.options].map(o=>`<button data-l="${o.value}" class="${o.value===lang.value?'on':''}">${names[o.value]||o.textContent}</button>`).join('');};
    $('langSeg').onclick=e=>{const b=e.target.closest('button[data-l]');if(!b)return;lang.value=b.dataset.l;lang.dispatchEvent(new Event('change',{bubbles:true}));paint();};
    paint();}
  if(sw){$('rfTheme').appendChild(sw);}
  $('modeSeg').onclick=e=>{const b=e.target.closest('button[data-mode]');if(b)applyMode(b.dataset.mode);};
  applyMode(lsGet('goods-mode')||'light');
  $('rfUpd').onclick=()=>{$('rfNote').textContent=t('Checking…');window.moaCheckUpdate&&window.moaCheckUpdate();setTimeout(()=>{$('rfNote').textContent=($('updBanner').style.display==='flex')?t('A new version is available ↑'):t('You are on the latest version ✓');},2500);};
}
// 语言切换时重绘由 t() 生成的动态部分（静态文案由 data-ko 交给 applyLang 处理）
function refreshWizardLang(){
  if(!$('rail'))return;
  $('railSteps').dataset.lbl=t('Make');
  renderRail();goStep(project.ui.step||1);
  if(typeof applyType==='function')applyType();
  if(typeof renderItemBar==='function')renderItemBar();
  if(typeof renderPlatePanel==='function')renderPlatePanel();
  if(typeof updateInfo==='function'&&S.img&&project.ui.view==='draft')updateInfo();
}
buildWizard();
