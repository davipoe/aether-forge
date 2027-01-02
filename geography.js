import {clamp,mix} from './utils.js';
import {simulateHistory} from './universe.js';
import {terrainFields,rasterizeEdits,random,rgb} from './terrain.js';
const pos=(u,v)=>[Math.sin(v*Math.PI)*Math.cos(u*Math.PI*2),Math.cos(v*Math.PI),Math.sin(v*Math.PI)*Math.sin(u*Math.PI*2)];
const dist=(a,b)=>1-(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);
const uv=(lat,lon)=>({u:((lon+180)/360+1)%1,v:(90-lat)/180});
const mixColor=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export function platesFor(p,n=12){
  const rnd=random(p.seed^0x1258da);return Array.from({length:n},(_,i)=>{const u=rnd(),v=Math.acos(rnd()*2-1)/Math.PI;return {u,v,p:pos(u,v),color:[55+rnd()*150,65+rnd()*130,75+rnd()*135],motion:rnd()*Math.PI*2,i};});
}
function nearestPair(q,items){let f=null,s=null,d=Infinity,e=Infinity;for(const item of items){const t=dist(q,item.p)/(item.weight||1);if(t<d){s=f;e=d;f=item;d=t;}else if(t<e){s=item;e=t;}}return {f,s,d,e};}
export function buildLayer(p){
  const layer=p.atlasLayer||'surface',plates=layer==='plates'?platesFor(p):[];
  const simulated=simulateHistory(p),cities=p.civilizations.cities,centers=simulated.active.map(n=>{
    const city=cities.find(c=>c.nationId===n.id&&c.name===n.capital)||cities.find(c=>c.nationId===n.id),{u,v}=uv(city?.latitude??n.latitude??0,city?.longitude??n.longitude??0);return {p:pos(u,v),color:rgb(n.color),n,weight:Math.max(.18,Math.min(1.7,Math.log10(n.population+10)/5))};
  });
  const densityCities=layer==='population'?cities.slice(0,100).map(c=>{const {u,v}=uv(c.latitude,c.longitude);return {p:pos(u,v),weight:clamp(Math.log10(c.population+1)/8)};}):[];
  return (u,v,height,heat,moisture,color)=>{
    if(layer==='surface'||layer==='trade')return color;
    const wet=height<0;
    if(layer==='height')return wet?mixColor([9,24,61],[47,136,170],clamp(1+height*6)):mixColor(mixColor([45,112,83],[181,134,82],clamp(height*7)),[242,239,225],clamp((height-.17)*5));
    if(layer==='climate')return mixColor(mixColor([52,124,235],[95,225,173],clamp(heat*2)),[239,81,61],clamp((heat-.35)*1.8));
    if(layer==='biomes')return wet?[23,74,117]:heat<.04?[192,227,241]:moisture<.35?[204,151,82]:moisture>.65?[30,119,76]:[112,154,78];
    const q=pos(u,v);
    if(layer==='plates'){const {f,d,e}=nearestPair(q,plates);return e-d<.015?[245,173,111]:mixColor(color,f.color,.76);}
    if(layer==='political'){if(wet)return mixColor(color,[7,24,49],.7);if(!centers.length)return mixColor(color,[94,104,119],.55);const {f,d,e}=nearestPair(q,centers);return (e-d<.013?[240,221,191]:mixColor(color,f.color,.7));}
    if(layer==='population'){let n=0;for(const c of densityCities)n+=Math.exp(-dist(q,c.p)*200)*c.weight;return wet?mixColor(color,[5,17,41],.63):mixColor(mixColor([21,26,48],[135,45,125],clamp(n)),[255,207,95],clamp(n-.45));}
    if(layer==='currents'){const wave=Math.sin(v*36+Math.sin(u*12)*1.2);return wet?mixColor(color,wave>0?[63,214,236]:[128,103,243],Math.pow(Math.abs(wave),8)*.65):mixColor(color,[43,53,65],.6);}
    return color;
  };
}
export function geographyOverlay(ctx,p,w,h){
  if(p.atlasLayer==='plates'){ctx.save();for(const e of p.geology||[]){const x=e.u*w,y=e.v*h,s=3+w*.007*e.strength;ctx.fillStyle=e.kind==='volcano'?'#ff7259':'#ffdf8b';ctx.strokeStyle='#161a28';ctx.lineWidth=1.2;ctx.beginPath();if(e.kind==='volcano'){ctx.moveTo(x,y-s);ctx.lineTo(x+s,y+s);ctx.lineTo(x-s,y+s);ctx.closePath();}else{ctx.arc(x,y,s,0,Math.PI*2);}ctx.fill();ctx.stroke();}ctx.restore();}

  if(p.atlasLayer==='trade'){
    ctx.save();ctx.strokeStyle='#f7d799';ctx.fillStyle='#fff2b3';ctx.lineWidth=Math.max(1,w/350);ctx.setLineDash([w/80,w/170]);
    for(const r of p.civilizations.trade){const a=uv(r.latitude,r.longitude),b=uv(r.endLatitude,r.endLongitude);let dx=b.u-a.u;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
      for(const off of [-1,0,1]){ctx.beginPath();ctx.moveTo((a.u+off)*w,a.v*h);ctx.quadraticCurveTo((a.u+off+dx*.5)*w,(a.v+b.v)*h*.5-h*.07,(a.u+off+dx)*w,b.v*h);ctx.stroke();}
    }ctx.restore();
  }
  if(p.atlasLayer==='currents'){ctx.save();ctx.fillStyle='#d4f9ff';ctx.globalAlpha=.72;const dx=w/14,dy=h/7;for(let y=dy;y<h-dy*.4;y+=dy)for(let x=dx*.5;x<w;x+=dx){const dir=Math.sin(y/h*Math.PI*5)>0?1:-1;ctx.beginPath();ctx.moveTo(x+dir*6,y);ctx.lineTo(x-dir*5,y-4);ctx.lineTo(x-dir*5,y+4);ctx.fill();}ctx.restore();}
}
// Generate suggestive tectonic ridges, volcanic hotspots, and downhill river paths from seeded elevation.
export function generateGeology(p,mode='rivers'){
  const w=160,h=80,f=terrainFields(p.seed,w,h),ed=rasterizeEdits(p.geoEdits,w,h),elev=Float32Array.from(f.elevation,(e,i)=>e+ed.delta[i]),rnd=random(p.seed^(mode==='rivers'?3917:62891)),strokes=[];
  let sea=0,acc=0;for(let i=0;i<f.hist.length;i++){acc+=f.hist[i];if(acc>=p.oceanLevel*f.total){sea=i/511;break;}}
  const point=(i)=>({u:(i%w+.5)/w,v:(Math.floor(i/w)+.5)/h});
  if(mode==='rivers'){
    const starts=Array.from({length:500},()=>Math.floor(rnd()*w*h)).filter(i=>elev[i]>sea+.055).sort((a,b)=>elev[b]-elev[a]).slice(0,15);
    for(const start of starts){let i=start,points=[point(i)],seen=new Set([i]);for(let j=0;j<85&&elev[i]>sea;j++){
      const x=i%w,y=Math.floor(i/w);let best=-1,bh=elev[i];
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const yy=y+dy;if(yy<0||yy>=h)continue;const k=yy*w+((x+dx+w)%w);if(!seen.has(k)&&elev[k]<bh){bh=elev[k];best=k;}}
      if(best<0)break;i=best;seen.add(i);points.push(point(i));
    }if(points.length>3)strokes.push({tool:'river',size:.017,strength:.85,color:'#4cc2e9',points});}
  }else{
    const plates=platesFor(p);for(let y=7;y<h-7;y+=3)for(let x=0;x<w;x+=3){const u=x/w,v=y/h,{f:s,d,e}=nearestPair(pos(u,v),plates);if(e-d<.01&&rnd()<.21&&elev[y*w+x]>sea-.025&&strokes.length<65)strokes.push({tool:'mountain',size:.014+rnd()*.014,strength:.24+rnd()*.3,color:'#eec89b',points:[{u,v}]});}
  }return strokes;
}

export function generateGeologicEvents(p){const plates=platesFor(p),r=random(p.seed^0x11807),events=[];for(let i=0;i<1400&&events.length<28;i++){const u=r(),v=.08+r()*.84,{d,e}=nearestPair(pos(u,v),plates);if(e-d<.018){const kind=events.length%3===0?'volcano':'quake';events.push({kind,u,v,strength:.25+r()*.75,name:kind==='volcano'?'Vulcão '+(events.length+1):'Zona sísmica '+(events.length+1)});}}return events;}
