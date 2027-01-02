import {clamp,mix,smooth} from './utils.js';
import {textureWidth,uvFromLatLon} from './model.js';
import {buildLayer,geographyOverlay} from './geography.js';
/* Ruído 3D em coordenadas esféricas: longitude sem costura e polos contínuos. */
export function random(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
export function noiseFactory(seed){
  const rand=random(seed),size=64,mask=size-1,table=new Float32Array(size*size*size);for(let i=0;i<table.length;i++)table[i]=rand();
  const ix=(x,y,z)=>((z&mask)*size+(y&mask))*size+(x&mask);
  return (x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
    return mix(mix(mix(table[ix(i,j,k)],table[ix(i+1,j,k)],u),mix(table[ix(i,j+1,k)],table[ix(i+1,j+1,k)],u),v),mix(mix(table[ix(i,j,k+1)],table[ix(i+1,j,k+1)],u),mix(table[ix(i,j+1,k+1)],table[ix(i+1,j+1,k+1)],u),v),w);
  };
}
export function fbm(n,x,y,z,oct=5){let value=0,amp=.52,total=0;for(let i=0;i<oct;i++){value+=n(x,y,z)*amp;total+=amp;x=x*2.04+13.7;y=y*2.04-8.3;z=z*2.04+5.1;amp*=.49;}return value/total;}
export function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export function rgb(value){return [parseInt(value.slice(1,3),16),parseInt(value.slice(3,5),16),parseInt(value.slice(5,7),16)];}
function lerpColor(a,b,t){return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];}
const fieldCache=new Map();
export function terrainFields(seed,w,h){
  const key=seed+':'+w+':'+h;if(fieldCache.has(key))return fieldCache.get(key);
  const n=noiseFactory(seed),count=w*h,elevation=new Float32Array(count),detail=new Float32Array(count),moisture=new Float32Array(count),lat=new Float32Array(h);
  const cs=new Float32Array(w),sn=new Float32Array(w);for(let x=0;x<w;x++){const a=x/(w-1)*Math.PI*2;cs[x]=Math.cos(a);sn[x]=Math.sin(a);}
  for(let y=0;y<h;y++){const theta=y/(h-1)*Math.PI,sy=Math.cos(theta),r=Math.sin(theta);lat[y]=Math.abs(sy);for(let x=0;x<w;x++){const j=y*w+x,px=cs[x]*r,py=sy,pz=sn[x]*r;const warpX=fbm(n,px*2.4+11,py*2.4,pz*2.4,3)-.5,warpY=fbm(n,px*2.4,py*2.4+17,pz*2.4,3)-.5,warpZ=fbm(n,px*2.4,py*2.4,pz*2.4+21,3)-.5;
    const a=px*3.1+warpX*1.9,b=py*3.1+warpY*1.9,c=pz*3.1+warpZ*1.9;
    const broad=fbm(n,a,b,c,5),ridge=1-Math.abs(2*n(px*12+5,py*12,pz*12)-1),fine=fbm(n,px*28+5,py*28+2,pz*28,4);
    elevation[j]=broad*.86+n(px*1.1+8,py*1.1-3,pz*1.1)*.14+(fine-.5)*.042;
    detail[j]=fine*.58+ridge*.42;moisture[j]=fbm(n,px*5-19,py*5+3,pz*5+12,4);
  }}
  // Percentil da elevação: nível do oceano é aproximadamente fração de área, não altura arbitrária.
  const hist=new Float64Array(512);let total=0;
  for(let y=0;y<h;y++){const weight=Math.sin(y/(h-1)*Math.PI);for(let x=0;x<w;x++){hist[Math.floor(clamp(elevation[y*w+x])*511)]+=weight;total+=weight;}}
  const fields={elevation,detail,moisture,lat,hist,total};if(w>=512){fieldCache.set(key,fields);while(fieldCache.size>3)fieldCache.delete(fieldCache.keys().next().value);}
  return fields;
}
// Rasterização de traços esféricos. As operações são reversíveis e independentes da resolução.
export function rasterizeEdits(edits,w,h){
  const n=w*h,delta=new Float32Array(n),biome=new Uint8Array(n),biomePower=new Uint8Array(n),river=new Uint8Array(n),border=new Uint8Array(n),borderRGB=new Uint32Array(n);
  if(!edits?.length)return {delta,biome,biomePower,river,border,borderRGB};
  const mask=new Float32Array(n),touched=[];
  const types={forest:1,desert:2,ice:3};
  for(const stroke of edits){
    const small=stroke.tool==='river'||stroke.tool==='border';
    const radius=Math.max(.0015,stroke.size*(small?.18:1));
    touched.length=0;
    for(const point of stroke.points){
      const cx=point.u*w,cy=point.v*h,cos=Math.max(.32,Math.cos((point.v-.5)*Math.PI)),rx=radius*w/cos,ry=radius*h*2;
      for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(h-1,Math.ceil(cy+ry));y++){
        const dy=(y-cy)/ry;for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){
          const dx=(x-cx)/rx,d=Math.hypot(dx,dy);if(d>=1)continue;
          const index=y*w+((x%w+w)%w),weight=(1-smooth(.12,1,d))*stroke.strength;
          if(mask[index]===0)touched.push(index);if(weight>mask[index])mask[index]=weight;
        }
      }
    }
    const color=Number.parseInt(stroke.color.slice(1),16);
    for(const j of touched){
      const a=mask[j],value=Math.round(255*a);mask[j]=0;
      switch(stroke.tool){
        case 'raise':delta[j]=clamp(delta[j]+.34*a,-1,1);break;
        case 'lower':delta[j]=clamp(delta[j]-.42*a,-1,1);break;
        case 'mountain':delta[j]=clamp(delta[j]+.55*a,-1,1);break;
        case 'river':river[j]=Math.max(river[j],value);break;
        case 'border':border[j]=Math.max(border[j],value);borderRGB[j]=color;break;
        case 'erase':delta[j]*=1-a;biomePower[j]*=1-a;river[j]*=1-a;border[j]*=1-a;break;
        default:if(types[stroke.tool]){biome[j]=types[stroke.tool];biomePower[j]=Math.max(biomePower[j],value);}
      }
    }
  }
  return {delta,biome,biomePower,river,border,borderRGB};
}
function oceanThreshold(hist,total,level){
  let threshold=0,acc=0;
  if(level<=.001){const first=hist.findIndex(x=>x>0);return (first<0?0:first/511)-.025;}
  if(level>=.999){let last=hist.length-1;while(last>0&&!hist[last])last--;return last/511+.025;}
  for(let i=0;i<hist.length;i++){acc+=hist[i];if(acc>=level*total){threshold=i/511;break;}}
  return threshold;
}
export function sampleElevation(p,u,v,w=256){
  const h=w/2,{elevation,hist,total}=terrainFields(p.seed,w,h);
  const raster=rasterizeEdits(p.geoEdits,w,h),x=Math.round(((u%1+1)%1)*(w-1)),y=Math.round(clamp(v)*(h-1));
  return elevation[y*w+x]+raster.delta[y*w+x]-oceanThreshold(hist,total,p.oceanLevel);
}
export function makeTerrain(p,w=textureWidth(p.quality),h=w/2,extra=true){
  const {elevation,detail,moisture,lat,hist,total}=terrainFields(p.seed,w,h);
  const threshold=oceanThreshold(hist,total,p.oceanLevel);
  const edits=rasterizeEdits(p.geoEdits,w,h);
  const layer=buildLayer(p),gas=['gas','icegiant'].includes(p.kind),art=p.kind==='artificial';
  const map=canvas(w,h),ctx=map.getContext('2d'),img=ctx.createImageData(w,h),data=img.data;
  const bump=extra?canvas(w,h):null,spec=extra?canvas(w,h):null,bctx=bump?.getContext('2d'),sctx=spec?.getContext('2d'),bimg=bctx?.createImageData(w,h),simg=sctx?.createImageData(w,h);
  const night=extra?canvas(w,h):null,nctx=night?.getContext('2d'),nimg=nctx?.createImageData(w,h);
  const land=rgb(p.landColor),ocean=rgb(p.oceanColor),snow=[222,239,248];
  const sand=lerpColor(land,[205,163,104],.65),darkLand=lerpColor(land,[18,28,34],.25),deep=lerpColor(ocean,[3,12,33],.43),shelf=lerpColor(ocean,[73,183,189],.38);
  for(let y=0;y<h;y++){const polar=lat[y];for(let x=0;x<w;x++){
    const j=y*w+x,k=j*4,e=elevation[j]+edits.delta[j],d=detail[j],m=moisture[j],height=e-threshold;let col,specular=12;
    const seasonal=Math.sin((p.season||0)*2*Math.PI)*Math.sin((p.axialTilt||0)*Math.PI/180)*Math.cos(y/(h-1)*Math.PI)*.28;
    const heat=p.temperature+.27-.86*Math.pow(polar,1.6)-Math.max(0,height)*.65+(m-.5)*.18+seasonal;
    const ice=smooth(.065,-.13,heat+(d-.5)*.11);
    if(height<0){
      col=lerpColor(deep,ocean,smooth(-.23,-.035,height));col=lerpColor(col,shelf,smooth(-.065,-.008,height));const waterDetail=(d-.5)*13;col=col.map(v=>v+waterDetail);specular=65+Math.round(60*smooth(-.15,0,height));
      if(ice>.02){col=lerpColor(col,snow,ice*.94);specular=mix(specular,70,ice);}
    }else{
      const coast=1-smooth(.001,.018+(d-.5)*.008,height);
      const aridity=smooth(.47,.83,heat)*smooth(.65,.29,m);
      const vegetation=smooth(.25,.75,m);
      col=lerpColor(darkLand,land,vegetation*.65+.34);
      col=lerpColor(col,sand,aridity*.8);
      col=lerpColor(col,lerpColor(land,[134,131,126],.75),smooth(.07,.24,height)*(d*.6+.3));
      col=lerpColor(col,sand,coast*.7);
      col=col.map(v=>v+(d-.5)*44+(m-.5)*13);
      col=lerpColor(col,snow,ice*.96);
    }
    const power=edits.biomePower[j]/255;
    if(power&&height>=0){const target=edits.biome[j]===1?lerpColor(land,[23,112,71],.7):edits.biome[j]===2?[197,147,93]:snow;col=lerpColor(col,target,power*.93);}
    if(edits.river[j]&&height>=-.008)col=lerpColor(col,[30,128,180],edits.river[j]/255*.86);
    if(edits.border[j]){const c=edits.borderRGB[j];col=lerpColor(col,[(c>>16)&255,(c>>8)&255,c&255],edits.border[j]/255*.96);}
    // Microcontraste de encostas; a textura bump produz o relevo iluminado de verdade.
    if(height>0&&p.relief>0){const neighbor=y*w+((x+1)%w),slope=e-(elevation[neighbor]+edits.delta[neighbor]);col=col.map(v=>v+clamp(slope*840,-24,24)*p.relief);}
    if(gas){const band=(Math.sin(y/h*42+(m-.5)*4)+Math.sin(y/h*91)*.35)*.5+.5;col=lerpColor(ocean,land,clamp(band));col=col.map(v=>v+(d-.5)*56);const spot=Math.hypot((x/w-.69)*5,(y/h-.55)*12);if(spot<.7)col=lerpColor(col,land,.65*(1-spot));}
    if(art){const grid=Math.max(Math.pow(Math.abs(Math.sin(x/w*100*Math.PI)),35),Math.pow(Math.abs(Math.sin(y/h*54*Math.PI)),32));col=lerpColor(col,[135,193,217],grid*.7);}
    col=layer(x/w,y/h,height,heat,m,col);
    data[k]=clamp(col[0],0,255);data[k+1]=clamp(col[1],0,255);data[k+2]=clamp(col[2],0,255);data[k+3]=255;
    if(extra){const relief=height>0?clamp(height*2.6+d*.22+Math.max(0,edits.delta[j])*.9):0, bv=30+relief*220;for(let c=0;c<3;c++){bimg.data[k+c]=bv;simg.data[k+c]=specular;}bimg.data[k+3]=simg.data[k+3]=255;
      // O mapa emissivo é separado; o shader mascara o hemisfério iluminado.
      let bits=Math.imul(x+179,374761393)+Math.imul(y+83,668265263)+Math.imul(p.seed,1402946737)|0;bits=Math.imul(bits^(bits>>>13),1274126177);const rnd=((bits^(bits>>>16))>>>0)/4294967296;
      const nearCoast=smooth(.19,.01,height),pop=smooth(.33,.73,m)*smooth(.15,.65,d)*nearCoast;
      const lit=p.nightLights&&height>0&&heat>-.06&&rnd<(.006+.05*pop)*p.cityDensity;
      const l=lit?Math.round(100+155*pop):0;
      nimg.data[k]=l;nimg.data[k+1]=Math.round(l*.72);nimg.data[k+2]=Math.round(l*.32);nimg.data[k+3]=255;
    }
  }}
  ctx.putImageData(img,0,0);geographyOverlay(ctx,p,w,h);if(extra){
    bctx.putImageData(bimg,0,0);sctx.putImageData(simg,0,0);nctx.putImageData(nimg,0,0);
    if(p.nightLights)for(const city of p.civilizations?.cities||[]){
      const {u,v}=uvFromLatLon(city.latitude,city.longitude),size=clamp(2+Math.log10(Math.max(1,city.population))*1.05,3,12)*w/1024;
      for(const offset of [-w,0,w]){
        const x=u*w+offset,y=v*h,g=nctx.createRadialGradient(x,y,0,x,y,size);
        g.addColorStop(0,'#fff5bd');g.addColorStop(.18,'rgba(255,190,66,.95)');g.addColorStop(.45,'rgba(255,151,37,.62)');g.addColorStop(1,'rgba(255,151,37,0)');
        nctx.fillStyle=g;nctx.fillRect(x-size,y-size,size*2,size*2);
      }
    }
  }
  return {map,bump,spec,night};
}
const cloudCache=new Map();
export function makeClouds(p,w=1024,h=512){
  const key=p.seed+':'+w+':'+h;
  let field=cloudCache.get(key);
  if(!field){
    const n=noiseFactory(p.seed^0x3c4b2f);field=new Float32Array(w*h);
    const cs=new Float32Array(w),sn=new Float32Array(w);for(let x=0;x<w;x++){const a=x/(w-1)*Math.PI*2;cs[x]=Math.cos(a);sn[x]=Math.sin(a);}
    for(let y=0;y<h;y++){const theta=y/(h-1)*Math.PI,sy=Math.cos(theta),r=Math.sin(theta),latBand=Math.sin(sy*17+2)*.08;for(let x=0;x<w;x++){const px=cs[x]*r,pz=sn[x]*r;const warp=fbm(n,px*3+7,sy*3,pz*3,3)-.5;
      field[y*w+x]=fbm(n,px*6+warp*4,sy*9+warp*1.3,pz*6+warp*3,5)*.83+fbm(n,px*19,sy*25,pz*19,3)*.17+latBand;
    }}
    cloudCache.set(key,field);while(cloudCache.size>3)cloudCache.delete(cloudCache.keys().next().value);
  }
  const c=canvas(w,h),ctx=c.getContext('2d'),img=ctx.createImageData(w,h),data=img.data;
  const threshold=mix(.83,.34,p.cloudDensity),density=mix(.55,.91,p.cloudDensity)*Math.min(1,p.cloudDensity*6);
  for(let i=0;i<field.length;i++){const j=i*4;data[j]=235;data[j+1]=244;data[j+2]=255;data[j+3]=Math.round(smooth(threshold,threshold+.19,field[i])*density*255);}
  // Vórtices de tempestade: braços espirais em latitudes tropicais, derivados da semente.
  const intensity=(p.stormIntensity||0)*Math.min(1,p.cloudDensity*2.5);
  if(intensity>.01){const rnd=random(p.seed^0x54321);
    for(let i=0;i<4;i++){
      const cx=rnd()*w,cy=(.23+rnd()*.54)*h,rr=(.04+rnd()*.042)*w;
      for(let y=Math.max(0,Math.floor(cy-rr));y<Math.min(h,Math.ceil(cy+rr));y++)for(let x=Math.floor(cx-rr);x<Math.ceil(cx+rr);x++){
        const dx=(x-cx)/rr,dy=(y-cy)/rr,d=Math.hypot(dx,dy);if(d>1||d<.065)continue;
        const angle=Math.atan2(dy,dx),a=clamp((Math.sin(angle*3+d*18)*.5+.5))*smooth(1,.35,d)*smooth(.065,.19,d)*intensity;
        const j=(y*w+((x%w+w)%w))*4;data[j+3]=Math.max(data[j+3],Math.round(a*236));
      }
    }
  }
  ctx.putImageData(img,0,0);return c;
}

