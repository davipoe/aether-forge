import {clamp,uid} from './utils.js';
import {DEFAULT_PHYSICS,normalizePhysics,normalizeHistory,kindName,applyWorldPreset} from './universe.js';
export const LORE = [['summary','Resumo'],['biomes','Biomas'],['culture','Cultura / Noções'],['mythology','Mitologia'],['timeline','Linha do tempo']];
export const DEFAULT = {
  ...DEFAULT_PHYSICS,history:normalizeHistory(),geology:[],id:null,name:'Néria',seed:47219,prompt:'',oceanLevel:.67,temperature:.43,cloudDensity:.56,landColor:'#537a68',oceanColor:'#16476f',atmosphereColor:'#71b9ff',rings:false,ringColor:'#b6a0eb',rotationSpeed:.65,stormIntensity:.28,atmosphereDensity:.65,relief:.65,nightLights:true,cityDensity:.27,quality:'medium',orbitRadius:0,orbitSpeed:1,orbitInclination:0,planetSize:1,geoEdits:[],moons:[],civilizations:emptyCivilizations(),
  lore:{summary:'Néria é um mundo de mares profundos e continentes recortados por cordilheiras. Sob a luz azul da manhã, arquipélagos cobertos de vegetação cercam oceanos quase inexplorados.',biomes:'Grandes oceanos temperados, arquipélagos tropicais, planícies verdes e geleiras nas regiões polares. As correntes oceânicas regulam os ciclos climáticos.',culture:'Habitantes das ilhas navegam entre cidades portuárias e preservam mapas das correntes ancestrais. O estudo do céu orienta a agricultura e as viagens.',mythology:'Segundo a tradição, a primeira ilha emergiu do canto de uma estrela refletida no mar.',timeline:'Era das Marés — formação dos primeiros arquipélagos.\nEra das Rotas — fundação das cidades costeiras.'}
};
export const clone = x => JSON.parse(JSON.stringify(x));
export const hex = (v,fallback) => typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():fallback;
export const validNum=(v,fallback,a=0,b=1)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,a,b):fallback;
export const str=(v,fallback='',limit=30000)=>typeof v==='string'?v.slice(0,limit):fallback;
export function normalizePlanet(raw,base=DEFAULT,keepId=false){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Esperava um objeto JSON com os parâmetros do planeta.');
  const aliases={oceanLevel:['oceanLevel','waterLevel','nivelOceano'],temperature:['temperature','temperatura'],cloudDensity:['cloudDensity','nuvens'],rotationSpeed:['rotationSpeed','rotacao'],landColor:['landColor','corTerra'],oceanColor:['oceanColor','corOceano'],atmosphereColor:['atmosphereColor','corAtmosfera'],ringColor:['ringColor','corAneis'],rings:['rings','aneis']};
  const field=k=>aliases[k].map(key=>raw[key]).find(v=>v!==undefined);
  const p={id:keepId&&typeof raw.id==='string'&&raw.id.length<150?raw.id:null,
    name:str(raw.name??raw.nome,base.name,55).trim()||'Sem nome',seed:Math.floor(validNum(raw.seed,base.seed,0,2147483647)),
    prompt:str(raw.prompt,base.prompt,12000),oceanLevel:validNum(field('oceanLevel'),base.oceanLevel),temperature:validNum(field('temperature'),base.temperature),cloudDensity:validNum(field('cloudDensity'),base.cloudDensity),
    rotationSpeed:validNum(field('rotationSpeed'),base.rotationSpeed,0,2),landColor:hex(field('landColor'),base.landColor),oceanColor:hex(field('oceanColor'),base.oceanColor),atmosphereColor:hex(field('atmosphereColor'),base.atmosphereColor),ringColor:hex(field('ringColor'),base.ringColor),
    rings:typeof field('rings')==='boolean'?field('rings'):base.rings,lore:{}};
  const loreAliases={summary:['summary','resumo'],biomes:['biomes','biomas'],culture:['culture','cultura','cultureNotions'],mythology:['mythology','mitologia'],timeline:['timeline','linhaDoTempo']};
  for(const [k] of LORE){const v=loreAliases[k].map(a=>raw.lore?.[a]??raw[a]).find(x=>x!==undefined);p.lore[k]=str(v,base.lore[k]);}
  for(const [k,min,max] of [['stormIntensity',0,1],['atmosphereDensity',0,1],['relief',0,1],['cityDensity',0,1],['orbitRadius',0,40],['orbitSpeed',0,3],['orbitInclination',-35,35],['planetSize',.4,2]]) p[k]=validNum(raw[k],base[k],min,max);
  p.nightLights=typeof raw.nightLights==='boolean'?raw.nightLights:base.nightLights;
  p.quality=['low','medium','high'].includes(raw.quality)?raw.quality:base.quality;
  p.geoEdits=normalizeEdits(raw.geoEdits??base.geoEdits);p.moons=normalizeMoons(raw.moons??base.moons);
  p.civilizations=normalizeCivilizations(raw.civilizations??base.civilizations);
  Object.assign(p,normalizePhysics(raw,base));p.history=normalizeHistory(raw.history??base.history);p.geology=(Array.isArray(raw.geology??base.geology)?(raw.geology??base.geology):[]).filter(g=>g&&['volcano','quake'].includes(g.kind)).slice(0,80).map(g=>({kind:g.kind,u:validNum(g.u,.5),v:validNum(g.v,.5),strength:validNum(g.strength,.5),name:str(g.name,'Evento geológico',70)}));
  return p;
}

