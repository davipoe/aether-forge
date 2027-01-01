import {$,clamp,mix,smooth,uid,icon,mountIcons} from './utils.js';
import {DEFAULT,LORE,clone,normalizePlanet,worldClass,localConcept,DEFAULT_STAR,normalizeStar,emptyCivilizations} from './model.js';
import {createEngine} from './renderer.js';
import {createTools} from './editor.js';
mountIcons();
const STORE='aether-forge-v2';
let current=clone(DEFAULT), planets=[],star=clone(DEFAULT_STAR),storageAvailable=true;
try{
  const saved=JSON.parse(localStorage.getItem(STORE)||localStorage.getItem('aether-forge-v1')||'null');
  if(saved?.star)star=normalizeStar(saved.star);
  if(saved?.current)current=normalizePlanet(saved.current,DEFAULT,true);
  if(Array.isArray(saved?.planets))planets=saved.planets.map(p=>normalizePlanet(p,DEFAULT,true)).map(p=>({...p,id:p.id||uid()}));
  if(current.id&&!planets.some(p=>p.id===current.id))current.id=null;
}catch{storageAvailable=false;}
let mode='planet',loreKey='summary',activeTab='moldar',paused=false,saveTimer=0,systemDirty=true,engine=null,tools=null;
function persisted(){
  if(current.id){const i=planets.findIndex(p=>p.id===current.id);if(i>=0)planets[i]=clone(current);}
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    try{localStorage.setItem(STORE,JSON.stringify({version:2,current,planets,star}));storageAvailable=true;$('saveStatus').textContent='Salvo localmente';}
    catch{storageAvailable=false;$('saveStatus').textContent='Salvamento indisponível';$('panelFootInfo').textContent='Exporte para guardar';}
  },120);
}
function flushStorage(){try{localStorage.setItem(STORE,JSON.stringify({version:2,current,planets,star}));}catch{}}
window.addEventListener('pagehide',flushStorage);
function notify(message,error=false){const el=document.createElement('div');el.className='toast'+(error?' error':'');el.appendChild(document.createRange().createContextualFragment(icon(error?'warning':'check')));const t=document.createElement('span');t.textContent=message;el.appendChild(t);while($('toasts').children.length>=2)$('toasts').firstElementChild.remove();$('toasts').appendChild(el);setTimeout(()=>el.remove(),4200);}
function thumb(el,p){el.style.background='radial-gradient(ellipse at 29% 25%, '+p.landColor+' 0%, '+p.oceanColor+' 53%, #040610 100%)';el.style.outline='1px solid '+p.atmosphereColor+'50';}
function tempLabel(v){return Math.round(mix(-70,75,v))+' °C';}
function updateHUD(){
  $('hudKicker').textContent=mode==='planet'?(current.id?'Mundo em órbita':'Mundo em construção'):'Visão do sistema';
  $('worldName').textContent=mode==='planet'?current.name:'Sistema '+star.name;
  $('worldType').textContent=mode==='planet'?worldClass(current):((planets.length+(current.id?0:1))+' '+(planets.length+(current.id?0:1)===1?'mundo em órbita':'mundos em órbita'));
  const stats=mode==='planet'?[['water','Oceano',Math.round(current.oceanLevel*100)+'%'],['temp','Temperatura',tempLabel(current.temperature)],['cloud','Nuvens',Math.round(current.cloudDensity*100)+'%']]:[['system','Planetas',String(planets.length+(current.id?0:1))],['planet','Salvos',String(planets.length)],['sparkles','Estrela',star.name]];
  $('stats').replaceChildren();for(const [i,l,v] of stats){const item=document.createElement('div');item.className='stat';const label=document.createElement('div');label.className='stat-label';label.innerHTML=icon(i);label.append(document.createTextNode(l));const value=document.createElement('div');value.className='value';value.textContent=v;item.append(label,value);$('stats').append(item);}
  $('currentName').textContent=current.name;$('currentState').textContent=current.id?'Salvo no sistema solar':'Rascunho · Não adicionado ao sistema';thumb($('currentThumb'),current);
  $('addLabel').textContent=current.id?'Salvar alterações no sistema':'Adicionar ao sistema';
  $('saveCurrent').hidden=!!current.id;$('saveCurrent').style.display=current.id?'none':'flex';
  $('panelFootInfo').textContent=storageAvailable?'Three.js · WebGL':'Exporte para guardar';
}
const sliderDefs=[['oceanLevel','Nível do oceano',0,1,.01,'Terra firme','Mundo oceânico'],['temperature','Temperatura',0,1,.01,'Frio glacial','Calor extremo'],['cloudDensity','Densidade de nuvens',0,1,.01,'Céu limpo','Nuvens densas'],['stormIntensity','Tempestades',0,1,.01,'Calma','Superciclones'],['relief','Intensidade do relevo',0,1,.01,'Suave','Montanhoso'],['atmosphereDensity','Densidade atmosférica',0,1,.01,'Fina','Densa'],['cityDensity','Densidade urbana procedural',0,1,.01,'Isolada','Metrópoles'],['rotationSpeed','Velocidade de rotação',0,2,.05,'Estática','Rápida']];
for(const [key,label,min,max,step,lo,hi] of sliderDefs){
  const row=document.createElement('div');row.className='slider-group';row.innerHTML='<div class="slider-head"><label for="'+key+'">'+label+'</label><output id="'+key+'Value" for="'+key+'"></output></div><input id="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><small><span>'+lo+'</span><span>'+hi+'</span></small>';$('sliders').appendChild(row);
  $(key).addEventListener('input',e=>{current[key]=Number(e.target.value);syncSliders();change(['oceanLevel','temperature','relief','cityDensity'].includes(key)?'terrain':['cloudDensity','stormIntensity'].includes(key)?'cloud':'material');});
}
const colorDefs=[['landColor','Cor da terra'],['oceanColor','Cor do oceano'],['atmosphereColor','Cor da atmosfera']];
for(const [key,label] of colorDefs){const row=document.createElement('div');row.className='color-control';row.innerHTML='<input type="color" id="'+key+'"><label for="'+key+'">'+label+'</label><code id="'+key+'Value"></code>';$('colors').appendChild(row);$(key).addEventListener('input',e=>{current[key]=e.target.value;syncColors();change(key==='atmosphereColor'?'material':'terrain');});}
function syncSliders(){for(const [key,,min,max] of sliderDefs){const el=$(key);el.value=current[key];el.style.setProperty('--fill',100*(current[key]-min)/(max-min)+'%');$(key+'Value').textContent=key==='temperature'?tempLabel(current[key]):key==='rotationSpeed'?current[key].toFixed(2)+'×':Math.round(current[key]*100)+'%';}}
function syncColors(){for(const [key] of [...colorDefs,['ringColor']]){$(key).value=current[key];$(key+'Value').textContent=current[key].toUpperCase();}$('ringsToggle').setAttribute('aria-checked',String(current.rings));$('ringColorRow').style.display=current.rings?'flex':'none';}
$('ringsToggle').onclick=()=>{current.rings=!current.rings;syncColors();change('material');};
$('ringColor').oninput=e=>{current.ringColor=e.target.value;syncColors();change('material');};
$('detailQuality').onchange=e=>{current.quality=e.target.value;change('all');};
$('nightToggle').onclick=()=>{current.nightLights=!current.nightLights;$('nightToggle').setAttribute('aria-checked',String(current.nightLights));change('terrain');};
function selectTab(tab){activeTab=tab;$('appearanceActions').hidden=tab!=='appearance';document.querySelectorAll('.tab').forEach(el=>{const is=el.dataset.tab===tab;el.classList.toggle('active',is);el.setAttribute('aria-selected',is);el.tabIndex=is?0:-1;});document.querySelectorAll('.tab-page').forEach(el=>{el.hidden=el.id!==tab;el.classList.toggle('active',el.id===tab);});$('tabbody').scrollTop=0;if(tab==='system')renderSystemList();if(tab==='lore')syncLore();tools?.selectTab(tab);}
document.querySelectorAll('.tab').forEach(el=>el.onclick=()=>selectTab(el.dataset.tab));
document.querySelector('.tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=[...document.querySelectorAll('.tab')];let i=tabs.findIndex(t=>t===document.activeElement);if(i<0)return;e.preventDefault();i=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;selectTab(tabs[i].dataset.tab);tabs[i].focus();});
for(const [key,label] of LORE){const el=document.createElement('button');el.className='lore-btn';el.textContent=label;el.dataset.key=key;el.setAttribute('role','tab');el.onclick=()=>{loreKey=key;syncLore();};$('loreTabs').appendChild(el);}
function syncLore(){$('loreName').value=current.name;$('loreContent').value=current.lore[loreKey];$('loreLabel').textContent=LORE.find(x=>x[0]===loreKey)[1];$('loreChars').textContent=current.lore[loreKey].length+' caracteres';document.querySelectorAll('#loreTabs .lore-btn').forEach(b=>{b.classList.toggle('active',b.dataset.key===loreKey);b.setAttribute('aria-selected',String(b.dataset.key===loreKey));});}
$('loreContent').oninput=e=>{current.lore[loreKey]=e.target.value;$('loreChars').textContent=e.target.value.length+' caracteres';persisted();};
$('loreName').oninput=e=>{const name=e.target.value.trim();if(name){current.name=name;change('name');}};$('loreName').onblur=()=>{$('loreName').value=current.name;};
$('prompt').oninput=e=>{current.prompt=e.target.value;persisted();};
document.querySelectorAll('.sample-chip').forEach(el=>el.onclick=()=>{$('prompt').value=el.dataset.sample;current.prompt=el.dataset.sample;persisted();$('prompt').focus();});
function syncAll(){syncSliders();syncColors();syncLore();$('prompt').value=current.prompt;$('detailQuality').value=current.quality;$('nightToggle').setAttribute('aria-checked',String(current.nightLights));updateHUD();renderSystemList();tools?.sync();}
function change(kind='all'){persisted();updateHUD();if(kind==='name')renderSystemList();if(kind!=='name'&&kind!=='data'){systemDirty=true;engine?.update(kind);}if(mode==='system'&&kind!=='data')engine?.scheduleSystemRefresh();}
function starChanged(){systemDirty=true;persisted();updateHUD();engine?.update('star');if(mode==='system')engine?.scheduleSystemRefresh();}
function setCurrent(p){current=p;systemDirty=true;persisted();syncAll();engine?.update('all');}
function draftEdited(){return !current.id&&Object.keys(DEFAULT).some(k=>k!=='id'&&JSON.stringify(current[k])!==JSON.stringify(DEFAULT[k]));}
async function canDiscardDraft(){return !draftEdited()||!!await ask({title:'Substituir rascunho?',text:'O mundo que está em construção ainda não foi adicionado ao sistema. Adicione-o antes de continuar se quiser preservar este rascunho.',action:'Continuar'});}
async function makeNew(){
  if(!await canDiscardDraft())return;
  const p=clone(DEFAULT);p.id=null;p.name='Novo mundo';p.cityDensity=0;p.nightLights=true;p.seed=Math.floor(Math.random()*2147483647);p.prompt='';p.lore=Object.fromEntries(LORE.map(([k])=>[k,'']));setCurrent(p);setMode('planet');selectTab('moldar');notify('Novo mundo pronto para moldar.');
}
function addPlanet(){
  if(!current.id){current.id=uid();planets.push(clone(current));notify(current.name+' adicionado ao sistema.');}
  else{notify('Alterações salvas em '+current.name+'.');}
  persisted();systemDirty=true;syncAll();if(mode==='system')engine?.scheduleSystemRefresh();
}
$('newWorld').onclick=$('newSystemWorld').onclick=makeNew;$('addSystem').onclick=$('saveCurrent').onclick=addPlanet;
$('randomSeed').onclick=()=>{current.seed=Math.floor(Math.random()*2147483647);change('all');notify('Nova geografia procedural criada.');};
function renderSystemList(){
  const root=$('systemList');root.replaceChildren();$('systemDesc').textContent=planets.length?planets.length+' '+(planets.length===1?'planeta salvo.':'planetas salvos.')+' Selecione um mundo para focar e editar.':'Adicione seu primeiro mundo para começar a coleção.';
  if(!planets.length){const e=document.createElement('div');e.className='empty';e.textContent='Nenhum planeta salvo. O rascunho atual já pode ser visualizado no modo sistema solar.';root.append(e);return;}
  for(const p of planets){const row=document.createElement('div');row.className='system-item'+(p.id===current.id?' selected':'');const focus=document.createElement('button');focus.className='system-focus';focus.title='Focar '+p.name;const image=document.createElement('span');image.className='planet-thumb';thumb(image,p);const info=document.createElement('div');info.style.minWidth='0';const name=document.createElement('strong');name.textContent=p.name;const type=document.createElement('span');type.textContent=worldClass(p)+(p.moons.length?' · '+p.moons.length+(p.moons.length===1?' lua':' luas'):'');info.append(name,type);focus.append(image,info);focus.onclick=()=>focusPlanet(p.id);
    const actions=document.createElement('div');actions.className='system-controls';for(const [i,label,fn] of [['edit','Renomear',()=>renamePlanet(p.id)],['trash','Excluir',()=>deletePlanet(p.id)]]){const b=document.createElement('button');b.className='icon-btn'+(i==='trash'?' delete':'');b.innerHTML=icon(i);b.title=label+' '+p.name;b.setAttribute('aria-label',b.title);b.onclick=fn;actions.append(b);}row.append(focus,actions);root.append(row);}
}
async function focusPlanet(id){const p=planets.find(x=>x.id===id);if(!p)return;if(current.id!==id){if(!await canDiscardDraft())return;setCurrent(clone(p));}setMode('planet');notify('Focando '+p.name+'.');}
let dialogResolve=null;
function ask({title,text,value,action='Confirmar',danger=false}){
  $('dialogTitle').textContent=title;$('dialogText').textContent=text;$('dialogInput').hidden=value===undefined;$('dialogInput').value=value??'';$('dialogConfirm').textContent=action;$('dialogConfirm').className='btn '+(danger?'danger':'primary');
  $('dialog').showModal();if(value!==undefined){$('dialogInput').focus();$('dialogInput').select();}
  return new Promise(resolve=>{dialogResolve=resolve;});
}
function finishDialog(result){const resolve=dialogResolve;dialogResolve=null;$('dialog').close();resolve?.(result);}
$('dialogForm').onsubmit=e=>{e.preventDefault();if(!$('dialogInput').hidden){const v=$('dialogInput').value.trim();if(!v){$('dialogInput').focus();return;}finishDialog(v);}else finishDialog(true);};
$('dialogCancel').onclick=()=>finishDialog(null);$('dialog').oncancel=e=>{e.preventDefault();finishDialog(null);};
async function renamePlanet(id=current.id){const p=id?planets.find(x=>x.id===id):current;if(!p)return;const name=await ask({title:'Renomear planeta',text:'Escolha um nome para o seu mundo.',value:p.name,action:'Renomear'});if(!name)return;if(p===current||current.id===id){current.name=name;persisted();syncAll();}else{p.name=name;persisted();renderSystemList();}systemDirty=true;if(mode==='system')engine?.scheduleSystemRefresh();notify('Nome atualizado.');}
$('editCurrentName').onclick=()=>renamePlanet();
async function deletePlanet(id){const p=planets.find(x=>x.id===id);if(!p)return;if(!await ask({title:'Excluir '+p.name+'?',text:'O planeta será removido do sistema e do armazenamento local. Se estiver em edição, ele permanecerá como rascunho.',action:'Excluir',danger:true}))return;planets=planets.filter(x=>x.id!==id);if(current.id===id)current.id=null;systemDirty=true;syncAll();persisted();if(mode==='system')engine?.scheduleSystemRefresh();notify('Planeta removido do sistema.');}
async function copyText(text){
  try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return true;}}catch{}
  const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();let ok=false;try{ok=document.execCommand('copy');}catch{}area.remove();return ok;
}
$('copyLore').onclick=async()=>{const ok=await copyText(current.name+'\n\n'+LORE.map(([k,l])=>l+'\n'+current.lore[k]).join('\n\n'));notify(ok?'Enciclopédia copiada.':'Não foi possível acessar a área de transferência.',!ok);};
$('copyPrompt').onclick=async()=>{
  const schema={name:'Nome criativo',seed:48321,oceanLevel:.65,temperature:.5,cloudDensity:.4,landColor:'#51745c',oceanColor:'#194d78',atmosphereColor:'#85baff',rings:false,ringColor:'#b6a0eb',rotationSpeed:.65,stormIntensity:.3,atmosphereDensity:.65,relief:.65,nightLights:true,cityDensity:.25,geoEdits:[],moons:[],civilizations:emptyCivilizations(),lore:{summary:'Resumo do mundo',biomes:'Biomas e ecologia',culture:'Civilizações, tradições e noções',mythology:'Mitos e cosmologia',timeline:'Eventos históricos em ordem cronológica'}};
  const text='Você é um criador de mundos para Aether Forge. Interprete a ideia a seguir e devolva exclusivamente um único objeto JSON válido, sem Markdown, sem comentários. Escreva o lore em português do Brasil. Use exatamente as chaves e tipos do exemplo. oceanLevel, temperature, cloudDensity, stormIntensity, atmosphereDensity, relief e cityDensity variam de 0 a 1; nightLights é booleano; moons e geoEdits podem permanecer arrays vazios; rotationSpeed de 0 a 2; seed é inteiro de 0 a 2147483647; cores são hex #RRGGBB e rings é booleano. Crie lore detalhado e coerente entre as seções.\n\nIDEIA: '+($('prompt').value.trim()||current.name+' — '+current.lore.summary)+'\n\nESTRUTURA JSON:\n'+JSON.stringify(schema,null,2);
  const ok=await copyText(text);notify(ok?'Prompt estruturado copiado.':'Não foi possível copiar o prompt.',!ok);
};
$('exportUniverse').onclick=()=>{const data={format:'aether-forge',version:2,star:clone(star),exportedAt:new Date().toISOString(),current:clone(current),planets:clone(planets)};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='aether-forge-universo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Universo exportado.');};
function isPlanetObject(raw){return raw&&typeof raw==='object'&&!Array.isArray(raw)&&['name','nome','seed','oceanLevel','waterLevel','nivelOceano','temperature','temperatura','cloudDensity','nuvens','landColor','corTerra','oceanColor','corOceano','atmosphereColor','corAtmosfera','rings','aneis','rotationSpeed','rotacao','ringColor','corAneis','lore','summary','resumo','biomes','biomas','culture','cultura','mythology','mitologia','timeline','linhaDoTempo','geoEdits','civilizations','moons','stormIntensity','atmosphereDensity','relief','orbitRadius','orbitSpeed'].some(k=>Object.hasOwn(raw,k));}
$('applyJson').onclick=async()=>{
  try{
    const text=$('jsonInput').value.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');if(!text)throw Error('Cole um JSON para importar.');
    let raw=JSON.parse(text);
    if(Array.isArray(raw?.planets)){
      if(raw.planets.length>200)throw Error('Importe até 200 planetas por universo.');
      if(raw.planets.some(p=>!isPlanetObject(p)))throw Error('O universo contém planetas inválidos.');
      const next=raw.planets.map(p=>normalizePlanet(p,DEFAULT,true));const ids=new Set();for(const p of next){if(!p.id||ids.has(p.id))p.id=uid();ids.add(p.id);}
      const nextCurrent=raw.current?normalizePlanet(raw.current,DEFAULT,true):next.length?clone(next[0]):clone(DEFAULT);if(nextCurrent.id&&!ids.has(nextCurrent.id))nextCurrent.id=null;
      if(!await ask({title:'Importar universo?',text:'Isso substituirá o sistema e o rascunho atuais. Exporte seu universo antes se quiser preservar uma cópia.',action:'Importar'}))return;
      planets=next;star=normalizeStar(raw.star||DEFAULT_STAR);setCurrent(nextCurrent);starChanged();
    }else{
      if(raw?.planet)raw=raw.planet;if(!isPlanetObject(raw))throw Error('O JSON precisa conter parâmetros de um planeta compatível.');
      const p=normalizePlanet(raw,current);p.id=current.id;setCurrent(p);
    }
    setMode('planet');$('jsonInput').value='';notify('JSON aplicado ao universo.');
  }catch(e){notify(e instanceof SyntaxError?'JSON inválido. Verifique vírgulas, aspas e chaves.':e.message,true);}
};

