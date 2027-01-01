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
  p.moons=[{id:'moon-1',name:'Io',size:.23,distance:3.7,speed:1,inclination:10,color:'#ffeeaa',seed:4}];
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
