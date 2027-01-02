import {$,clamp,mix,smooth} from './utils.js';
import {clone,textureWidth} from './model.js';
import {random,canvas,makeTerrain,makeClouds} from './terrain.js';
import {ellipsePosition} from './universe.js';
/* Motor 3D. Recursos de textura e geometria são descartados ao substituir mundos. */
export async function createEngine(ctx){
  const THREE=await import('three');
  const {OrbitControls}=await import('three/addons/controls/OrbitControls.js');
  const viewport=$('viewport'),renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));renderer.setClearColor(0x04060d,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  viewport.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','Planeta 3D interativo');renderer.domElement.tabIndex=0;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.05,1400);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.05;controls.enablePan=false;controls.rotateSpeed=.55;controls.zoomSpeed=.75;controls.minPolarAngle=.07;controls.maxPolarAngle=Math.PI-.07;
  const lightDir=new THREE.Vector3(-3.5,2,3).normalize();
  const sunLight=new THREE.DirectionalLight(0xffead6,2.85);sunLight.position.copy(lightDir).multiplyScalar(14);scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x85a8df,.22));
  const fill=new THREE.HemisphereLight(0x668dcf,0x1c192c,.32);scene.add(fill);
  const rimLight=new THREE.DirectionalLight(0x84b3ff,.38);rimLight.position.set(4,1,-5);scene.add(rimLight);

  // Estrelas possuem profundidade real; a câmera revela uma discreta paralaxe.
  function starField(count,seed,outer,dust=false){
    const rand=random(seed),position=new Float32Array(count*3),color=new Float32Array(count*3),size=new Float32Array(count);
    for(let i=0;i<count;i++){
      const theta=rand()*Math.PI*2,z=rand()*2-1,r=Math.sqrt(1-z*z),distance=mix(outer*.52,outer,rand());
      position[i*3]=Math.cos(theta)*r*distance;position[i*3+1]=z*distance;position[i*3+2]=Math.sin(theta)*r*distance;
      const warm=rand(),brightness=dust?mix(.07,.19,rand()):mix(.40,1,Math.pow(rand(),1.9));
      color[i*3]=brightness*mix(.6,1,warm);color[i*3+1]=brightness*mix(.79,.94,warm);color[i*3+2]=brightness*mix(1,.81,warm);
      size[i]=dust?mix(12,48,rand()):mix(1.25,3.5,Math.pow(rand(),4));
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(position,3));geo.setAttribute('aColor',new THREE.BufferAttribute(color,3));geo.setAttribute('aSize',new THREE.BufferAttribute(size,1));
    const mat=new THREE.ShaderMaterial({uniforms:{pixelRatio:{value:renderer.getPixelRatio()},dust:{value:dust?1:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`attribute vec3 aColor;attribute float aSize;uniform float pixelRatio;varying vec3 vColor;void main(){vColor=aColor;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*pixelRatio;}`,
      fragmentShader:`varying vec3 vColor;uniform float dust;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),mix(1.7,4.,dust));gl_FragColor=vec4(vColor,a*mix(.92,.16,dust));}`});
    const points=new THREE.Points(geo,mat);points.frustumCulled=false;scene.add(points);return points;
  }
  starField(7200,1635,280);const dust=starField(1100,89423,210,true);
  // Pequena névoa procedural tridimensional, sem fotografias ou imagens remotas.
  const nebulaGeo=new THREE.SphereGeometry(360,36,24);
  const nebulaMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vDir;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){vec3 q=normalize(vDir);float f=n(q*5.)*.56+n(q*12.)*.27+n(q*26.)*.17;float band=exp(-pow(dot(q,normalize(vec3(.34,.83,.22)))+sin(q.x*3.)*.13,2.)*8.);float a=pow(f,2.8)*band*.37;vec3 c=mix(vec3(.06,.13,.27),vec3(.26,.16,.40),f);gl_FragColor=vec4(c,a);}`});
  scene.add(new THREE.Mesh(nebulaGeo,nebulaMat));

  const planetRoot=new THREE.Group();scene.add(planetRoot);
  const radius=1.53,low=matchMedia('(max-width:720px)').matches,geo=new THREE.SphereGeometry(radius,low?80:128,low?52:96);
  function tex(source,color=true){
    const t=new THREE.CanvasTexture(source);if(color)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
  }
  const transitions=new Set();
  // Mistura duas texturas na GPU: sliders não provocam flashes ao recalcular o mapa.
  function crossfadeMaterial(material,initial,configure=null){
    material.map=initial;
    const previous={value:initial},factor={value:1};const state={material,previous,factor,started:0,old:null};
    material.onBeforeCompile=shader=>{
      shader.uniforms.previousMap=previous;shader.uniforms.mapMix=factor;
      shader.fragmentShader='uniform sampler2D previousMap;\nuniform float mapMix;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec4 sampledDiffuseColor=mix(texture2D(previousMap,vMapUv),texture2D(map,vMapUv),mapMix);
          diffuseColor*=sampledDiffuseColor;
        #endif
      `);
      configure?.(shader);
    };
    material.customProgramCacheKey=()=> configure?'aether-night-blend-v2':'aether-map-blend-v2';
    state.replace=next=>{
      if(next===material.map)return;if(state.old&&state.old!==material.map)state.old.dispose();
      state.old=material.map;previous.value=state.old;factor.value=0;material.map=next;state.started=performance.now();transitions.add(state);
    };
    return state;
  }
  const initial=makeTerrain(ctx.current),initialTex=tex(initial.map);
  const sunView={value:lightDir.clone()};
  const surfaceMat=new THREE.MeshPhongMaterial({map:initialTex,bumpMap:tex(initial.bump,false),bumpScale:.018+ctx.current.relief*.03,specularMap:tex(initial.spec,false),shininess:48,specular:new THREE.Color(0x567f9f),emissive:0xffffff,emissiveMap:tex(initial.night),emissiveIntensity:2.05});
  surfaceMat.displacementMap=surfaceMat.bumpMap;surfaceMat.displacementScale=ctx.current.displacement*.15;surfaceMat.displacementBias=-ctx.current.displacement*.018;
  const surfaceFade=crossfadeMaterial(surfaceMat,initialTex,shader=>{
    shader.uniforms.forgeSunDirection=sunView;
    shader.fragmentShader='uniform vec3 forgeSunDirection;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float forgeDay=dot(normalize(vNormal),normalize(forgeSunDirection));
      totalEmissiveRadiance *= 1.0-smoothstep(-0.20,0.10,forgeDay);
    `);
  });
  const surface=new THREE.Mesh(geo,surfaceMat);surface.rotation.z=-.12;planetRoot.add(surface);
  ctx.tools?.setMap(initial.map);
  const cloudMat=new THREE.MeshPhongMaterial({map:tex(makeClouds(ctx.current,768,384)),transparent:true,depthWrite:false,opacity:.86,color:0xffffff,shininess:6,specular:0x263a54});
  const cloudFade=crossfadeMaterial(cloudMat,cloudMat.map);const cloudMesh=new THREE.Mesh(new THREE.SphereGeometry(radius*1.015,96,64),cloudMat);cloudMesh.rotation.z=-.12;cloudMesh.renderOrder=3;planetRoot.add(cloudMesh);
  const atmosphereColor=new THREE.Color(ctx.current.atmosphereColor);const airDensity={value:ctx.current.atmosphereDensity};
  function atmosphereMaterial(side,strength,outer){
    return new THREE.ShaderMaterial({uniforms:{glowColor:{value:atmosphereColor},strength:{value:strength},sunDirection:{value:lightDir},outer:{value:outer?1:0},airDensity},side,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`varying vec3 vNormal;varying vec3 vView;varying vec3 vWorld;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vNormal=normalize(normalMatrix*normal);vView=normalize(-mv.xyz);vWorld=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform vec3 glowColor;uniform float strength;uniform float outer;uniform float airDensity;uniform vec3 sunDirection;varying vec3 vNormal;varying vec3 vView;varying vec3 vWorld;void main(){float nd=abs(dot(normalize(vNormal),normalize(vView)));float fresnel=pow(max(0.,1.-nd),mix(3.8,2.35,outer));float sunlight=.18+.82*smoothstep(-.38,.7,dot(normalize(vWorld),sunDirection));float airGlow=pow(smoothstep(0.,.34,nd),1.45);float phase=.76+.24*pow(max(0.,dot(normalize(vWorld),sunDirection)),2.);float a=mix(fresnel,airGlow,outer)*strength*sunlight*phase*airDensity*1.55;gl_FragColor=vec4(mix(glowColor,vec3(.58,.76,1.),fresnel*.15),a);
#include <colorspace_fragment>
}`});
  }
  const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(radius*1.064,96,64),atmosphereMaterial(THREE.BackSide,.49,true));atmosphere.renderOrder=1;planetRoot.add(atmosphere);
  const rim=new THREE.Mesh(new THREE.SphereGeometry(radius*1.004,100,64),atmosphereMaterial(THREE.FrontSide,.16,false));rim.renderOrder=4;planetRoot.add(rim);

  const ringUniforms={ringColor:{value:new THREE.Color(ctx.current.ringColor)},alpha:{value:ctx.current.rings?1:0},sunDirection:{value:lightDir},planetRadius:{value:radius}};
  const ringMat=new THREE.ShaderMaterial({uniforms:ringUniforms,side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 vPosition;varying vec3 vWorld;void main(){vPosition=position;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 ringColor;uniform float alpha;uniform float planetRadius;uniform vec3 sunDirection;varying vec3 vPosition;varying vec3 vWorld;float hash(float n){return fract(sin(n*127.1)*43758.54);}void main(){float r=length(vPosition.xy);float t=(r-1.96)/.92;float lines=.52+.23*sin(t*112.+sin(t*34.)*3.)+.13*sin(t*263.)+.06*sin(t*363.);float band=.56+.44*sin(t*23.+.2);float gap=1.-.8*exp(-pow((t-.57)/.037,2.));float edge=smoothstep(0.,.055,t)*(1.-smoothstep(.93,1.,t));float ray=dot(vWorld,sunDirection);float d=length(vWorld-ray*sunDirection);float shade=ray<0.?mix(.17,1.,smoothstep(planetRadius*.88,planetRadius*1.13,d)):1.;float a=clamp(lines*band*gap*edge,0.,1.)*.70*alpha;vec3 c=mix(ringColor,vec3(.8,.84,.94),.12)*shade;gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
}`});
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.96,2.88,144,24),ringMat);ring.rotation.set(1.16,-.32,0);ring.renderOrder=2;ring.visible=ctx.current.rings;planetRoot.add(ring);

  // Luas em órbitas independentes, com trilhas inclinadas e textura mineral procedural.
  const moonGeometry=new THREE.SphereGeometry(1,42,28), moonRoot=new THREE.Group(), detailMoons=[];
  planetRoot.add(moonRoot);
  function orbitPosition(distance,angle,inclination,target,e=0){
    const [x,z]=ellipsePosition(distance,angle,e);target.set(x,z*Math.sin(inclination),z*Math.cos(inclination));return target;
  }
  function orbitTrail(distance,inclination,color,opacity=.28,e=0){
    const points=[];for(let j=0;j<160;j++){const a=j/160*Math.PI*2;points.push(orbitPosition(distance,a,inclination,new THREE.Vector3(),e));}
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));
  }
  function disposeChildren(root,shared=[]){
    root.traverse(obj=>{if(obj===root)return;if(obj.geometry&&!shared.includes(obj.geometry))obj.geometry.dispose();if(obj.material){obj.material.map?.dispose();obj.material.dispose();}});
    root.clear();
  }
  function moonTexture(m){
    const c=canvas(256,128),c2=c.getContext('2d'),img=c2.createImageData(256,128),rand=random(m.seed),craters=Array.from({length:38},()=>({x:rand()*256,y:rand()*128,r:3+rand()*13}));
    for(let y=0;y<128;y++)for(let x=0;x<256;x++){
      let val=124+rand()*45+25*Math.sin(x*.19+y*.14);
      for(const crater of craters){const dx=Math.min(Math.abs(x-crater.x),256-Math.abs(x-crater.x)),dy=y-crater.y,d=Math.hypot(dx,dy)/crater.r;if(d<1.12)val+=d<.76?-24*(1-d*.45):28*Math.max(0,1-Math.abs(d-.90)*5);}
      const i=(y*256+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=clamp(val,0,255);img.data[i+3]=255;
    }
    c2.putImageData(img,0,0);return tex(c);
  }
  function makeMoons(root,p,scale,detailed){
    const items=[];
    for(const m of p.moons||[]){
      const distance=m.distance*scale,inclination=m.inclination*Math.PI/180,angle=(m.seed%360)*Math.PI/180;
      const tint=new THREE.Color(m.color);if(m.kind==='ice')tint.lerp(new THREE.Color('#b9e6ff'),.45);if(m.kind==='volcanic')tint.lerp(new THREE.Color('#b85b37'),.55);if(m.kind==='artificial')tint.lerp(new THREE.Color('#7183ae'),.4);const mat=new THREE.MeshPhongMaterial({color:tint,shininess:m.kind==='ice'?24:4,specular:0x222832,map:detailed?moonTexture(m):null});
      const body=new THREE.Mesh(moonGeometry,mat);body.scale.setScalar(m.size*scale);orbitPosition(distance,angle,inclination,body.position,m.eccentricity);body.userData.moon=m.id;body.userData.planet=p.id||'draft';root.add(body);
      if(detailed)root.add(orbitTrail(distance,inclination,0xa3b4d4,.22,m.eccentricity));
      items.push({body,angle,distance,inclination,eccentricity:m.eccentricity||0,speed:m.speed*.34/Math.sqrt(m.distance)});
    }return items;
  }
  function rebuildMoons(){
    disposeChildren(moonRoot,[moonGeometry]);detailMoons.splice(0,detailMoons.length,...makeMoons(moonRoot,ctx.current,1,true));
    for(const b of ctx.bodies.filter(b=>ctx.current.id&&b.parentId===ctx.current.id)){const shape=b.kind==='station'?new THREE.BoxGeometry(1.6,.5,.5):b.kind==='asteroid'?new THREE.DodecahedronGeometry(1):moonGeometry;const mat=new THREE.MeshPhongMaterial({color:b.kind==='blackhole'?0x0a0b12:b.color,emissive:['star','nebula'].includes(b.kind)?b.color:0x000000,emissiveIntensity:.4,shininess:20});const body=new THREE.Mesh(shape,mat);body.scale.setScalar(b.size);body.userData.bodyId=b.id;const angle=(b.seed%360)*Math.PI/180,distance=Math.max(1.8+b.size,b.distance),inclination=b.inclination*Math.PI/180;orbitPosition(distance,angle,inclination,body.position,b.eccentricity);moonRoot.add(body,orbitTrail(distance,inclination,b.color,.28,b.eccentricity));detailMoons.push({body,distance,angle,inclination,eccentricity:b.eccentricity,speed:b.speed*.28/Math.sqrt(distance)});}

  }
  rebuildMoons();
  // Cursor esférico visível apenas ao pintar.
  const brushMarker=new THREE.Mesh(new THREE.RingGeometry(.85,1,48),new THREE.MeshBasicMaterial({color:0xa9e9fe,transparent:true,opacity:.95,side:THREE.DoubleSide,depthTest:true,depthWrite:false}));
  brushMarker.visible=false;brushMarker.renderOrder=8;planetRoot.add(brushMarker);

  // Vista orbital. Os modelos de visão geral são deliberadamente leves.
  const systemRoot=new THREE.Group();scene.add(systemRoot);systemRoot.visible=false;
  const central=new THREE.Group();systemRoot.add(central);
  const orbitalLight=new THREE.PointLight(0xffdfb5,26,0,1.4);central.add(orbitalLight);
  const starMat=new THREE.ShaderMaterial({uniforms:{time:{value:0},starColor:{value:new THREE.Color(ctx.star.color)},luminosity:{value:ctx.star.luminosity}},vertexShader:`varying vec3 vP;varying vec3 vN;void main(){vP=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;uniform vec3 starColor;uniform float luminosity;varying vec3 vP;varying vec3 vN;float hash(vec3 p){return fract(sin(dot(p,vec3(113.1,72.7,37.7)))*43758.54);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){vec3 p=normalize(vP);float t=time*.025;float f=n(p*13.+vec3(t,0.,-t))*.6+n(p*39.+vec3(-t,t,t))*.4;float limb=.62+.38*abs(vN.z);vec3 c=mix(starColor*.42,mix(starColor,vec3(1.),.75),smoothstep(.18,.81,f))*limb*(.65+luminosity*.4);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`});
  const star=new THREE.Mesh(new THREE.SphereGeometry(1.0,64,40),starMat);central.add(star);
  function glowTexture(){const c=canvas(160,160),ctx=c.getContext('2d'),g=ctx.createRadialGradient(80,80,0,80,80,80);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.18,'rgba(255,255,255,.77)');g.addColorStop(.35,'rgba(255,255,255,.27)');g.addColorStop(.58,'rgba(255,255,255,.075)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,160,160);return tex(c);}
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.83,color:ctx.star.color}));glow.scale.set(6.5,6.5,1);central.add(glow);
  const orbitRoot=new THREE.Group();systemRoot.add(orbitRoot);
  const systemGeometry=new THREE.SphereGeometry(1,42,28),orbiting=[],pickables=[],textureQueue=[],extraOrbiting=[];
  const galaxyRoot=new THREE.Group(),galaxyPicks=[];scene.add(galaxyRoot);galaxyRoot.visible=false;
  let maxOrbit=5,refreshTimer=0,beltMesh=null;
  function syncStar(){const st=ctx.star;starMat.uniforms.starColor.value.set(st.color);starMat.uniforms.luminosity.value=st.luminosity;star.scale.setScalar(st.size);glow.material.color.set(st.color);glow.material.opacity=Math.min(.94,.53+st.luminosity*.25);glow.scale.setScalar(6.5*st.size);orbitalLight.color.set(st.color);orbitalLight.intensity=30*st.luminosity;sunLight.color.set(0xffffff).lerp(new THREE.Color(st.color),.36);sunLight.intensity=(ctx.mode==='planet'?2.85:.57)*st.luminosity;}
  syncStar();
  function destroyOrbit(){
    textureQueue.length=0;orbiting.length=0;pickables.length=0;extraOrbiting.length=0;
    disposeChildren(orbitRoot,[systemGeometry,moonGeometry]);beltMesh=null;
  }
  function rebuildSystem(){
    const savedAngles=new Map(orbiting.map(p=>[p.key,p.angle]));destroyOrbit();const entries=[...ctx.planets,...(ctx.current.id?[]:[ctx.current])];const count=entries.length;const spacing=Math.min(2.05,34/Math.max(1,count));maxOrbit=3+Math.max(0,count-1)*spacing;
    entries.forEach((p,i)=>{
      const distance=Math.max(ctx.star.size+.8,p.orbitRadius||3+i*spacing),ps=Math.min(.66,spacing*.34)*(.86+(p.seed%17)/45)*p.planetSize;
      const key=p.id||'draft',angle=savedAngles.get(key)??(p.seed%360)*Math.PI/180+i*.52,inclination=p.orbitInclination*Math.PI/180;
      maxOrbit=Math.max(maxOrbit,distance*(1+p.eccentricity)+ps+Math.max(0,...p.moons.map(m=>m.distance*ps/radius)));
      orbitRoot.add(orbitTrail(distance,inclination,p.id===ctx.current.id||!p.id?0xb5a4ff:0x6b7d9e,(p.id===ctx.current.id||!p.id)?.58:.25,p.eccentricity));
      const group=new THREE.Group();orbitPosition(distance,angle,inclination,group.position,p.eccentricity);orbitRoot.add(group);
      const mat=new THREE.MeshPhongMaterial({color:p.oceanColor,shininess:38,specular:0x30435c});const body=new THREE.Mesh(systemGeometry,mat);body.scale.setScalar(Math.max(.12,ps));body.userData.worldId=p.id;body.userData.draft=!p.id;group.add(body);pickables.push(body);
      // Brilho atmosférico leve e anéis de representação, mantendo os custos por corpo baixos.
      if(count<=30){const localColor=new THREE.Color(p.atmosphereColor);const atm=new THREE.Mesh(systemGeometry,new THREE.ShaderMaterial({uniforms:{c:{value:localColor}},side:THREE.BackSide,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,vertexShader:`varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,fragmentShader:`uniform vec3 c;varying vec3 vN;varying vec3 vV;void main(){float nd=abs(dot(normalize(vN),normalize(vV)));float a=pow(smoothstep(0.,.42,nd),1.6)*.48;gl_FragColor=vec4(c,a);}`}));atm.scale.setScalar(ps*1.105);group.add(atm);}
      if(p.rings){const rm=new THREE.MeshBasicMaterial({color:p.ringColor,transparent:true,opacity:.37,side:THREE.DoubleSide,depthWrite:false});const rmesh=new THREE.Mesh(new THREE.RingGeometry(ps*1.28,ps*1.82,64),rm);rmesh.rotation.set(1.17,-.32,0);group.add(rmesh);}
      orbiting.push({key,group,body,distance,angle,inclination,eccentricity:p.eccentricity,speed:.16/Math.sqrt(distance)*p.orbitSpeed,spin:p.rotationSpeed*.16,moons:count<40?makeMoons(group,p,Math.max(.12,ps)/radius,false):[]});
      textureQueue.push({p:{...clone(p),atlasLayer:'surface'},mat,w:count>40?96:256});
    });
    for(const b of ctx.bodies||[]){
      const parent=orbiting.find(p=>p.key===b.parentId),root=parent?.group||orbitRoot;
      const scale=parent?Math.max(.12,parent.body.scale.x)/radius:1,distance=Math.max(.12,b.distance*scale),angle=(b.seed%360)*Math.PI/180,inclination=b.inclination*Math.PI/180;
      const group=new THREE.Group();root.add(group);orbitPosition(distance,angle,inclination,group.position,b.eccentricity);
      const size=b.size*scale,paint=new THREE.Color(b.color);
      const shape=b.kind==='asteroid'?new THREE.DodecahedronGeometry(1,0):b.kind==='station'?new THREE.BoxGeometry(1.75,.55,.55):systemGeometry;
      const emissive=['star','nebula','blackhole'].includes(b.kind),mat=b.kind==='blackhole'?new THREE.MeshBasicMaterial({color:0x020205}):emissive?new THREE.MeshBasicMaterial({color:paint}):new THREE.MeshPhongMaterial({color:paint,shininess:8});
      const body=new THREE.Mesh(shape,mat);body.scale.setScalar(Math.max(.045,size));body.userData.bodyId=b.id;group.add(body);pickables.push(body);
      if(b.kind==='star'||b.kind==='blackhole'||b.kind==='nebula'){
        const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:paint,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:b.kind==='nebula'?.44:.82}));sprite.scale.setScalar(size*(b.kind==='nebula'?10:5));group.add(sprite);
        if(b.kind==='star'&&(ctx.bodies||[]).filter(x=>x.kind==='star').indexOf(b)<3)group.add(new THREE.PointLight(paint,12*size,0,1.4));
      }
      if(b.kind==='blackhole'){const disk=new THREE.Mesh(new THREE.RingGeometry(size*1.25,size*3,90,12),new THREE.MeshBasicMaterial({color:paint,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));disk.rotation.x=1.15;group.add(disk);}
      if(b.kind==='comet'){const tail=new THREE.Mesh(new THREE.ConeGeometry(size*.46,size*7,16),new THREE.MeshBasicMaterial({color:paint,transparent:true,opacity:.31,depthWrite:false}));tail.rotation.z=-Math.PI/2;tail.position.x=size*3.4;group.add(tail);}
      if(b.kind==='nebula'){body.material.transparent=true;body.material.opacity=.16;const rnd=random(b.seed),xyz=new Float32Array(650*3);for(let i=0;i<650;i++){const a=rnd()*Math.PI*2,r=Math.sqrt(rnd())*size*4;xyz[i*3]=Math.cos(a)*r;xyz[i*3+1]=(rnd()-.5)*size*2;xyz[i*3+2]=Math.sin(a)*r;}const ng=new THREE.BufferGeometry();ng.setAttribute('position',new THREE.BufferAttribute(xyz,3));group.add(new THREE.Points(ng,new THREE.PointsMaterial({color:paint,size:.035,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending})));}
      root.add(orbitTrail(distance,inclination,paint,.28,b.eccentricity));extraOrbiting.push({group,body,distance,angle,inclination,eccentricity:b.eccentricity,speed:b.speed*.14/Math.sqrt(distance),kind:b.kind});
      maxOrbit=Math.max(maxOrbit,(parent?.distance||0)+distance*(1+b.eccentricity)+size*2);
    }
    for(const p of orbiting)for(const m of p.moons)pickables.push(m.body);
    // Cinturão: pontos em um toro procedural de baixo custo, com paralaxe e rotação.
    if(ctx.star.belt&&ctx.star.beltDensity>0){
      const st=ctx.star,rnd=random(st.seed),n=Math.round(2300*st.beltDensity),positions=new Float32Array(n*3),colors=new Float32Array(n*3);
      for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,r=st.beltRadius+(rnd()-.5)*st.beltWidth;
        positions[i*3]=Math.cos(a)*r;positions[i*3+1]=(rnd()-.5)*.22;positions[i*3+2]=Math.sin(a)*r;
        const b=.25+rnd()*.56;colors[i*3]=b;colors[i*3+1]=b*.85;colors[i*3+2]=b*.72;
      }
      const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(positions,3));geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
      beltMesh=new THREE.Points(geom,new THREE.PointsMaterial({size:.065,vertexColors:true,transparent:true,opacity:.75,sizeAttenuation:true,depthWrite:false}));orbitRoot.add(beltMesh);
      maxOrbit=Math.max(maxOrbit,st.beltRadius+st.beltWidth*.5);
    }
    ctx.systemDirty=false;
  }
  function rebuildGalaxy(){disposeChildren(galaxyRoot,[systemGeometry]);galaxyPicks.length=0;
    const rnd=random(93457),n=low?2200:4500,xyz=new Float32Array(n*3),colors=new Float32Array(n*3);for(let i=0;i<n;i++){const a=rnd()*Math.PI*3+(i%4)*Math.PI/2,r=rnd()*18;xyz[i*3]=Math.cos(a)*r+(rnd()-.5)*2.4;xyz[i*3+1]=(rnd()-.5)*1.9;xyz[i*3+2]=Math.sin(a)*r*.85+(rnd()-.5)*2;const bright=.25+rnd()*.75;colors.set([bright*.83,bright*.75,bright],i*3);}
    const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(xyz,3));geom.setAttribute('color',new THREE.BufferAttribute(colors,3));galaxyRoot.add(new THREE.Points(geom,new THREE.PointsMaterial({size:.14,vertexColors:true,transparent:true,opacity:.79,depthWrite:false,blending:THREE.AdditiveBlending})));
    for(const s of ctx.systems){const b=new THREE.Mesh(systemGeometry,new THREE.MeshBasicMaterial({color:s.star.color}));b.position.set((s.position.x-.5)*32,0,(s.position.y-.5)*23);b.scale.setScalar(s.id===ctx.systemId?.62:.42);b.userData.systemId=s.id;galaxyRoot.add(b);galaxyPicks.push(b);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:s.star.color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));sp.position.copy(b.position);sp.scale.setScalar(2.8);galaxyRoot.add(sp);}
  }
  function scheduleSystemRefresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(ctx.mode==='system'){rebuildSystem();if(camera.position.length()<desiredCamera('system').length()*.7)moveCamera('system');}},190);}
  // Gestão de parâmetros visuais; a geração cara só ocorre depois de uma curta pausa.
  const visual={atmosphere:new THREE.Color(ctx.current.atmosphereColor),ring:new THREE.Color(ctx.current.ringColor),rings:ctx.current.rings?1:0,speed:ctx.current.rotationSpeed,air:ctx.current.atmosphereDensity,relief:ctx.current.relief};
  let terrainTimer=0,cloudTimer=0;
  function update(kind){
    const ringAdded=visual.rings===0&&ctx.current.rings;
    visual.atmosphere.set(ctx.current.atmosphereColor);visual.ring.set(ctx.current.ringColor);visual.rings=ctx.current.rings?1:0;visual.speed=ctx.current.rotationSpeed;visual.air=ctx.current.atmosphereDensity;visual.relief=ctx.current.relief;
    if(kind==='star'||kind==='all')syncStar();
    if(kind==='all'||kind==='moons'||kind==='orbit'){rebuildMoons();if(ctx.mode==='planet'&&ctx.current.moons.length&&camera.position.length()<desiredCamera('planet').length()*.85)moveCamera('planet');}
    if(ringAdded&&ctx.mode==='planet'&&camera.position.length()<desiredCamera('planet').length()*.91)moveCamera('planet');
    if(kind==='all'||kind==='terrain'){
      clearTimeout(terrainTimer);const snap=clone(ctx.current);terrainTimer=setTimeout(()=>{
        try{const result=makeTerrain(snap);const newMap=tex(result.map);surfaceFade.replace(newMap);
          surfaceMat.bumpMap.dispose();surfaceMat.specularMap.dispose();surfaceMat.emissiveMap.dispose();surfaceMat.bumpMap=tex(result.bump,false);surfaceMat.displacementMap=surfaceMat.bumpMap;surfaceMat.specularMap=tex(result.spec,false);surfaceMat.emissiveMap=tex(result.night);ctx.tools?.setMap(result.map);
        }catch(e){console.error('Erro ao atualizar terreno',e);ctx.notify('Não foi possível atualizar a textura do terreno.',true);}
      },kind==='all'?35:115);
    }
    if(kind==='all'||kind==='cloud'){
      clearTimeout(cloudTimer);const snap=clone(ctx.current);cloudTimer=setTimeout(()=>{try{cloudFade.replace(tex(makeClouds(snap,768,384)));}catch(e){console.error('Erro ao atualizar nuvens',e);ctx.notify('Não foi possível atualizar as nuvens.',true);}},kind==='all'?60:100);
    }
  }

  let paintMode=false,painting=false;let viewOffset=0,targetOffset=0,viewWidth=innerWidth,viewHeight=innerHeight,move=null,actualSpeed=ctx.current.rotationSpeed;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function panelOffset(){if(innerWidth<=720||$('app').classList.contains('panel-closed'))return 0;return $('panel').getBoundingClientRect().width+16;}
  function applyProjection(){camera.aspect=viewWidth/viewHeight;if(viewOffset>.05){camera.setViewOffset(viewWidth,viewHeight,viewOffset/2,0,viewWidth,viewHeight);}else camera.clearViewOffset();camera.updateProjectionMatrix();}
  function resize(){viewWidth=viewport.clientWidth||innerWidth;viewHeight=viewport.clientHeight||innerHeight;targetOffset=panelOffset();renderer.setPixelRatio(Math.min(devicePixelRatio||1,ctx.current.quality==='low'?1:low?1.35:1.7));renderer.setSize(viewWidth,viewHeight,false);applyProjection();}
  function desiredCamera(which){
    const available=Math.max(260,viewWidth-targetOffset),aspect=available/viewHeight,tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),space=Math.min(1,aspect);
    if(which==='galaxy')return new THREE.Vector3(.12,1.35,.84).normalize().multiplyScalar(30/(tan*space));
    if(which==='system'){const dist=(maxOrbit+1.1)/(tan*space*.87);return new THREE.Vector3(.22,.82,1.14).normalize().multiplyScalar(Math.max(12,dist));}
    const r=Math.max(ctx.current.rings?2.88:radius,...ctx.current.moons.map(m=>m.distance*(1+(m.eccentricity||0))+m.size),...ctx.bodies.filter(b=>ctx.current.id&&b.parentId===ctx.current.id).map(b=>Math.max(1.8+b.size,b.distance)*(1+b.eccentricity)+b.size));const dist=Math.max(ctx.current.rings?9.2:6.65,r/(tan*space*.82));return new THREE.Vector3(0,.20,1).normalize().multiplyScalar(dist);
  }
  function moveCamera(which,instant=false){
    const dest=desiredCamera(which);controls.enabled=false;controls.minDistance=.1;controls.maxDistance=1000;
    move={from:camera.position.clone(),targetFrom:controls.target.clone(),to:dest,start:performance.now(),duration:instant||reduceMotion?0:980,which};
    if(!move.duration){camera.position.copy(dest);controls.target.set(0,0,0);move=null;setCameraLimits(which);controls.enabled=!paintMode;controls.update();}
  }
  function setCameraLimits(which){controls.minDistance=which==='planet'?2.05:2.6;controls.maxDistance=which==='planet'?Math.max(23,desiredCamera(which).length()*1.75):Math.max(35,desiredCamera(which).length()*2.4);}
  function switchMode(which){
    if(which==='system'&&ctx.systemDirty)rebuildSystem();if(which==='galaxy')rebuildGalaxy();
    planetRoot.visible=which==='planet';systemRoot.visible=which==='system';galaxyRoot.visible=which==='galaxy';sunLight.intensity=(which==='planet'?2.85:.57)*ctx.star.luminosity;rimLight.intensity=which==='planet'?.38:.65;
    moveCamera(which);renderer.domElement.animate([{opacity:.48},{opacity:1}],{duration:reduceMotion?0:520,easing:'cubic-bezier(.22,1,.36,1)'});
  }
  function resetCamera(){moveCamera(ctx.mode);}
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),zAxis=new THREE.Vector3(0,0,1);let downPoint=null;
  function setPointer(e){
    const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    scene.updateMatrixWorld();camera.updateMatrixWorld();raycaster.setFromCamera(pointer,camera);
  }
  function paintHit(e){setPointer(e);const hit=raycaster.intersectObject(surface,false)[0];if(!hit){brushMarker.visible=false;return null;}
    const n=hit.point.clone().normalize();brushMarker.position.copy(n).multiplyScalar(radius*1.025);brushMarker.quaternion.setFromUnitVectors(zAxis,n);
    const size=ctx.tools?.getSize()||.025;brushMarker.scale.setScalar(Math.max(.02,radius*size*Math.PI*2));
    brushMarker.visible=true;return {u:((hit.uv.x%1)+1)%1,v:clamp(1-hit.uv.y)};
  }
  function setPaintMode(active){
    if(painting&&!active){ctx.tools?.endPaint();painting=false;}
    paintMode=active;controls.enabled=!active&&!move;brushMarker.visible=false;
  }
  renderer.domElement.addEventListener('pointerdown',e=>{
    if(paintMode&&ctx.mode==='planet'){e.preventDefault();const hit=paintHit(e);if(hit&&ctx.tools?.startPaint(hit.u,hit.v)){painting=true;renderer.domElement.setPointerCapture(e.pointerId);}return;}
    downPoint={x:e.clientX,y:e.clientY};
  });
  renderer.domElement.addEventListener('pointermove',e=>{if(!paintMode||ctx.mode!=='planet')return;const hit=paintHit(e);if(hit&&painting)ctx.tools?.movePaint(hit.u,hit.v);});
  renderer.domElement.addEventListener('pointerleave',()=>{if(!painting)brushMarker.visible=false;});
  renderer.domElement.addEventListener('pointercancel',()=>{if(painting)ctx.tools?.endPaint();painting=false;brushMarker.visible=false;});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(paintMode){if(painting)ctx.tools?.endPaint();painting=false;return;}
    if(!downPoint||Math.hypot(e.clientX-downPoint.x,e.clientY-downPoint.y)>6 ){downPoint=null;return;}downPoint=null;
    setPointer(e);const hit=raycaster.intersectObjects(ctx.mode==='galaxy'?galaxyPicks:ctx.mode==='planet'?detailMoons.map(m=>m.body):pickables,false)[0];if(hit){const d=hit.object.userData;if(d.systemId)ctx.switchSystem(d.systemId);else if(d.bodyId){const b=ctx.bodies.find(b=>b.id===d.bodyId);if(b)ctx.studio?.editBody(b);}else if(d.moon){ctx.studio?.openMoon(d.planet,{id:d.moon});}else if(d.draft)ctx.setMode('planet');else ctx.focusPlanet(d.worldId);}
  });
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();ctx.notify('Contexto 3D interrompido. Recarregue a página se necessário.',true);});
  window.addEventListener('resize',()=>{resize();if(innerWidth<=720&&ctx.mode==='planet'&&camera.position.length()<desiredCamera('planet').length()*.72)moveCamera('planet');});
  if(innerWidth<=720){$('app').classList.remove('panel-open');$('app').classList.add('panel-closed');$('panel').inert=true;$('togglePanel').setAttribute('aria-expanded','false');$('togglePanel').setAttribute('aria-label','Expandir painel');$('togglePanel').title='Expandir painel';}
  resize();viewOffset=targetOffset;applyProjection();camera.position.copy(desiredCamera('planet'));controls.target.set(0,0,0);setCameraLimits('planet');controls.update();
  let last=performance.now();
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(now-last)/1000);last=now;
    if(document.hidden)return;
    const ease=1-Math.exp(-dt*5);
    if(Math.abs(viewOffset-targetOffset)>.08){viewOffset=mix(viewOffset,targetOffset,ease);applyProjection();}
    if(move){const t=move.duration?clamp((now-move.start)/move.duration):1;const q=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
      camera.position.lerpVectors(move.from,move.to,q);controls.target.copy(move.targetFrom).multiplyScalar(1-q);
      camera.lookAt(controls.target);
      if(t>=1){const which=move.which;move=null;setCameraLimits(which);controls.enabled=!paintMode;controls.update();}
    }else controls.update();
    // Interpolação de materiais e velocidade independente da frequência de quadros.
    atmosphereColor.lerp(visual.atmosphere,ease);ringUniforms.ringColor.value.lerp(visual.ring,ease);ringUniforms.alpha.value=mix(ringUniforms.alpha.value,visual.rings,ease);ring.visible=ringUniforms.alpha.value>.012;
    actualSpeed=mix(actualSpeed,visual.speed,ease);airDensity.value=mix(airDensity.value,visual.air,ease);surfaceMat.bumpScale=mix(surfaceMat.bumpScale,.008+visual.relief*.041,ease);cloudMat.opacity=mix(cloudMat.opacity,paintMode?.23:.86,ease);
    if(!ctx.paused){
      if(!paintMode){surface.rotation.y+=dt*actualSpeed*.075*Math.min(3,24/ctx.current.dayHours);cloudMesh.rotation.y+=dt*(actualSpeed*.103+.009)*Math.min(3,24/ctx.current.dayHours);}
      dust.rotation.y+=dt*.0004;
      if(!paintMode&&ctx.mode==='planet')for(const m of detailMoons){m.angle+=dt*m.speed;orbitPosition(m.distance,m.angle,m.inclination,m.body.position,m.eccentricity);m.body.rotation.y+=dt*.08;}
      if(ctx.mode==='system'){starMat.uniforms.time.value+=dt;for(const p of orbiting){p.angle+=dt*p.speed;orbitPosition(p.distance,p.angle,p.inclination,p.group.position,p.eccentricity);p.body.rotation.y+=dt*p.spin;
        for(const m of p.moons){m.angle+=dt*m.speed;orbitPosition(m.distance,m.angle,m.inclination,m.body.position,m.eccentricity);}
      }for(const b of extraOrbiting){b.angle+=dt*b.speed;orbitPosition(b.distance,b.angle,b.inclination,b.group.position,b.eccentricity);b.group.rotation.y=b.kind==='comet'?-b.angle:0;b.body.rotation.y+=dt*.15;}if(beltMesh)beltMesh.rotation.y+=dt*.013;}
    }
    for(const state of transitions){const t=clamp((now-state.started)/420);state.factor.value=t*t*(3-2*t);if(t>=1){state.previous.value=state.material.map;state.old?.dispose();state.old=null;transitions.delete(state);}}
    surface.rotation.z=THREE.MathUtils.degToRad(ctx.current.axialTilt)*-.65;cloudMesh.rotation.z=surface.rotation.z;surfaceMat.displacementScale=ctx.current.displacement*.15;surfaceMat.displacementBias=-ctx.current.displacement*.018;
    if(ctx.mode==='planet'){const eclipse=detailMoons.some(m=>m.body.userData.moon&&m.body.position.dot(lightDir)>0&&m.body.position.clone().normalize().dot(lightDir)>.998);sunLight.intensity=(eclipse?1.05:2.85)*ctx.star.luminosity;}
    camera.updateMatrixWorld();sunView.value.copy(lightDir).transformDirection(camera.matrixWorldInverse);renderer.render(scene,camera);
    // Processa um planeta por quadro, evitando gerar todos os mapas de uma só vez.
    if(ctx.mode==='system'&&textureQueue.length){const {p,mat,w}=textureQueue.shift();const result=makeTerrain(p,w,w/2,false);mat.map=tex(result.map);mat.color.set(0xffffff);mat.needsUpdate=true;}
  }
  requestAnimationFrame(frame);
  $('loading').classList.add('hidden');
  function capture(){renderer.render(scene,camera);renderer.domElement.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='aether-forge.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');}
  return {resize,update,setMode:switchMode,resetCamera,scheduleSystemRefresh,setPaintMode,capture};
}
