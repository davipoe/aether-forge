import {clamp,uid} from './utils.js';

export const WORLD_TYPES = [['terrestrial','Terrestre'],['ocean','Oceânico'],['desert','Desértico'],['ice','Glacial'],['lava','Vulcânico'],['gas','Gigante gasoso'],['icegiant','Gigante de gelo'],['dwarf','Planeta anão'],['artificial','Mundo artificial']];
export const BODY_TYPES = [['star','Estrela companheira'],['blackhole','Buraco negro'],['comet','Cometa'],['asteroid','Asteroide'],['nebula','Nebulosa'],['station','Estação orbital']];
export const MAP_LAYERS = [['surface','Superfície'],['height','Elevação'],['climate','Temperatura'],['biomes','Biomas'],['plates','Placas tectônicas'],['currents','Correntes oceânicas'],['political','Mapa político'],['population','Densidade populacional'],['trade','Rotas comerciais']];
export const DEFAULT_PHYSICS={kind:'terrestrial',radiusKm:6371,massEarth:1,dayHours:24,axialTilt:23.4,yearDays:365,eccentricity:0,season:0,displacement:.45,atlasLayer:'surface',calendarName:'Era Comum',calendarMonths:12,unitName:'km',unitKm:1};
const S=(v,d='',n=200)=>typeof v==='string'?v.slice(0,n):d;
const N=(v,d,a,b)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,a,b):d;
export function normalizePhysics(raw={},base=DEFAULT_PHYSICS){
  const p={};p.kind=WORLD_TYPES.some(([k])=>k===raw.kind)?raw.kind:base.kind||'terrestrial';
  for(const [k,a,b] of [['radiusKm',20,150000],['massEarth',.000001,5000],['dayHours',1,5000],['axialTilt',0,180],['yearDays',1,100000],['eccentricity',0,.72],['season',0,1],['displacement',0,1],['calendarMonths',1,60],['unitKm',.000001,1e9]])p[k]=N(raw[k],base[k]??DEFAULT_PHYSICS[k],a,b);
  p.atlasLayer=MAP_LAYERS.some(([k])=>k===raw.atlasLayer)?raw.atlasLayer:base.atlasLayer||'surface';p.calendarName=S(raw.calendarName,base.calendarName||'Era Comum',70);p.unitName=S(raw.unitName,base.unitName||'km',30);return p;
}
export const kindName=k=>WORLD_TYPES.find(x=>x[0]===k)?.[1]||'Terrestre';
export const bodyName=k=>BODY_TYPES.find(x=>x[0]===k)?.[1]||'Corpo celeste';
export function applyWorldPreset(p,kind){
  const presets={
    terrestrial:{oceanLevel:.65,temperature:.48,cloudDensity:.55,landColor:'#5f816c',oceanColor:'#184b85',atmosphereColor:'#76baff',radiusKm:6371,massEarth:1,atmosphereDensity:.68,dayHours:24},
    ocean:{oceanLevel:.94,temperature:.47,cloudDensity:.68,landColor:'#4d9088',oceanColor:'#125888',atmosphereColor:'#6fccef',radiusKm:7400,massEarth:1.3,atmosphereDensity:.85},
    desert:{oceanLevel:.07,temperature:.83,cloudDensity:.09,landColor:'#bd804e',oceanColor:'#326879',atmosphereColor:'#efb77e',radiusKm:3400,massEarth:.15,atmosphereDensity:.22},
    ice:{oceanLevel:.7,temperature:.08,cloudDensity:.27,landColor:'#a9bacd',oceanColor:'#214271',atmosphereColor:'#9fe9ff',radiusKm:4800,massEarth:.6,atmosphereDensity:.38},
    lava:{oceanLevel:.04,temperature:.96,cloudDensity:.27,landColor:'#8f342c',oceanColor:'#ff7832',atmosphereColor:'#ff6a43',radiusKm:5900,massEarth:.85,atmosphereDensity:.45},
    gas:{oceanLevel:0,temperature:.5,cloudDensity:.95,landColor:'#cba974',oceanColor:'#795d89',atmosphereColor:'#f3c29a',radiusKm:69911,massEarth:317.8,atmosphereDensity:.95,dayHours:10,planetSize:1.7,rings:true,displacement:0},
    icegiant:{oceanLevel:0,temperature:.15,cloudDensity:.75,landColor:'#8dd8df',oceanColor:'#254ca4',atmosphereColor:'#74b9ff',radiusKm:25362,massEarth:14.5,atmosphereDensity:.9,dayHours:17,planetSize:1.4,displacement:0},
    dwarf:{oceanLevel:.01,temperature:.08,cloudDensity:.02,landColor:'#9b989c',oceanColor:'#3d536e',atmosphereColor:'#9db5cc',radiusKm:1188,massEarth:.0022,atmosphereDensity:.04,planetSize:.52},
    artificial:{oceanLevel:.05,temperature:.46,cloudDensity:.08,landColor:'#51667e',oceanColor:'#263349',atmosphereColor:'#8e93ff',radiusKm:3600,massEarth:.32,atmosphereDensity:.4,nightLights:true,cityDensity:.86,displacement:.12}
  };return {...p,kind,...presets[kind],atlasLayer:'surface'};
}
export function physicalStats(p){
  const gravity=p.massEarth/(p.radiusKm/6371)**2,escape=11.186*Math.sqrt(p.massEarth/(p.radiusKm/6371));
  const hab= !['gas','icegiant','lava'].includes(p.kind)&&p.temperature>=.23&&p.temperature<=.75&&p.oceanLevel>=.08&&p.atmosphereDensity>=.15&&gravity>=.3&&gravity<=2.5;
  return {gravity,escape,habitable:hab,density:5.51*p.massEarth/(p.radiusKm/6371)**3};
}
export function newBody(kind='star',n=1){
  const preset={star:[.65,3.1,'#ffcf8d'],blackhole:[.55,5,'#ffab62'],comet:[.12,9,'#91dfff'],asteroid:[.18,7,'#99959c'],nebula:[1.2,12,'#ac79ef'],station:[.13,4,'#c3e3ff']}[kind]||[.2,5,'#a6b2ce'];
  return {id:uid(),kind,name:bodyName(kind)+' '+n,size:preset[0],distance:preset[1],speed:.7,inclination:8,eccentricity:kind==='comet'?.6:.08,color:preset[2],seed:Math.floor(Math.random()*2147483647),parentId:'',description:''};
}
export function normalizeBody(raw){
  const k=BODY_TYPES.some(([k])=>raw?.kind===k)?raw.kind:'asteroid',d=newBody(k);
  return {id:S(raw.id,d.id,90)||d.id,kind:k,name:S(raw.name,d.name,65)||d.name,size:N(raw.size,d.size,.05,3),distance:N(raw.distance,d.distance,.5,60),speed:N(raw.speed,d.speed,0,4),inclination:N(raw.inclination,8,-85,85),eccentricity:N(raw.eccentricity,d.eccentricity,0,.8),color:/^#[0-9a-f]{6}$/i.test(raw.color)?raw.color:d.color,seed:Math.floor(N(raw.seed,d.seed,0,2147483647)),parentId:S(raw.parentId,'',90),description:S(raw.description,'',12000)};
}
export function normalizeBodies(raw){return (Array.isArray(raw)?raw:[]).filter(x=>x&&typeof x==='object').slice(0,100).map(normalizeBody);}
export function normalizeHistory(raw={}){
  return {year:Math.round(N(raw.year,1250,-10000,100000)),events:(Array.isArray(raw.events)?raw.events:[]).filter(e=>e&&typeof e==='object').slice(0,300).map(e=>({id:S(e.id,uid(),90),year:Math.round(N(e.year,0,-10000,100000)),name:S(e.name,'Evento',120),description:S(e.description,'',5000),effect:N(e.effect,0,-.9,2),nationId:S(e.nationId,'',90)}))};
}
export function simulateHistory(p,year=p.history?.year??1250){
  const h=p.history||normalizeHistory(),events=h.events||[];
  const nations=p.civilizations.nations.map((n,i)=>{
    const founded=n.founded??0,years=Math.max(0,year-founded),growth=(n.growth??.3)/100;
    const factor=Math.exp(clamp(years*growth,-10,19));let population=year<founded?0:Math.min(1e12,Math.round(n.population*factor));
    for(const e of events)if(e.year<=year&&e.year>=founded&&(!e.nationId||e.nationId===n.id))population=Math.max(0,Math.min(1e12,Math.round(population*(1+e.effect))));
    for(const conflict of p.civilizations.conflicts||[]){if(conflict.year<=year&&conflict.year>=founded&&[conflict.nationId,conflict.destinationId].includes(n.id))population=Math.round(population*(1-(conflict.loss||0)));}
    const technology=clamp((n.technology??1)+years/310,0,10);
    return {...n,population,technology,active:year>=founded,years};
  });
  for(const migration of (p.civilizations.migration||[])){if(migration.year>year)continue;const from=nations.find(n=>n.id===migration.nationId&&n.active),to=nations.find(n=>n.id===migration.destinationId&&n.active);if(from&&to&&from!==to){const amount=Math.min(from.population,migration.people||0);from.population-=amount;to.population+=amount;}}
  return {year,nations,active:nations.filter(n=>n.active),population:nations.reduce((s,n)=>s+n.population,0),conflicts:(p.civilizations.conflicts||[]).filter(c=>c.year<=year&&year<=c.endYear),relations:(p.civilizations.diplomacy||[]).filter(c=>c.year<=year),migrations:(p.civilizations.migration||[]).filter(c=>c.year<=year),events:events.filter(e=>e.year<=year).sort((a,b)=>a.year-b.year)};
}
// Orbit ellipse with parent/focus at x=0. Visual mechanics, not N-body physics.
export function ellipsePosition(a,angle,e=0){const r=a*(1-e*e)/(1+e*Math.cos(angle));return [r*Math.cos(angle),r*Math.sin(angle)];}
export function createSystemRecord(name,star,current,planets=[]){return {id:uid(),name,position:{x:Math.random()*.76+.12,y:Math.random()*.76+.12},star,current,planets,bodies:[]};}
