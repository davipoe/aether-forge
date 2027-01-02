import {$,icon,uid,clamp,mountIcons} from './utils.js';
import {BRUSHES,CIVIL_SECTIONS,latLon,uvFromLatLon,newMoon,clone} from './model.js';

const COLORS={raise:'#76e6b2',lower:'#77abff',mountain:'#edc49c',river:'#77d6ff',forest:'#6bda88',desert:'#f0c274',ice:'#d9f3ff',border:'#f0bf75',erase:'#f5a9aa',city:'#ffe29b'};
const formatInt=n=>new Intl.NumberFormat('pt-BR').format(n||0);
function element(tag,className,text){const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e;}
function iconButton(name,label,fn){const b=element('button','icon-btn');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icon(name);b.onclick=fn;return b;}
const civilFields = {
  nations:[['name','Nome','text'],['population','População inicial','number',0,1e12,1],['government','Governo','text'],['capital','Capital (nome da cidade)','text'],['flag','Bandeira / símbolo','text'],['economy','Economia','text'],['language','Idioma','text'],['founded','Ano de fundação','number',-10000,100000,1],['growth','Crescimento anual (%)','number',-2,2,.01],['technology','Índice tecnológico','number',0,10,.1],['latitude','Latitude da capital','number',-90,90,.01],['longitude','Longitude da capital','number',-180,180,.01],['color','Cor no mapa','color'],['description','Descrição','textarea']],
  cities:[['name','Nome','text'],['nationId','Nação','nation'],['population','População','number',0,1e12,1],['latitude','Latitude (°)','number',-90,90,.01],['longitude','Longitude (°)','number',-180,180,.01],['description','Descrição','textarea']],
  species:[['name','Nome','text'],['population','População','number',0,1e12,1],['habitat','Habitat','text'],['description','Descrição','textarea']],
  religions:[['name','Nome','text'],['followers','Seguidores','number',0,1e12,1],['tradition','Tradição / doutrina','text'],['description','Descrição','textarea']],
  conflicts:[['name','Nome','text'],['parties','Partes envolvidas','text'],['era','Período','text'],['year','Ano de início','number',-10000,100000,1],['endYear','Ano de término','number',-10000,100000,1],['nationId','Primeira nação','nation'],['destinationId','Segunda nação','nation'],['loss','Impacto populacional (0–0,9)','number',0,.9,.01],['status','Situação','select',['Latente','Ativo','Encerrado']],['description','Descrição','textarea']],
  eras:[['name','Nome','text'],['start','Ano inicial','number',-1e9,1e9,1],['end','Ano final','number',-1e9,1e9,1],['description','Eventos e contexto','textarea']]
};
for(const [key,label] of [['characters','Papel / profissão'],['organizations','Tipo de organização'],['languages','Família linguística'],['technologies','Área tecnológica'],['diplomacy','Tipo de relação'],['trade','Mercadoria / rota'],['migration','Motivo da migração']]){
  civilFields[key]=[['name','Nome','text'],['nationId','Nação','nation'],['category',label,'text'],['related','Vínculos / destino','text'],['year','Ano de origem','number',-10000,100000,1],['description','Descrição','textarea']];
  if(key==='trade')civilFields[key].splice(4,0,['latitude','Latitude de origem','number',-90,90,.01],['longitude','Longitude de origem','number',-180,180,.01],['endLatitude','Latitude de destino','number',-90,90,.01],['endLongitude','Longitude de destino','number',-180,180,.01]);
}
civilFields.characters.splice(4,0,['parentA','Progenitor / vínculo familiar 1','text'],['parentB','Progenitor / vínculo familiar 2','text']);
civilFields.migration.splice(3,0,['destinationId','Nação de destino','nation'],['people','Pessoas migrantes','number',0,1e12,1]);
const moonFields=[['name','Nome','text'],['size','Raio relativo','number',.08,.52,.01],['distance','Distância orbital','number',2.8,9,.1],['speed','Velocidade orbital','number',0,3,.05],['inclination','Inclinação (°)','number',-45,45,1],['eccentricity','Excentricidade','number',0,.72,.01],['kind','Composição','select',[['rocky','Rochosa'],['ice','Gelada'],['volcanic','Vulcânica'],['artificial','Artificial']]],['color','Cor','color']];

