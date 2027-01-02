import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT,DEFAULT_STAR,clone,normalizePlanet,normalizeStar,normalizeEdits,normalizeMoons,normalizeCivilizations,localConcept,latLon,uvFromLatLon,textureWidth} from './model.js';
import {noiseFactory,rasterizeEdits,terrainFields,sampleElevation} from './terrain.js';

test('importação v1 preserva os dados e inicializa as estruturas v2',()=>{
  const p=normalizePlanet({name:'Astra',oceanLevel:.8,temperature:.3,lore:{summary:'Planeta azul'}});
  assert.equal(p.name,'Astra');assert.equal(p.oceanLevel,.8);assert.equal(p.lore.summary,'Planeta azul');
  assert.deepEqual(p.geoEdits,[]);assert.deepEqual(p.moons,[]);assert.deepEqual(p.civilizations.cities,[]);
  assert.equal(p.quality,'medium');assert.equal(p.atmosphereDensity,.65);
});
test('validação e round trip de JSON v2',()=>{
  const p=clone(DEFAULT);p.geoEdits=[{tool:'raise',size:.025,strength:.8,color:'#abcdef',points:[{u:.4,v:.5}]}];
  p.moons=[{id:'moon-1',name:'Io',size:.23,distance:3.7,speed:1,inclination:10,color:'#ffeeaa',seed:4,eccentricity:0,kind:'rocky'}];
  p.civilizations.cities=[{id:'city-1',name:'Aurora',population:6000,nationId:'',latitude:-14,longitude:30,description:'Cidade costeira'}];
  const normalized=normalizePlanet(JSON.parse(JSON.stringify(p)),DEFAULT,true);
  assert.equal(normalized.geoEdits.length,1);assert.deepEqual(normalized.moons,p.moons);assert.deepEqual(normalized.civilizations.cities,p.civilizations.cities);
  assert.equal(normalizeStar({size:999}).size,2);assert.equal(normalizeStar({color:'bad'}).color,DEFAULT_STAR.color);
  assert.equal(textureWidth('high'),1536);
});
test('pincéis modificam altitude, biomas e cruzam o antimeridiano',()=>{
  const stamps=normalizeEdits([{tool:'raise',size:.07,strength:1,color:'#ffffff',points:[{u:.99,v:.5}]},{tool:'forest',size:.04,strength:1,color:'#ffffff',points:[{u:.5,v:.5}]}]);
  const raster=rasterizeEdits(stamps,128,64);
  assert.ok(raster.delta[32*128]>0);assert.ok(raster.delta[32*128+125]>0);assert.equal(raster.biome[32*128+64],1);
  const erased=rasterizeEdits([...stamps,{tool:'erase',size:.07,strength:1,color:'#ffffff',points:[{u:.99,v:.5}]}],128,64);
  assert.ok(erased.delta[32*128+127]<raster.delta[32*128+127]);
});
test('geografia determinística, coordenadas e prompt local',()=>{
  const a=noiseFactory(123),b=noiseFactory(123);assert.equal(a(1.2,3.4,5.6),b(1.2,3.4,5.6));
  const c=latLon(.25,.75);assert.deepEqual(c,{latitude:-45,longitude:-90});assert.deepEqual(uvFromLatLon(c.latitude,c.longitude),{u:.25,v:.75});
  const p=localConcept('Planeta oceânico gelado com anéis violeta e cidades submersas',DEFAULT);
  assert.equal(p.rings,true);assert.ok(p.temperature<.2);assert.ok(p.oceanLevel>.8);assert.ok(p.cityDensity>0);
});
test('listas e números inválidos são limitados',()=>{
  assert.equal(normalizeMoons([{distance:-1,size:999,name:'Lua'}])[0].distance,2.8);
  assert.equal(normalizeCivilizations({cities:[{name:'Cidade',latitude:400,longitude:-300,population:-10}]}).cities[0].latitude,90);
  assert.equal(normalizeEdits([{tool:'invalid',points:[{u:0,v:0}]}]).length,0);
});

import {WORLD_TYPES,applyWorldPreset,normalizePhysics,physicalStats,normalizeBodies,newBody,simulateHistory,ellipsePosition} from './universe.js';
import {buildLayer,generateGeology,platesFor} from './geography.js';
test('classes planetárias e propriedades físicas preservadas',()=>{const p=normalizePlanet(applyWorldPreset(clone(DEFAULT),'gas'));assert.equal(p.kind,'gas');assert.ok(p.massEarth>100);assert.equal(physicalStats(p).habitable,false);assert.equal(normalizePhysics({eccentricity:2}).eccentricity,.72);assert.ok(Math.abs(physicalStats(DEFAULT).gravity-1)<.001);});
test('objetos celestes e órbitas elípticas',()=>{const b=newBody('comet');const x=normalizeBodies([{...b,distance:900,parentId:'world-1'}])[0];assert.equal(x.distance,60);assert.equal(x.kind,'comet');assert.equal(x.parentId,'world-1');assert.ok(Math.abs(ellipsePosition(10,0,.4)[0]-6)<.001);assert.ok(Math.abs(ellipsePosition(10,Math.PI,.4)[0]+14)<.001);});
test('simulação histórica determinística sem mutar população base',()=>{const p=clone(DEFAULT);p.civilizations.nations=normalizeCivilizations({nations:[{id:'n',name:'Aurora',population:1000,founded:100,growth:1}]}).nations;p.history.events=[{year:150,nationId:'n',effect:.5}];assert.equal(simulateHistory(p,99).population,0);assert.equal(simulateHistory(p,100).population,1000);assert.ok(simulateHistory(p,200).population>4000);assert.equal(p.civilizations.nations[0].population,1000);});
test('camadas geográficas e geração de cordilheiras e rios',()=>{const p=clone(DEFAULT);p.atlasLayer='plates';const l=buildLayer(p);assert.equal(l(.3,.4,.1,.5,.5,[50,70,90]).length,3);assert.deepEqual(platesFor(p),platesFor(p));for(const mode of ['rivers','mountains'])assert.ok(generateGeology(p,mode).every(s=>s.points.length>0));});