/* Geração de conceito local por regras em português e inglês. */
$('generate').onclick=()=>{
  const prompt=$('prompt').value.trim();if(!prompt){notify('Descreva seu planeta antes de gerar.',true);$('prompt').focus();return;}
  const button=$('generate');button.disabled=true;button.classList.add('busy');button.innerHTML='<span class="spinner"></span>Forjando mundo…';
  requestAnimationFrame(()=>setTimeout(()=>{try{setCurrent(localConcept(prompt,current));setMode('planet');notify('Novo conceito gerado! Explore a aparência e o lore.');}catch(e){notify('Não foi possível gerar o conceito.',true);}finally{button.disabled=false;button.classList.remove('busy');button.innerHTML=icon('sparkles')+'Gerar localmente';}},50));
};
function setMode(next){if(next!=='planet'&&next!=='system')return;const was=mode;mode=next;$('modePlanet').classList.toggle('active',next==='planet');$('modeSystem').classList.toggle('active',next==='system');$('modePlanet').setAttribute('aria-pressed',String(next==='planet'));$('modeSystem').setAttribute('aria-pressed',String(next==='system'));updateHUD();if(engine&&(was!==next||systemDirty&&next==='system'))engine.setMode(next);tools?.syncPaint();}
$('modePlanet').onclick=()=>setMode('planet');$('modeSystem').onclick=$('systemView').onclick=()=>setMode('system');
$('togglePanel').onclick=()=>{const app=$('app'),closed=app.classList.toggle('panel-closed');app.classList.toggle('panel-open',!closed);$('togglePanel').setAttribute('aria-expanded',String(!closed));$('togglePanel').setAttribute('aria-label',closed?'Expandir painel':'Ocultar painel');$('togglePanel').title=closed?'Expandir painel':'Ocultar painel';$('panel').inert=closed;engine?.resize();};
$('pauseRotation').onclick=()=>{paused=!paused;$('pauseRotation').classList.toggle('active',!paused);$('pauseRotation').innerHTML=icon(paused?'play':'pause');$('pauseRotation').setAttribute('aria-label',paused?'Retomar movimento':'Pausar movimento');$('pauseRotation').title=paused?'Retomar movimento':'Pausar movimento';};
$('resetCamera').onclick=()=>engine?.resetCamera();
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else notify('Este navegador não oferece tela cheia.',true);}catch{notify('Tela cheia indisponível neste navegador.',true);}};
document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-label',document.fullscreenElement?'Sair da tela cheia':'Tela cheia');engine?.resize();});
const ctx={
  get current(){return current},get planets(){return planets},get star(){return star},get mode(){return mode},get paused(){return paused},
  get systemDirty(){return systemDirty},set systemDirty(value){systemDirty=value},get activeTab(){return activeTab},
  get tools(){return tools},get engine(){return engine},notify,ask,change,starChanged,focusPlanet,setMode
};
tools=createTools(ctx);
syncAll();selectTab('moldar');


try{engine=await createEngine(ctx);if(mode==='system')engine.setMode('system');tools.syncPaint();}
catch(e){console.error('Aether Forge: falha ao iniciar o motor 3D.',e);$('loading').classList.add('failed');$('loadText').textContent='Não foi possível carregar o motor 3D. Verifique a conexão com o CDN e se o navegador oferece suporte a WebGL.';$('panelFootInfo').textContent='Motor 3D indisponível';notify('O editor de dados continua disponível. A visualização 3D não pôde iniciar.',true);}