export function worldClass(p){if(p.kind&&p.kind!=='terrestrial')return kindName(p.kind);if(p.temperature<.23)return 'Mundo glacial';if(p.temperature>.76&&p.oceanLevel<.4)return 'Mundo desértico';if(p.oceanLevel>.78)return 'Mundo oceânico';if(p.oceanLevel<.25)return 'Mundo árido';if(p.temperature>.7)return 'Mundo tropical';return 'Mundo temperado';}

function hashText(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>1;}
export function localConcept(prompt,current){
  const p=clone(current);const norm=prompt.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const has=(...keys)=>keys.some(k=>norm.includes(k));
  p.prompt=prompt;p.seed=hashText(prompt);p.name=['Asteria','Veyra','Noxara','Elyndra','Orialis','Thalassa','Ilyon','Vaelora','Celestra','Nymera'][p.seed%10]+['',' Prime',' VI',''][Math.floor(p.seed/11)%4];
  const named=prompt.match(/(?:chamad[oa]|nome\s*[:=]|named)\s*["“]?([\p{L}\p{N}-]+(?:\s+[\p{L}\p{N}-]+)?)/iu);if(named)p.name=named[1].trim();
  Object.assign(p,{oceanLevel:.61,temperature:.49,cloudDensity:.48,landColor:'#567f67',oceanColor:'#195480',atmosphereColor:'#7caeff',rings:false,ringColor:'#b6a0eb',rotationSpeed:.65});
  let biomes='Cordilheiras, planícies e mares rasos',culture='Comunidades de exploradores constroem cidades interligadas por rotas de comércio.',myth='As lendas narram uma antiga luz que caiu do céu e deu origem às terras.',event='As primeiras rotas comerciais conectam os continentes.';
  if(has('ocean','marinho','maritimo','submers','aquatic','aquatico','water')){p.oceanLevel=.9;p.oceanColor='#125d91';p.landColor='#537d76';p.cloudDensity=.63;biomes='Oceanos profundos, recifes, arquipélagos e dorsais submarinas';culture='Cidades anfíbias e comunidades marítimas adaptam seus habitats às correntes e marés.';event='As primeiras expedições aos abismos descobrem novas fontes de energia.';}
  if(has('desert','arido','seco','sand','duna')){p.oceanLevel=.12;p.temperature=.83;p.cloudDensity=.13;p.landColor='#a65f36';p.oceanColor='#37667a';p.atmosphereColor='#efb478';biomes='Dunas minerais, cânions secos e oásis raros';culture='Povos nômades viajam entre cidades que preservam água e conhecimento.';}
  if(has('gelad','gelo','glacial','ice','frozen','polar','frio','neve')){p.temperature=.09;p.landColor='#91b0c1';p.oceanColor='#1c4d89';p.atmosphereColor='#9adbf4';p.cloudDensity=.43;biomes+='; placas de gelo, tundras e geleiras cristalinas';culture+=' As comunidades desenvolveram estruturas térmicas e rituais de sobrevivência ao frio.';}
  if(has('vulcan','lava','magma','incandesc','volcan')){p.temperature=.92;p.oceanLevel=.28;p.landColor='#7c392e';p.oceanColor='#432b43';p.atmosphereColor='#ff8b5e';p.cloudDensity=.35;biomes='Campos de lava, caldeiras vulcânicas e planaltos de basalto';culture='A civilização ergue fortalezas geotérmicas sobre rochas estáveis.';}
  if(has('tropical','floresta','selva','forest','verde','jungle')){p.temperature=.72;p.oceanLevel=.55;p.landColor='#26765c';p.oceanColor='#1a7d91';p.atmosphereColor='#6adfcf';p.cloudDensity=.68;biomes='Florestas exuberantes, pântanos tropicais e oceanos mornos';culture='Sociedades florestais constroem habitats em harmonia com as copas e rios.';}
  if(has('quente','hot','calor'))p.temperature=Math.max(p.temperature,.82);
  if(has('submers','underwater')){culture='Uma civilização de cidades submersas habita cúpulas, recifes e fortalezas no fundo oceânico. Correntes profundas são suas rotas de transporte.';event='É fundada a primeira cidade permanente abaixo da superfície.';}
  if(has('bioluminesc','alienigen','alien')){p.landColor='#455d8e';p.atmosphereColor='#9a9eff';biomes+='; ecossistemas bioluminescentes que brilham na noite';myth='Os habitantes acreditam que as luzes da fauna guardam memórias das estrelas.';}
  if(has('vermelh','rubr','red'))p.landColor='#aa4e49';
  if(has('dourad','gold'))p.atmosphereColor='#ffcd81';
  if(has('turquesa','teal','ciano','cyan'))p.atmosphereColor='#68e5df';
  if(has('rox','violet','purple','lilas','purpura')){p.ringColor='#aa83f5';if(!has('anei','rings','anel'))p.atmosphereColor='#a88aff';}
  if(has('aneis','anel','rings','ring'))p.rings=true;if(has('sem aneis','sem anel','no rings'))p.rings=false;
  if(has('nuvens densas','cloudy','nebulos','tempestade'))p.cloudDensity=.88;
  if(has('ceu limpo','sem nuvens','cloudless'))p.cloudDensity=.04;
  if(has('civiliz','cidade','metropole','urban','city','cities')){p.nightLights=true;p.cityDensity=Math.max(p.cityDensity,.34);}
  if(has('tempestad','ciclone','storm','furacao')){p.stormIntensity=.9;p.cloudDensity=Math.max(p.cloudDensity,.7);}
  if(has('rotacao lenta','slow rotation'))p.rotationSpeed=.22;if(has('rotacao rapida','fast rotation'))p.rotationSpeed=1.5;
  if(has('gasoso','gigante gasoso','gas giant'))Object.assign(p,applyWorldPreset(p,'gas'));else if(has('planeta anao','dwarf planet'))Object.assign(p,applyWorldPreset(p,'dwarf'));else if(has('gigante de gelo','ice giant'))Object.assign(p,applyWorldPreset(p,'icegiant'));else if(has('mundo artificial','planeta artificial'))Object.assign(p,applyWorldPreset(p,'artificial'));else if(has('vulcan','lava','magma'))p.kind='lava';else if(has('gelad','glacial','frozen'))p.kind='ice';else if(has('ocean','submers'))p.kind='ocean';else if(has('desert','arido'))p.kind='desert';else p.kind='terrestrial';
  p.lore={summary:p.name+' é um '+worldClass(p).toLowerCase()+' moldado pela seguinte visão: '+prompt.trim().replace(/[.!?]+$/,'')+'. Sua geografia, seu clima e sua história evoluíram em conjunto, dando origem a paisagens singulares.',biomes:biomes+'. As zonas climáticas variam conforme a latitude, a altitude e as correntes dominantes.',culture,mythology:myth,timeline:'Era da Formação — resfriamento da crosta e formação da atmosfera.\nEra da Vida — surgem ecossistemas adaptados ao clima.\nEra das Civilizações — '+event};
  return p;
}

// Esquema v2: dados independentes da renderização, validados também na importação.
export const BRUSHES = [
  ['navigate','Navegar','mouse'],['raise','Continente','globe'],['lower','Oceano','water'],
  ['mountain','Montanha','mountain'],['river','Rio','water'],['forest','Floresta','forest'],
  ['desert','Deserto','sparkles'],['ice','Gelo','cloud'],['border','Fronteira','border'],
  ['erase','Borracha','undo'],['city','Cidade','pin']
];
export const CIVIL_SECTIONS = [
  ['nations','Nações'],['cities','Cidades'],['species','Espécies'],['religions','Religiões'],
  ['conflicts','Conflitos'],['eras','Eras'],['characters','Personagens'],['organizations','Organizações'],['languages','Idiomas'],['technologies','Tecnologias'],['trade','Rotas comerciais'],['diplomacy','Diplomacia'],['migration','Migrações']
];
export const DEFAULT_STAR = {name:'Aether',color:'#ffb66d',size:1,luminosity:1,belt:false,beltRadius:9,beltWidth:1.8,beltDensity:.6,seed:9032};
export function emptyCivilizations(){return Object.fromEntries(['nations','cities','species','religions','conflicts','eras','characters','organizations','languages','technologies','trade','diplomacy','migration'].map(key=>[key,[]]));}
export function normalizeStar(raw={}){
  raw=raw&&typeof raw==='object'?raw:{};
  return {name:str(raw.name,DEFAULT_STAR.name,55).trim()||DEFAULT_STAR.name,color:hex(raw.color,DEFAULT_STAR.color),
    size:validNum(raw.size,1,.5,2),luminosity:validNum(raw.luminosity,1,.2,2),belt:typeof raw.belt==='boolean'?raw.belt:false,
    beltRadius:validNum(raw.beltRadius,9,4,40),beltWidth:validNum(raw.beltWidth,1.8,.3,5),beltDensity:validNum(raw.beltDensity,.6,0,1),seed:Math.floor(validNum(raw.seed,9032,0,2147483647))};
}
const brushKinds=new Set(['raise','lower','mountain','river','forest','desert','ice','border','erase']);
export function normalizeEdits(raw){
  if(!Array.isArray(raw))return [];
  return raw.slice(0,300).filter(s=>s&&brushKinds.has(s.tool)&&Array.isArray(s.points)).map(s=>({
    tool:s.tool,size:validNum(s.size,.025,.004,.12),strength:validNum(s.strength,.7,.1,1),color:hex(s.color,'#f0bf75'),
    points:s.points.slice(0,350).filter(p=>p&&Number.isFinite(p.u)&&Number.isFinite(p.v)).map(p=>({u:((p.u%1)+1)%1,v:clamp(p.v)}))
  })).filter(s=>s.points.length);
}
export function normalizeMoons(raw){
  if(!Array.isArray(raw))return [];
  const ids=new Set();
  return raw.slice(0,12).filter(m=>m&&typeof m==='object').map(m=>{
    let id=str(m.id,'',90);if(!id||ids.has(id))id=uid();ids.add(id);
    return {id,name:str(m.name,'Lua',55).trim()||'Lua',size:validNum(m.size,.23,.08,.52),
      distance:validNum(m.distance,3.5,2.8,9),speed:validNum(m.speed,.7,0,3),
      inclination:validNum(m.inclination,8,-45,45),color:hex(m.color,'#a3b2cf'),
      eccentricity:validNum(m.eccentricity,0,0,.72),kind:['rocky','ice','volcanic','artificial'].includes(m.kind)?m.kind:'rocky',seed:Math.floor(validNum(m.seed,8362,0,2147483647))};
  });
}
export function normalizeCivilizations(raw){
  const result=emptyCivilizations();
  for(const [key] of CIVIL_SECTIONS){
    const ids=new Set(),items=raw?.[key];
    if(!Array.isArray(items))continue;
    result[key]=items.slice(0,200).filter(r=>r&&typeof r==='object').map(r=>{
      let id=str(r.id,'',90);if(!id||ids.has(id))id=uid();ids.add(id);
      const obj={id,name:str(r.name,'Sem nome',80).trim()||'Sem nome',description:str(r.description,'',10000)};
      if(key==='nations')Object.assign(obj,{population:Math.round(validNum(r.population,0,0,1e12)),government:str(r.government,'',120),color:hex(r.color,'#f0bf75'),capital:str(r.capital,'',100),flag:str(r.flag,'',60),economy:str(r.economy,'',200),language:str(r.language,'',100),founded:Math.round(validNum(r.founded,0,-10000,100000)),growth:validNum(r.growth,.12,-2,2),technology:validNum(r.technology,1,0,10),latitude:validNum(r.latitude,0,-90,90),longitude:validNum(r.longitude,0,-180,180)});
      if(key==='cities')Object.assign(obj,{population:Math.round(validNum(r.population,0,0,1e12)),nationId:str(r.nationId,'',90),latitude:validNum(r.latitude,0,-90,90),longitude:validNum(r.longitude,0,-180,180)});
      if(key==='species')Object.assign(obj,{population:Math.round(validNum(r.population,0,0,1e12)),habitat:str(r.habitat,'',150)});
      if(key==='religions')Object.assign(obj,{followers:Math.round(validNum(r.followers,0,0,1e12)),tradition:str(r.tradition,'',150)});
      if(key==='conflicts')Object.assign(obj,{parties:str(r.parties,'',200),era:str(r.era,'',100),status:['Ativo','Encerrado','Latente'].includes(r.status)?r.status:'Latente',year:Math.round(validNum(r.year,0,-10000,100000)),endYear:Math.round(validNum(r.endYear,0,-10000,100000)),nationId:str(r.nationId,'',90),destinationId:str(r.destinationId,'',90),loss:validNum(r.loss,0,0,.9)});
      if(['characters','organizations','languages','technologies','trade','diplomacy','migration'].includes(key))Object.assign(obj,{nationId:str(r.nationId,'',90),related:str(r.related,'',180),category:str(r.category,'',100),year:Math.round(validNum(r.year,0,-10000,100000)),latitude:validNum(r.latitude,0,-90,90),longitude:validNum(r.longitude,0,-180,180),endLatitude:validNum(r.endLatitude,0,-90,90),endLongitude:validNum(r.endLongitude,0,-180,180)});
      if(key==='characters')Object.assign(obj,{parentA:str(r.parentA,'',90),parentB:str(r.parentB,'',90)});
      if(key==='migration')Object.assign(obj,{destinationId:str(r.destinationId,'',90),people:Math.round(validNum(r.people,0,0,1e12))});
      if(key==='eras')Object.assign(obj,{start:Math.round(validNum(r.start,0,-1e9,1e9)),end:Math.round(validNum(r.end,0,-1e9,1e9))});
      return obj;
    });
  }
  return result;
}
export function newMoon(index=0){
  return {id:uid(),name:'Lua '+(index+1),size:.23,distance:Math.min(9,3.6+index*.65),speed:.7,inclination:8,eccentricity:0,kind:'rocky',color:'#a3b2cf',seed:Math.floor(Math.random()*2147483647)};
}
export function textureWidth(quality){return quality==='high'?1536:quality==='low'?768:1024;}
export function latLon(u,v){return {latitude:Math.round((90-v*180)*100)/100,longitude:Math.round((u*360-180)*100)/100};}
export function uvFromLatLon(latitude,longitude){return {u:((longitude+180)/360+1)%1,v:(90-latitude)/180};}