export function createTools(ctx){
  let brush='navigate',brushSize=.025,brushStrength=.7,grid=false,atlasImage=null,stroke=null,redo=[],worldRef=null,civilKey='nations',recordCommit=null;
  const atlas=$('atlasCanvas'),atlasCtx=atlas.getContext('2d');

  function drawAtlas(){
    const w=atlas.width,h=atlas.height;atlasCtx.fillStyle='#081323';atlasCtx.fillRect(0,0,w,h);
    if(atlasImage)atlasCtx.drawImage(atlasImage,0,0,w,h);
    if(grid){atlasCtx.strokeStyle='rgba(228,236,255,.22)';atlasCtx.lineWidth=1;atlasCtx.beginPath();
      for(let x=0;x<w;x+=w/12){atlasCtx.moveTo(x,0);atlasCtx.lineTo(x,h);}
      for(let y=0;y<h;y+=h/6){atlasCtx.moveTo(0,y);atlasCtx.lineTo(w,y);}atlasCtx.stroke();
    }
    if(stroke){atlasCtx.globalAlpha=.43;atlasCtx.fillStyle=brush==='border'?$('borderColor').value:(COLORS[brush]||'#fff');
      const r=Math.max(2,stroke.size*w*(brush==='river'||brush==='border'?.18:1));
      for(const p of stroke.points){for(const dx of [-w,0,w]){atlasCtx.beginPath();atlasCtx.arc(p.u*w+dx,p.v*h,r,0,Math.PI*2);atlasCtx.fill();}}
      atlasCtx.globalAlpha=1;
    }
    for(const city of ctx.current.civilizations.cities){
      const {u,v}=uvFromLatLon(city.latitude,city.longitude),x=u*w,y=v*h;
      atlasCtx.strokeStyle='#06111e';atlasCtx.fillStyle='#ffe6a7';atlasCtx.lineWidth=2.5;atlasCtx.beginPath();atlasCtx.arc(x,y,4.7,0,Math.PI*2);atlasCtx.fill();atlasCtx.stroke();
      atlasCtx.font='12px Inter, sans-serif';atlasCtx.lineWidth=3;atlasCtx.strokeText(city.name,x+7,y-5);atlasCtx.fillText(city.name,x+7,y-5);
    }
  }
  function setMap(image){atlasImage=image;drawAtlas();}
  function syncGeo(){
    $('geoCount').textContent=ctx.current.geoEdits.length+' '+(ctx.current.geoEdits.length===1?'traço':'traços');
    $('undoGeo').disabled=!ctx.current.geoEdits.length;$('redoGeo').disabled=!redo.length;$('clearGeo').disabled=!ctx.current.geoEdits.length;
    drawAtlas();
  }
  function syncPaint(){
    const active=ctx.activeTab==='geography'&&ctx.mode==='planet'&&brush!=='navigate';
    $('paintHUD').hidden=!active;$('viewport').classList.toggle('painting',active);
    atlas.classList.toggle('painting',active);
    $('paintToolName').textContent=BRUSHES.find(b=>b[0]===brush)?.[1]||'Editor geográfico';
    $('borderColorRow').hidden=brush!=='border';
    $('brushStrengthGroup').hidden=brush==='navigate'||brush==='city';
    for(const b of $('brushes').children){const on=b.dataset.brush===brush;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
    ctx.engine?.setPaintMode(active);
  }
  function selectBrush(key){brush=key;if(key!=='navigate'&&ctx.mode!=='planet')ctx.setMode('planet');syncPaint();}
  for(const [key,label,ic] of BRUSHES){
    const b=element('button','brush-btn');b.dataset.brush=key;b.type='button';b.innerHTML=icon(ic)+ '<span></span>';b.lastChild.textContent=label;if(COLORS[key])b.style.setProperty('--brush',COLORS[key]);b.onclick=()=>selectBrush(key);$('brushes').append(b);
  }
  $('brushSize').oninput=e=>{brushSize=Number(e.target.value)/1000;$('brushSizeValue').textContent=e.target.value;};
  $('brushStrength').oninput=e=>{brushStrength=Number(e.target.value)/100;$('brushStrengthValue').textContent=e.target.value+'%';};
  $('toggleAtlasGrid').onclick=()=>{grid=!grid;$('toggleAtlasGrid').setAttribute('aria-pressed',String(grid));drawAtlas();};
  $('exitPaint').onclick=()=>selectBrush('navigate');
  $('undoGeo').onclick=()=>{if(ctx.current.geoEdits.length){redo.push(ctx.current.geoEdits.pop());ctx.change('terrain');syncGeo();}};
  $('redoGeo').onclick=()=>{if(redo.length){ctx.current.geoEdits.push(redo.pop());ctx.change('terrain');syncGeo();}};
  $('clearGeo').onclick=async()=>{if(!await ctx.ask({title:'Limpar edições geográficas?',text:'O relevo procedural será mantido, mas todos os traços manuais serão removidos.',action:'Limpar',danger:true}))return;
    ctx.current.geoEdits=[];redo=[];ctx.change('terrain');syncGeo();ctx.notify('Edições removidas.');
  };
  function startPaint(u,v){
    if(!isPaintActive())return false;
    if(brush==='city'){openCivil('cities',null,latLon(u,v));return false;}
    if(ctx.current.geoEdits.length>=300){ctx.notify('Limite de 300 traços por planeta. Desfaça ou limpe alguns para continuar.',true);return false;}
    stroke={tool:brush,size:brushSize,strength:brushStrength,color:$('borderColor').value,points:[{u,v}]};drawAtlas();return true;
  }
  function movePaint(u,v){
    if(!stroke||stroke.points.length>=350)return;
    let last=stroke.points[stroke.points.length-1],du=u-last.u,dv=v-last.v;if(du>.5)du-=1;if(du<-.5)du+=1;
    const dist=Math.hypot(du,dv/2),step=Math.max(.0015,stroke.size*(stroke.tool==='river'||stroke.tool==='border'?.1:.3));
    if(dist<step*.65)return;
    // A interpolação mantém rios e fronteiras conectados, inclusive junto ao antimeridiano.
    const n=Math.min(100,Math.max(1,Math.ceil(dist/step)));
    for(let k=1;k<=n&&stroke.points.length<350;k++)stroke.points.push({u:((last.u+du*k/n)%1+1)%1,v:clamp(last.v+dv*k/n)});
    drawAtlas();
  }
  function endPaint(){
    if(!stroke)return;
    ctx.current.geoEdits.push(stroke);stroke=null;redo=[];ctx.change('terrain');syncGeo();
  }
  function isPaintActive(){return ctx.activeTab==='geography'&&ctx.mode==='planet'&&brush!=='navigate';}
  const coords=e=>{const r=atlas.getBoundingClientRect();return {u:clamp((e.clientX-r.left)/r.width,0,.999999),v:clamp((e.clientY-r.top)/r.height)};};
  let canvasDrawing=false;
  atlas.addEventListener('pointerdown',e=>{if(!isPaintActive())return;e.preventDefault();const {u,v}=coords(e);canvasDrawing=startPaint(u,v);if(canvasDrawing)atlas.setPointerCapture(e.pointerId);});
  atlas.addEventListener('pointermove',e=>{if(canvasDrawing){const {u,v}=coords(e);movePaint(u,v);}});
  const finishAtlas=()=>{if(canvasDrawing){canvasDrawing=false;endPaint();}};
  atlas.addEventListener('pointerup',finishAtlas);atlas.addEventListener('pointercancel',finishAtlas);

  // Formulários editáveis de civilizações e satélites, gerados a partir de esquemas.
  function editRecord(title,fields,record,commit){
    recordCommit=commit;$('recordTitle').textContent=title;$('recordFields').replaceChildren();
    for(const [key,label,type,a,b,c] of fields){
      const row=element('label','form-field');const caption=element('span','field-label',label);row.append(caption);
      let input;if(type==='textarea'){input=element('textarea');input.rows=3;input.maxLength=10000;}
      else if(type==='select'||type==='nation'){
        input=element('select');
        const options=type==='nation'?[['','Sem nação'],...ctx.current.civilizations.nations.map(n=>[n.id,n.name])]:a.map(v=>Array.isArray(v)?v:[v,v]);
        for(const [value,text] of options){const opt=element('option',null,text);opt.value=value;input.append(opt);}
      }else{input=element('input');input.type=type;if(type==='number'){input.min=a;input.max=b;input.step=c;input.required=true;}else if(type==='text'){input.maxLength=200;if(key==='name')input.required=true;}}
      input.name=key;input.value=record[key]??(type==='color'?'#f0bf75':type==='number'?0:'');row.append(input);$('recordFields').append(row);
    }
    $('recordDialog').showModal();$('recordFields').querySelector('input[name=name]')?.focus();
  }
  $('recordCancel').onclick=()=>{$('recordDialog').close();recordCommit=null;};
  $('recordDialog').oncancel=()=>{recordCommit=null;};
  $('recordForm').onsubmit=e=>{
    e.preventDefault();const result={};
    for(const input of $('recordFields').querySelectorAll('input,textarea,select'))result[input.name]=input.type==='number'?Number(input.value):input.value.trim();
    if(!result.name){ctx.notify('Informe um nome válido.',true);return;}
    if(('start'in result&&result.end<result.start)||('endYear'in result&&result.endYear<result.year)){ctx.notify('O fim da era deve ser igual ou posterior ao início.',true);return;}
    const commit=recordCommit;recordCommit=null;$('recordDialog').close();commit?.(result);
  };
  const civilSubtitle=(key,r)=>{
    switch(key){
      case 'nations':return formatInt(r.population)+' habitantes'+(r.government?' · '+r.government:'');
      case 'cities':return formatInt(r.population)+' habitantes · '+r.latitude+'°, '+r.longitude+'°'+(r.nationId?' · '+(ctx.current.civilizations.nations.find(n=>n.id===r.nationId)?.name||'Sem nação'):'');
      case 'species':return formatInt(r.population)+' indivíduos'+(r.habitat?' · '+r.habitat:'');
      case 'religions':return formatInt(r.followers)+' seguidores'+(r.tradition?' · '+r.tradition:'');
      case 'conflicts':return r.status+(r.parties?' · '+r.parties:'');
      case 'eras':return r.start+' — '+r.end;
      default:return [r.category,r.related,r.year!=null?'Ano '+r.year:''].filter(Boolean).join(' · ')||'Registro';
    }
  };
  async function removeCivil(key,id){
    const arr=ctx.current.civilizations[key],item=arr.find(r=>r.id===id);if(!item)return;
    if(!await ctx.ask({title:'Excluir '+item.name+'?',text:'Este registro será removido do planeta atual.',action:'Excluir',danger:true}))return;
    ctx.current.civilizations[key]=arr.filter(r=>r.id!==id);
    if(key==='nations')for(const city of ctx.current.civilizations.cities)if(city.nationId===id)city.nationId='';
    ctx.change(['cities','nations','trade','migration','conflicts'].includes(key)?'terrain':'data');renderCivil();drawAtlas();
  }
  function openCivil(key,record=null,initial={}){
    if(!record&&ctx.current.civilizations[key].length>=200){ctx.notify('Limite de 200 registros nesta categoria.',true);return;}
    const defaults={id:uid(),name:'',description:'',population:0,followers:0,government:'',color:'#f0bf75',nationId:'',latitude:0,longitude:0,habitat:'',tradition:'',parties:'',era:'',status:'Latente',start:0,end:0,founded:0,growth:.12,technology:1,year:0,...initial};
    const source=record||defaults;
    editRecord((record?'Editar':'Adicionar')+' · '+CIVIL_SECTIONS.find(([k])=>k===key)[1],civilFields[key],source,values=>{
      const list=ctx.current.civilizations[key],item={id:source.id,...values};
      if(record){const i=list.findIndex(x=>x.id===record.id);if(i>=0)list[i]=item;}
      else list.push(item);
      ctx.change(['cities','nations','trade','migration','conflicts'].includes(key)?'terrain':'data');renderCivil();drawAtlas();ctx.notify(item.name+' salvo.');
    });
  }
  for(const [key,label] of CIVIL_SECTIONS){const b=element('button','lore-btn',label);b.dataset.civil=key;b.onclick=()=>{civilKey=key;renderCivil();};$('civilTabs').append(b);}
  $('addCivil').onclick=()=>openCivil(civilKey);
  function makeListItem(title,subtitle,color,edit,remove){
    const row=element('div','record-row');const badge=element('span','record-dot');badge.style.background=color||'#a28ff1';row.append(badge);
    const detail=element('div','record-info');detail.append(element('strong',null,title),element('span',null,subtitle));row.append(detail);
    const actions=element('div','system-controls');actions.append(iconButton('edit','Editar '+title,edit),iconButton('trash','Excluir '+title,remove));row.append(actions);return row;
  }
  function renderCivil(){
    const c=ctx.current.civilizations;
    $('civilSummary').replaceChildren();
    for(const [label,value] of [['Nações',c.nations.length],['Cidades',c.cities.length],['População',formatInt(c.nations.length?c.nations.reduce((a,r)=>a+r.population,0):c.cities.reduce((a,r)=>a+r.population,0))]]){
      const card=element('div','civil-stat');card.append(element('strong',null,String(value)),element('span',null,label));$('civilSummary').append(card);
    }
    for(const b of $('civilTabs').children)b.classList.toggle('active',b.dataset.civil===civilKey);
    $('civilHeading').textContent=CIVIL_SECTIONS.find(([k])=>k===civilKey)[1];
    const list=$('civilList');list.replaceChildren();const items=c[civilKey].slice();if(civilKey==='eras')items.sort((a,b)=>a.start-b.start);
    if(!items.length)list.append(element('div','empty','Nenhum registro nesta categoria. Adicione um para começar.'));
    for(const r of items)list.append(makeListItem(r.name,civilSubtitle(civilKey,r),r.color,()=>openCivil(civilKey,r),()=>removeCivil(civilKey,r.id)));
  }

  // Controles do sistema: estrela, órbita, luas e cinturão.
  const orbitDefs=[['orbitRadius','Distância orbital',0,40,.25,v=>v===0?'Auto':v.toFixed(2)],['orbitSpeed','Velocidade orbital',0,3,.05,v=>v.toFixed(2)+'×'],['orbitInclination','Inclinação da órbita',-35,35,1,v=>v+'°'],['planetSize','Raio relativo',.4,2,.05,v=>v.toFixed(2)+'×']];
  const starDefs=[['size','Raio da estrela',.5,2,.05,v=>v.toFixed(2)+'×'],['luminosity','Luminosidade',.2,2,.05,v=>v.toFixed(2)+'×']];
  const beltDefs=[['beltRadius','Raio do cinturão',4,40,.25,v=>v.toFixed(2)],['beltWidth','Largura',.3,5,.1,v=>v.toFixed(1)],['beltDensity','Densidade',0,1,.05,v=>Math.round(v*100)+'%']];
  function rangeControl(root,def,scope,onInput){
    const [key,label,min,max,step,display]=def,id=scope+'-'+key,row=element('div','slider-group');
    const head=element('div','slider-head');const lab=element('label',null,label);lab.htmlFor=id;const out=element('output');out.id=id+'-value';head.append(lab,out);
    const input=element('input');input.type='range';input.id=id;input.min=min;input.max=max;input.step=step;input.oninput=()=>{const value=Number(input.value);out.textContent=display(value);input.style.setProperty('--fill',100*(value-min)/(max-min)+'%');onInput(key,value);};
    row.append(head,input);root.append(row);
  }
  for(const def of orbitDefs)rangeControl($('orbitControls'),def,'orbit',(key,value)=>{ctx.current[key]=value;ctx.change('orbit');});
  const starNameRow=element('label','form-field');starNameRow.append(element('span','field-label','Nome da estrela'));const starName=element('input');starName.type='text';starName.maxLength=55;starName.id='starName';starNameRow.append(starName);$('starControls').append(starNameRow);
  starName.oninput=()=>{ctx.star.name=starName.value.trim()||'Aether';ctx.starChanged();};
  const starColorRow=element('div','color-control');const starColor=element('input');starColor.type='color';starColor.id='starColor';const starColorLabel=element('label',null,'Cor da estrela');starColorLabel.htmlFor='starColor';starColorRow.append(starColor,starColorLabel);$('starControls').append(starColorRow);
  starColor.oninput=()=>{ctx.star.color=starColor.value;ctx.starChanged();};
  for(const def of starDefs)rangeControl($('starControls'),def,'star',(key,value)=>{ctx.star[key]=value;ctx.starChanged();});
  const beltToggle=element('div','toggle-line');beltToggle.append(element('strong',null,'Ativar cinturão'));const beltButton=element('button','switch');beltButton.type='button';beltButton.id='beltToggle';beltButton.setAttribute('role','switch');beltButton.setAttribute('aria-label','Cinturão de asteroides');beltToggle.append(beltButton);$('beltControls').append(beltToggle);
  beltButton.onclick=()=>{ctx.star.belt=!ctx.star.belt;beltButton.setAttribute('aria-checked',String(ctx.star.belt));ctx.starChanged();};
  for(const def of beltDefs)rangeControl($('beltControls'),def,'belt',(key,value)=>{ctx.star[key]=value;ctx.starChanged();});
  function setRange(def,scope,value){const [key,,min,max,,display]=def,id=scope+'-'+key;$(id).value=value;$(id).style.setProperty('--fill',100*(value-min)/(max-min)+'%');$(id+'-value').textContent=display(value);}
  function openMoon(record=null){
    if(!record&&ctx.current.moons.length>=12){ctx.notify('Limite de 12 luas por planeta.',true);return;}
    const data=record||newMoon(ctx.current.moons.length);
    editRecord(record?'Editar lua':'Adicionar lua',moonFields,data,values=>{
      const item={...data,...values};if(record){const i=ctx.current.moons.findIndex(m=>m.id===record.id);if(i>=0)ctx.current.moons[i]=item;}else ctx.current.moons.push(item);
      ctx.change('moons');renderMoons();ctx.notify(item.name+' salva.');
    });
  }
  $('addMoon').onclick=()=>openMoon();
  function renderMoons(){
    const root=$('moonList');root.replaceChildren();if(!ctx.current.moons.length)root.append(element('div','empty','Nenhuma lua neste planeta.'));
    for(const m of ctx.current.moons)root.append(makeListItem(m.name,'Raio '+m.size+' · Órbita '+m.distance,m.color,()=>openMoon(m),async()=>{
      if(!await ctx.ask({title:'Excluir '+m.name+'?',text:'A lua será removida do planeta atual.',action:'Excluir',danger:true}))return;
      ctx.current.moons=ctx.current.moons.filter(v=>v.id!==m.id);ctx.change('moons');renderMoons();
    }));
  }
  function sync(){
    if(worldRef!==ctx.current){worldRef=ctx.current;redo=[];stroke=null;}
    syncGeo();renderCivil();renderMoons();syncPaint();
    for(const def of orbitDefs)setRange(def,'orbit',ctx.current[def[0]]);
    for(const def of starDefs)setRange(def,'star',ctx.star[def[0]]);
    for(const def of beltDefs)setRange(def,'belt',ctx.star[def[0]]);
    starName.value=ctx.star.name;starColor.value=ctx.star.color;beltButton.setAttribute('aria-checked',String(ctx.star.belt));
  }
  function selectTab(tab){if(tab==='geography'){if(ctx.mode!=='planet')ctx.setMode('planet');drawAtlas();}syncPaint();if(tab==='civilization')renderCivil();if(tab==='system')sync();}
  return {sync,selectTab,openCivil,openMoon,editRecord,renderMoons,renderCivil,isPaintActive,startPaint,movePaint,endPaint,setMap,syncPaint,drawAtlas,getBrush:()=>brush,getSize:()=>brushSize};
}
