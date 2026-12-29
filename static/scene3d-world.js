/* Site-specific streets and gardens. Planting lives between landmark lots. */
import { cloudTexture, rockSurface } from '/static/scene3d-expeditions.js';
const wrap=(v,n)=>((v%n)+n)%n;
const random=(i,s=1337)=>{let n=Math.imul(i+s,1597334677);n=Math.imul(n^(n>>>16),2246822519);return((n^(n>>>13))>>>0)/4294967296;};
export function sceneryPoint(x,y,z,travel,direction,cameraZ){
  if(direction==='left'||direction==='right'){const sign=direction==='left'?-1:1;return[sign*(wrap(z+travel+132,264)-132),y,cameraZ-44-sign*x];}
  if(['up','down','ascend','dive'].includes(direction))return[x*1.7,(direction==='up'||direction==='ascend'?1:-1)*(wrap(-z-travel+70,140)-70),cameraZ-26-Math.abs(x)*1.5];
  return[x,y,cameraZ-wrap(-z-travel+12,264)+12];
}
function paving(T,kit){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  const scale={japan:[96,99,102],italy:[151,111,85],china:[117,128,121],usa:[58,66,74]}[kit];
  const tint=(offset)=>'rgb('+scale.map(channel=>Math.round(channel+offset)).join(',')+')';
  c.fillStyle=tint(-15);c.fillRect(0,0,512,512);
  if(kit!=='usa'){
    const height=kit==='italy'?32:64, width=kit==='china'?128:64;
    for(let row=0;row<512/height;row++){
      for(let col=-1;col<512/width;col++){
        const key=row*40+wrap(col,512/width);
        const x=col*width+(row%2)*width*.5, y=row*height;
        const light=(random(key)-.42)*23;
        c.fillStyle=tint(light);c.fillRect(x+1,y+1,width-2,height-2);
        c.fillStyle=tint(light+9);c.fillRect(x+2,y+2,width-4,1);
      }
    }
  }
  for(let i=0;i<14000;i++){
    c.fillStyle=i%2?'rgba(0,0,0,.11)':'rgba(255,255,255,.095)';
    c.fillRect(random(i)*512,random(i+15000)*512,1+random(i+30000)*2,1.5);
  }
  const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(42,126);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function contactShadow(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),shade=c.createRadialGradient(32,32,1,32,32,32);
  shade.addColorStop(0,'rgba(9,13,20,.60)');shade.addColorStop(.52,'rgba(9,13,20,.30)');
  shade.addColorStop(1,'rgba(9,13,20,0)');c.fillStyle=shade;c.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
function facadeSurface(T, kit){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');g.fillStyle='#eeeae5';g.fillRect(0,0,256,256);
  if(kit==='japan'||kit==='china'){
    const gap=kit==='japan'?11:32;
    for(let x=0;x<256;x+=gap){
      g.fillStyle='rgba(65,49,39,.32)';g.fillRect(x,0,2,256);
      g.fillStyle='rgba(91,71,55,.10)';g.fillRect(x+2,0,gap*.38,256);
    }
    g.fillStyle='rgba(64,49,42,.33)';g.fillRect(0,128,256,3);
    g.fillRect(0,237,256,15);
  }else if(kit==='usa'){
    for(let row=0;row<32;row++){
      for(let col=-1;col<13;col++){
        const x=col*21+row%2*10,y=row*8;
        g.fillStyle='rgba(54,47,45,'+(.06+random(row*31+col)*.19)+')';
        g.fillRect(x+1,y+1,19,6);
      }
    }
  }else{
    for(let i=0;i<350;i++){
      g.save();g.translate(random(i)*256,random(i+80)*256);
      g.scale(3+random(i+31)*22,2+random(i+93)*18);
      const shade=g.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'rgba(87,66,42,.07)');shade.addColorStop(1,'rgba(87,66,42,0)');
      g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
    }
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}
function pitchedRoof(T,curved){
  const profile=curved?[[-1,.10],[-.88,0],[-.6,.22],[0,.7],[.6,.22],[.88,0],[1,.1]]:[[-1,0],[0,.7],[1,0]];
  const vertices=[],indices=[];
  for(const z of [-1,1])for(const [x,y]of profile)vertices.push(x,y,z);
  const n=profile.length;for(let i=0;i<n-1;i++)indices.push(i,n+i,i+1,i+1,n+i,n+i+1);
  indices.push(0,n-1,n, n-1,n*2-1,n);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
// Open eaves widen at the drip edge; the upper ring follows the roof above.
function hipRoof(T, sides, liftedCorners){
  const vertices=[], indices=[];
  for(const [radius,height] of [[1,0],[.80,.10],[.38,.69],[.09,1]]){
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides+Math.PI/4;
      vertices.push(Math.cos(a)*radius,height+(liftedCorners&&radius===1?.12:0),Math.sin(a)*radius);
    }
  }
  for(let row=0;row<3;row++)for(let i=0;i<sides;i++){
    const p=row*sides+i,q=row*sides+(i+1)%sides;
    indices.push(p,p+sides,q,q,p+sides,q+sides);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

function installLandmarks(T,kit,add,box,mat){
  const warmStone=kit==='italy'?0xe5c795:kit==='usa'?0x738a95:kit==='japan'?0xc5ac88:0x9d694c;
  const slate=kit==='italy'?0x965437:kit==='usa'?0x495969:kit==='japan'?0x46494a:0x50665f;
  add('landmarkMass',kit==='china'?new T.CylinderGeometry(1,1,1,8):box,mat(warmStone),20);
  add('landmarkTrim',box,mat(kit==='japan'?0x47372f:kit==='china'?0x754836:0xc2b59b),35);
  add('landmarkRoof',hipRoof(T,kit==='china'?8:4,kit==='japan'||kit==='china'),mat(slate,{side:T.DoubleSide}),20);
  if(kit==='italy'){
    add('dome',new T.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI/2),mat(0xb46542),1);
    add('belfry',box,mat(0x443a39),16);
  }
}

function placeLandmarks(kit, b, put, seed){
  let masses=0, trims=0, roofs=0;
  const mass=(...v)=>put('landmarkMass',masses++,...v), trim=(...v)=>put('landmarkTrim',trims++,...v);
  const roof=(...v)=>put('landmarkRoof',roofs++,...v);
  for(let lot=0;lot<3;lot++){
    const side=lot%2===0?-1:1, x=side*(kit==='usa'?38:35), z=-34-lot*84;
    const s=.87+random(lot+871,seed)*.35;
    if(kit==='italy'){
      if(lot===1){
        mass(x,8*s,z,13*s,16*s,14*s);
        trim(x,16*s,z,13.8*s,.65*s,14.4*s);
        put('dome',0,x,16.3*s,z,7.3*s,9*s,7.3*s);
        mass(x,26*s,z,1.3*s,2.4*s,1.3*s);
        roof(x,27*s,z,1.5*s,1.9*s,1.5*s);
      }else{
        mass(x,11*s,z,5.4*s,22*s,5.4*s);
        mass(x,24.4*s,z,5.1*s,4.8*s,5.1*s);
        for(let band=0;band<4;band++)trim(x,(8+band*6.3)*s,z,5.9*s,.49*s,5.9*s);
        for(let face=0;face<2;face++)for(let arch=0;arch<2;arch++){
          const dz=(arch-.5)*1.6*s,n=(lot/2)*8+face*4+arch;
          put('belfry',n,x+(face?1:-1)*2.56*s,24.6*s,z+dz,.09*s,2.8*s,.79*s);
          put('belfry',n+2,x+dz,24.6*s,z+(face?1:-1)*2.56*s,.79*s,2.8*s,.09*s);
        }
        roof(x,27.15*s,z,4.85*s,6.6*s,4.85*s);
      }
    }else if(kit==='usa'){
      let base=0;
      for(let j=0;j<4;j++){
        const w=(13-j*2.7)*s,h=(31-j*7.3)*s;
        mass(x,base+h/2,z,w,h,w*.83);
        trim(x,base+h,z,w+.45,.45,w*.83+.45);
        base+=h;
      }
      trim(x,base+2.8*s,z,.17,5.6*s,.17);
    }else{
      const tiers=kit==='japan'?3+lot%2:5;
      for(let j=0;j<tiers;j++){
        const width=(8.6-j*1.07)*s, floor=(kit==='japan'?4.8:4.15)*s;
        const y=j*floor;
        const diameter=kit==='china'?.5:1;
        mass(x,y+floor*.55,z,width*.81*diameter,floor*1.1,width*.81*diameter);
        if(kit==='japan')trim(x,y+floor*.91,z,width,.22*s,width);
        roof(x,y+floor*.81,z,width,2.65*s,width);
      }
      const y=tiers*(kit==='japan'?4.8:4.15)*s;
      trim(x,y+2.8*s,z,.16*s,4.8*s,.16*s);
    }
  }
  b.landmarkMass.count=masses;b.landmarkRoof.count=roofs;b.landmarkTrim.count=trims;
}
export function createWorld(T,theme){
  const kit=theme.kit||({torii:'japan',arch:'italy',moonGate:'china',billboard:'usa'}[theme.builders?.[0]])||'japan';
  const group=new T.Group(),batches={},dummy=new T.Object3D();
  const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.9,...extra});
  const add=(name,geo,material,count)=>{const m=new T.InstancedMesh(geo,material,count);m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);batches[name]=m;return m;};
  const box=new T.BoxGeometry(1,1,1),rockTexture=rockSurface(T),paperTexture=rockSurface(T);
  installLandmarks(T,kit,add,box,mat);
  const surfaceMap=paving(T,kit),surface=new T.Mesh(new T.PlaneGeometry(180,540),mat(0xffffff,{map:surfaceMap,bumpMap:surfaceMap,bumpScale:.035,metalness:0}));
  surface.rotation.x=-Math.PI/2;surface.position.y=.035;group.add(surface);
  const waterMat=mat(0x467f87,{roughness:.3,metalness:.25,emissive:0x173b40,emissiveIntensity:.25}),clock={value:0};
  waterMat.onBeforeCompile=shader=>{shader.uniforms.contextClock=clock;shader.fragmentShader='uniform float contextClock;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float wave=sin(vViewPosition.z*3.1+sin(vViewPosition.x*1.8)+contextClock*.6)*sin(vViewPosition.x*2.4+vViewPosition.z*.4);
      diffuseColor.rgb+=vec3(.06,.10,.11)*pow(max(0.0,wave),8.0);`);};
  const river=new T.Mesh(new T.PlaneGeometry(6,540),waterMat);river.rotation.x=-Math.PI/2;river.position.y=.05;group.add(river);
  const shadowMap=contactShadow(T);
  add('shadows',new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}),22);
  add('curbs',box,mat(0xb7b7aa),44);add('beds',box,mat(0x626f42),22);
  add('cliffs',new T.IcosahedronGeometry(1,1),mat(0x94958c,{map:rockTexture}),66);
  add('bamboo',new T.CylinderGeometry(.07,.09,1,6),mat(0x6c824a),154);
  add('leaves',new T.ConeGeometry(.13,1,3),mat(0x849757,{side:T.DoubleSide}),308);
  add('cypress',new T.ConeGeometry(1,1,9),mat(0x354e37),22);
  add('benchwood',box,mat(0x917350),66);add('benchlegs',box,mat(0x444a43),88);
  const facadeMap=facadeSurface(T,kit);
  add('facades',box,mat(0xffffff,{map:facadeMap,bumpMap:facadeMap,bumpScale:.044}),22);
  add('windows',box,mat(kit==='usa'?0xa9cee0:kit==='japan'?0xeee7d0:kit==='china'?0x48392e:0x3a5048,
    {emissive:kit==='usa'?0x507b95:kit==='japan'?0x9e937a:0x172627,emissiveIntensity:kit==='usa'?.3:.12}),1056);
  add('walls',box,mat(kit==='japan'?0xaaa997:0xb7b5a4),22);
  add('eaves',pitchedRoof(T,kit==='china'),mat(kit==='italy'?0xa45d3e:kit==='japan'?0x363f39:0x505b60,{side:T.DoubleSide}),44);
  add('frames',box,mat(kit==='japan'?0x514235:kit==='china'?0x8a4637:0x526b55),2112);
  add('balconies',box,mat(0xd9c6a1),176);
  add('railings',box,mat(0x4d5147),528);
  const arch=new T.Shape();arch.moveTo(-.8,0);arch.lineTo(-.8,1.5);arch.absarc(0,1.5,.8,Math.PI,0,true);arch.lineTo(.8,0);arch.closePath();
  add('arcades',new T.ShapeGeometry(arch),mat(0x403f36,{side:T.DoubleSide}),176);
  add('archtrim',new T.TorusGeometry(.84,.07,5,18,Math.PI),mat(0xe0cbab),176);
  add('cornices',box,mat(kit==='usa'?0x83939a:0xe0cfad),66);add('awnings',box,mat(0x9b6651),44);
  if(kit==='japan'){
    add('curtainRail',box,mat(0x4c3730),22);
    add('noren',new T.PlaneGeometry(1,1),mat(0x324760,{side:T.DoubleSide}),88);
    add('paperLamps',new T.SphereGeometry(1,10,7),mat(0xffc18b,{emissive:0xff8238,emissiveIntensity:.48}),22);
  }else if(kit==='china'){
    add('lampRopes',new T.CylinderGeometry(.035,.035,1,4),mat(0x57443b),66);
    add('lampSilk',new T.SphereGeometry(1,12,8),mat(0xce3f29,{emissive:0xd85421,emissiveIntensity:.43}),66);
    add('tassels',new T.ConeGeometry(.115,1,6),mat(0xe4b156),66);
  }else if(kit==='italy'){
    add('umbrellaPoles',new T.CylinderGeometry(.055,.055,1,6),mat(0x504b3a),22);
    add('canopies',new T.ConeGeometry(1,1,8,1,true),mat(0xbd8158,{side:T.DoubleSide}),22);
    add('tables',new T.CylinderGeometry(1,1,.11,12),mat(0x796149),22);
  }else{
    add('fireLandings',box,mat(0x363e45),66);
    add('fireRails',box,mat(0x41494b),198);add('fireStairs',box,mat(0x42494d),44);
  }
  add('markings',box,new T.MeshBasicMaterial({color:0xd4c692}),66);
  const cloudMap=cloudTexture(T);add('clouds',new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:cloudMap,color:0xe9e6df,transparent:true,opacity:.55,depthWrite:false}),16);
  add('portals',new T.TorusGeometry(1,.03,6,40),mat(theme.cool,{emissive:theme.cool,emissiveIntensity:.7}),14);
  group.userData.ownedTextures=[rockTexture,paperTexture,surfaceMap,cloudMap,shadowMap,facadeMap];
  return{group,batches,dummy,kit,surface,river,paperTexture,clock,style:'',paneSeed:null};
}
export function updateWorld(T,w,{t,travel,direction,cameraZ,seed=1337,artStyle='cinematic',secondaryMotion='none',motionAmount=.35,environment={}}){
  const {batches:b,dummy:d,kit}=w,lateral=direction==='left'||direction==='right',amount=Math.max(0,Math.min(1,Number(motionAmount)||0));
  w.group.position.set(secondaryMotion==='sway'?Math.sin(t*.19)*amount*5:0,secondaryMotion==='rise'?Math.sin(t*.14)*amount*4:0,0);
  w.group.rotation.z=secondaryMotion==='orbit'?Math.sin(t*.12)*amount*.12:0;
  // Vertical travel uses an entirely separate instanced environment. Retain
  // the secondary camera transform it inherits, skip all hidden street lots.
  if(['up','down','ascend','dive'].includes(direction))return;
  w.clock.value=t;w.surface.position.z=cameraZ-100;
  const repeat=w.surface.material.map.repeat;
  const wet=Math.min(1,Math.max(environment.levels?.rain||0,environment.levels?.storm||0,
    ['rain','storm'].includes(environment.weather)?1:0));
  w.surface.material.roughness=.86-.60*wet;
  w.surface.material.color.setScalar(1-.24*wet);
  w.surface.material.map.offset.set(lateral?(direction==='left'?1:-1)*travel/180*repeat.x:0,lateral?0:travel/540*repeat.y);
  w.river.visible=kit==='china';w.river.position.set(0,.05,cameraZ-(lateral?44:100));w.river.rotation.set(-Math.PI/2,0,lateral?Math.PI/2:0);
  for(const m of Object.values(b))m.visible=false;
  const yaw=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),lateral?(direction==='left'?-1:1)*Math.PI/2:0);
  if(w.paneSeed!==seed){
    const colors=(kit==='usa'?[0x557c9c,0x829bad,0xffcb82,0x465c75]
      :kit==='japan'?[0xffe6b9,0xcac0a6,0xc79a61,0x70695e]
      :kit==='china'?[0xadc2bb,0xd19c69,0xb6b8a7,0x818b88]:[0xadbec3,0x727d78,0xe2c495,0xafab9a]).map(v=>new T.Color(v));
    for(let i=0;i<b.windows.instanceMatrix.count;i++){
      b.windows.setColorAt(i,colors[Math.floor(random(i+719,seed)*colors.length)]);
    }
    b.windows.instanceColor.needsUpdate=true;
    w.paneSeed=seed;
  }
  const put=(name,i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{const p=sceneryPoint(x,y,z,travel,direction,cameraZ);
    d.position.set(...p);d.scale.set(sx,sy,sz);d.rotation.set(rx,ry,rz);d.quaternion.premultiply(yaw);d.updateMatrix();b[name].setMatrixAt(i,d.matrix);b[name].visible=true;};
  placeLandmarks(kit,b,put,seed);
  for(let i=0;i<22;i++){
    const side=i%2?1:-1,row=Math.floor(i/2),z=-row*24-12;
    if(kit==='japan'||kit==='china'){
      const bedX=side*(kit==='japan'?7.5:8.5);put('beds',i,bedX,.14,z,3.2,.28,6);
      for(let j=0;j<3;j++)put('cliffs',i*3+j,bedX+(j-1)*.7,.25,z+(j-1)*1.1,.42,.3,.6,0,j);
      for(let j=0;j<7;j++){const h=3+random(i*7+j,seed)*2,px=side*24+(j%3-1)*.4,pz=z+Math.floor(j/3)*.5;
        put('bamboo',i*7+j,px,h/2,pz,1,h,1,0,0,Math.sin(t*.35+i)*.016);
        for(let k=0;k<2;k++)put('leaves',(i*7+j)*2+k,px+(k?-.3:.3),h*.78,pz,1,1.7,1,0,0,k?.8:-.8);}
      put('curbs',i*2,side*(kit==='china'?3.3:5.3),.1,-row*24,.35,.2,24);
      put('curbs',i*2+1,side*(kit==='china'?4:9.7),.1,-row*24,.22,.2,24);
    }
    if(kit==='italy'){
      put('cypress',i,side*24,3.7,z,1.2,7.4,1.2);
      for(let j=0;j<3;j++)put('benchwood',i*3+j,side*7,.85+j*.18,z,2.9,.1,.18);
      for(let j=0;j<4;j++)put('benchlegs',i*4+j,side*7+(j%2?1.1:-1.1),.4,z+(j<2?.3:-.3),.12,.8,.12);
    }
    {
      const garden=kit==='japan'||kit==='china';
      const setback=kit==='usa'?22:garden?25:27;
      const x=side*(setback+random(i+14,seed)*2.8),bz=-row*24+(random(i+79,seed)-.5)*4;
      const h=kit==='usa'?10+random(i,seed)*24:garden?5.2+random(i,seed)*4.3:8+random(i,seed)*7;
      put('shadows',i,x-side*4,.081,bz,18,19,1,-Math.PI/2);
      put('facades',i,x,h/2,bz,12,h,14);
      const streetFace=x-side*6.4;
      if(kit==='japan'){
        put('curtainRail',i,streetFace,2.9,bz,.14,.12,3.8);
        for(let panel=0;panel<4;panel++)put('noren',i*4+panel,streetFace-side*.06,2.18,bz+(panel-1.5)*.88,
          .84,1.37,1,0,side*Math.PI/2,Math.sin(t*.65+i+panel*.4)*.016);
        put('paperLamps',i,streetFace-side*.35,2.63,bz+2.42,.37,.57,.37);
      }else if(kit==='china'){
        for(let lamp=0;lamp<3;lamp++){
          const n=i*3+lamp, z=bz+(lamp-1)*3.1, y=3.45+.20*Math.abs(lamp-1);
          put('lampRopes',n,streetFace,y+.81,z,1,1.05,1);
          put('lampSilk',n,streetFace,y,z,.48,.54,.48);
          put('tassels',n,streetFace,y-.66,z,1,.40,1);
        }
      }else if(kit==='italy'){
        const px=streetFace-side*2.7;
        put('umbrellaPoles',i,px,1.28,bz,1,2.56,1);
        put('canopies',i,px,2.5,bz,1.83,.64,1.83,0,i);
        put('tables',i,px,1,bz,.78,1,.78);
      }else{
        for(let level=0;level<3;level++){
          const n=i*3+level, fy=h*(level+2)/6, px=streetFace-side*.35;
          put('fireLandings',n,px,fy,bz,1.65,.17,3.2);
          for(let bar=0;bar<3;bar++)put('fireRails',n*3+bar,px-side*.80,fy+.25+bar*.22,bz,.06,.05,3.2);
          if(level<2){
            const rise=h/6;
            put('fireStairs',i*2+level,px,fy+rise/2,bz,1.1,.10,Math.hypot(rise,3),-Math.atan2(rise,3));
          }
        }
      }
      const palettes=kit==='usa'?[0x647782,0x7a6b64,0x687170,0x79838d]:kit==='china'?[0xe1ded0,0xd5d2c4]:kit==='japan'?[0xb7a887,0xc2b18f]:[0xd4ad78,0xd0a08b,0xc2b88b,0xe0bd8e];
      b.facades.setColorAt(i,new T.Color(palettes[i%palettes.length]));
      const rows=kit==='usa'?6:2,windowCount=rows*4*2;
      b.windows.count=22*windowCount;
      for(let j=0;j<rows*4;j++){const floor=Math.floor(j/4),col=j%4,wy=garden?(floor+.55)*h/2:(floor+1.35)*h/3,wz=bz+(col-1.5)*2.7;
        for(let face=0;face<2;face++){
          const wx=x+(face?1:-1)*6.02,n=i*windowCount+j*2+face;
          const yy=kit==='usa'?(floor+.65)*h/6:wy,wh=garden?h*.34:kit==='usa'?.65+h*.025:1.45;
          put('windows',n,wx,yy,wz,.045,wh,garden?1.9:1.25);
          if(garden)for(let k=0;k<6;k++){
            const vertical=k<3;
            put('frames',n*6+k,wx+(face?1:-1)*.03,yy+(vertical?0:(k-4)*wh*.35),wz+(vertical?(k-1)*.7:0),
              .075,vertical?wh+.12:.06,vertical?.055:2.05);
          }
          if(kit==='italy')for(let k=0;k<2;k++)put('frames',n*2+k,wx+(face?1:-1)*.045,yy,wz+(k?1:-1)*.87,.09,1.55,.43);
        }
      }
      b.frames.count=garden?22*windowCount*6:kit==='italy'?22*windowCount*2:0;
      for(let j=0;j<3;j++)put('cornices',i*3+j,x,h*(j===0?1:j===1?.1:.52),bz,12.35,.23,14.3);
      for(let j=0;j<2;j++)put('awnings',i*2+j,x-side*6.5,2.5,bz+(j?3:-3),1.1,.2,4.5);
      if(garden){
        put('walls',i,side*(setback-7),.68,-row*24, .5,1.36,20);
        const roofs=kit==='china'?2:1;b.eaves.count=22*roofs;
        for(let j=0;j<roofs;j++)put('eaves',i*roofs+j,x,h+j*.8,bz,6.9-j*.5,1.4,7.7-j*.3);
      }
      if(kit==='italy'){
        b.eaves.count=22;put('eaves',i,x,h,bz,6.6,1.4,7.5);
        for(let face=0;face<2;face++)for(let col=0;col<4;col++){
          const sign=face?1:-1,n=i*8+face*4+col,wz=bz+(col-1.5)*2.7,wx=x+sign*6.06;
          put('arcades',n,wx,0,wz,1,1,1,0,sign*Math.PI/2);
          put('archtrim',n,wx+sign*.025,1.5,wz,1,1,1,0,sign*Math.PI/2);
          put('balconies',n,x+sign*6.4,h*.38,wz,.8,.16,2.2);
          for(let k=0;k<3;k++)put('railings',n*3+k,x+sign*6.76,h*.38+.2+k*.2,wz,.045,.045,2.15);
        }
      }
      if(kit==='usa'){put('curbs',i*2,side*8,.12,-row*24,.3,.24,24);put('curbs',i*2+1,side*12,.06,-row*24,7,.12,24);}
    }
  }
  if(kit==='usa')for(let i=0;i<66;i++)put('markings',i,i%2?.18:-.18,.06,-Math.floor(i/2)*8,.07,.012,3);
  for(let i=0;i<16;i++)put('clouds',i,(random(i+80,seed)-.5)*240,40+random(i+90,seed)*30,-i*16,48,16,1);
  if(artStyle==='psychedelic')for(let i=0;i<14;i++){
    const side=i%2?1:-1,phase=i*2.39+t*.32;
    put('portals',i,side*(10+random(i,seed)*4),3.7+Math.sin(phase)*.7,-i*19,
      2.4,4+Math.sin(phase)*.6,2.4,Math.sin(phase)*.23,phase*.24,side*.26);
  }
  for(const m of Object.values(b))if(m.visible)m.instanceMatrix.needsUpdate=true;
  if(b.facades.instanceColor)b.facades.instanceColor.needsUpdate=true;
}
