"use strict";

window.VFCreative = (() => {
  const activeText = p => Boolean(p.style.creative?.enabled);
  const activeBackground = p => (p.background.creativeLayers || []).some(layer => layer.enabled !== false && layer.opacity > 0);
  const hash = n => ((Math.sin(n * 127.1 + 31.7) * 43758.5453) % 1 + 1) % 1;
  const alphabet = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, {granularity:"grapheme"}) : null;
  const letters = text => alphabet ? Array.from(alphabet.segment(text), item => item.segment) : Array.from(text);
  function drive(config, t, amplitude, p) {
    return config.trigger === "free" ? 1 : VFEffects.signal(config.trigger, Math.max(0, t), amplitude, config, p);
  }
  function motion(config, index, time, rhythm) {
    const power = config.intensity * rhythm;
    const clock = time * config.speed;
    const phase = clock * 3.8 - index * .68;
    switch (config.motion) {
      case "burst": {
        const phase = (clock * .64 + 1 - (index % 7) * .014) % 1;
        const attack = Math.min(1,phase/.14);
        const settle = Math.max(0,1-Math.max(0,phase-.14)/.54);
        const amount = attack*(2-attack)*settle*settle*power;
        const angle = index * 2.39996 + .28;
        return [Math.cos(angle)*amount, Math.sin(angle)*amount*.86, (.3+hash(index))*amount, amount*(hash(index+4)-.5)];
      }
      case "wave": {
        const crest = Math.sin(phase);
        return [Math.cos(phase)*power*.10, (crest*.41+Math.sin(phase*2)*.07)*power,
          Math.cos(phase)*power*.4, Math.cos(phase)*power*.17];
      }
      case "glitch": {
        // Brief, correlated scan faults separated by readable holds.
        const block = Math.floor(clock * 2.1);
        const beat = clock * 2.1 - block;
        const envelope = Math.max(0, 1-beat*(hash(block)>.68 ? 3.2 : 7));
        const shift = (hash(block*11+Math.floor(index/3))-.5)*power*envelope;
        return [shift*1.35,shift*.26,0,shift*.13];
      }
      case "orbit": {
        const near = .5+.5*Math.cos(phase);
        return [Math.sin(phase)*power*.53, Math.sin(phase*2)*power*.28,
          (near-.5)*power*1.33, Math.cos(phase)*power*.18];
      }
      default: return [0,0,0,0];
    }
  }

  const fragment = `
    precision highp float;
    uniform vec2 size, direction;
    uniform vec3 tint;
    uniform float phase, scale, density, energy, seed, pattern, surface, depthPower, travel, drift;
    const float tau=6.2831853;
    float rand(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+seed)*43758.5453);}
    float line(float x,float width){return 1.-smoothstep(width,width+.027,abs(fract(x)-.5));}
    float ridge(float x,float width){return exp(-abs(fract(x)-.5)/max(width,.001));}
    mat2 rotate(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
    float body(float d,float radius){
      float fill=1.-smoothstep(radius*.83,radius,d);
      if(surface>.5 && surface<1.5) return fill*smoothstep(radius*.56,radius*.82,d);
      if(surface>1.5 && surface<2.5) return max(fill*.7,.35*exp(-max(0.,d-radius)*16.));
      return fill;
    }
    vec2 objects(vec2 p,float kind){
      float mask=0.,light=0.;
      for(int i=0;i<5;i++){
        float layer=float(i);
        float z=fract((layer+.4)/5.+phase*travel);
        float d=mix(.26,2.4,z);
        float perspective=mix(1.,d,depthPower);
        vec2 plane=p*perspective-direction*drift/perspective;
        if(kind<.5) plane=rotate(.13*sin(phase*tau))*plane;
        vec2 field=plane*(2.5+density*8.)+vec2(layer*31.,layer*17.);
        vec2 id=floor(field), q=fract(field)-.5;
        float h=rand(id), b=rand(id+21.);
        q-=(vec2(b,rand(id+61.))-.5)*.37;
        float spin=b*tau+sin(phase*tau+h*tau)*1.3;
        q=rotate(spin)*q;
        float distance=length(q),radius=.045+b*b*.18;
        if(kind<.5){
          // Intersect offset planes to cut an asymmetric chunk from an
          // ellipsoid. Convex facets avoid scalloped, star-shaped silhouettes.
          q*=vec2(.81+.24*h,1.04+.48*b);
          radius=.056+.165*b*b;
          distance=max(length(q)*.86,max(dot(q,vec2(.84,.54))*(1.16+.42*h),
                                         dot(q,vec2(-.37,.93))*1.13));
          distance=max(distance,max(dot(q,vec2(-.88,-.47))*1.24,dot(q,vec2(.43,-.90))*1.28));
        }else if(kind<1.5){
          distance=h>.56 ? max(abs(q.x),abs(q.y)) : abs(q.x)+abs(q.y)*.72;
        }else{
          radius*=.36;
          distance=length(q);
          if(b>.84)distance=min(distance,min(abs(q.x)*.34+abs(q.y)*3.5,abs(q.y)*.34+abs(q.x)*3.5));
        }
        float fade=mix(1.,smoothstep(0.,.16,z)*(1.-smoothstep(.72,1.,z)),depthPower);
        float occupancy=.36+kind*.10;
        if(kind<.5){
          float belt=abs(plane.y+.35*plane.x-.24*sin(plane.x*2.+seed));
          occupancy=mix(.47,.86,smoothstep(.04,.58,belt));
        }
        float value=body(distance,radius)*step(occupancy,h)*fade;
        // A broad lit face, a cold terminator and a thin backlit rim give each
        // object volume without sampling texture maps or ray marching.
        vec2 face=q/max(.001,radius);
        float bevel=smoothstep(.64,.98,distance/max(radius,.001));
        float normalZ=sqrt(max(0.,1.-dot(face,face)));
        vec2 sun=rotate(spin)*vec2(-.85,.35);
        float lighting=dot(vec3(face,normalZ),vec3(sun,.32));
        float facet=kind<.5 ? floor(lighting*5.)*.20 : (face.y>face.x ? .34 : -.12);
        float shade=kind>1.5 ? .85+.15*cos(h*tau+phase*tau) :
          clamp(.32+.57*lighting+.29*facet+.21*bevel,.08,1.);
        if(kind<.5){
          float chipped=dot(face,vec2(.64,-.77))+.19*normalZ;
          float plate=step(.16,chipped)-step(.58,chipped)*.70;
          vec2 crater=face-vec2(.28-b*.53,-.23+.40*h);
          float pit=length(crater*vec2(1.2,.92));
          float lip=exp(-abs(pit-.23)*25.);
          float inset=(1.-smoothstep(.15,.23,pit))*.19;
          shade=clamp(.17+.85*max(0.,lighting)+.13*plate-inset+
                      lip*(.095+dot(crater,sun)*.78)+.07*bevel,.045,1.);
        }
        float brightness=shade*(.62+.38*b)*(1.-.24*z*depthPower);
        if(value>mask){mask=value;light=value*brightness;}
      }
      return vec2(mask,light/max(mask,.001));
    }
    void main(){
      vec2 uv=(gl_FragCoord.xy-.5*size)/min(size.x,size.y);
      vec2 p=uv/max(.15,scale)-direction*drift;
      float r=length(p), angle=atan(p.y,p.x)/tau;
      float a=0.; float shade=.84;
      float width=surface>.5&&surface<1.5?.036:.085;
      float variation=rand(vec2(7.,19.));
      float clock=phase*tau;
      if(pattern<.5){
        float winding=log(.06+r)*(1.55+variation*.72);
        float arms=angle*(3.+floor(density*6.))+winding-phase*travel;
        arms+=.12*sin(2.*tau*angle+clock+variation*tau);
        float filaments=ridge(arms*5.+.28*sin(r*16.-clock),.105);
        float shell=ridge(arms,width*1.35);
        a=(shell*.84+filaments*.23)*smoothstep(.025,.16,r);
        shade=.48+.50*shell+.12*filaments;
      }else if(pattern<1.5){
        // Polygonal portal sections with alternating illuminated frames and
        // recessed guides. Fade spatial frequencies toward the vanishing point.
        float n=4.+floor(density*4.);
        float az=angle*tau+variation*tau+.12*sin(clock);
        float wall=r*cos(mod(az+tau/(2.*n),tau/n)-tau/(2.*n));
        float depth=1./max(.025,wall);
        float ring=depth+phase*travel*4.;
        float portal=ridge(ring*.5,width*.65);
        float trim=ridge(ring+.12,width*.45);
        float guide=ridge(az/tau*n+.5,.030);
        float farFade=smoothstep(.055,.20,wall);
        a=(.83*portal+.30*trim+.32*guide)*farFade;
        shade=.54+.33*portal+.13*cos(az*n);
      }else if(pattern<3.5 || pattern>6.5){
        vec2 field=objects(uv/max(.15,scale),pattern>6.5?2.:pattern-2.);
        a=field.x; shade=field.y;
      }else if(pattern<4.5){
        // A ground plane from below the horizon, with perspective depth.
        if(p.y<-.028){
          float z=1./max(.035,-p.y);
          vec2 floorUV=vec2(p.x*z,z+phase*travel);
          vec2 lanes=floorUV*(1.+floor(density*4.));
          float guide=ridge(lanes.x,width*.76);
          float crossbar=ridge(lanes.y,width*.86);
          float beacon=smoothstep(.62,.95,cos(tau*(lanes.y*.25+lanes.x*.25)))*guide*crossbar;
          a=(.62*guide+.50*crossbar+.85*beacon)*smoothstep(.055,.22,-p.y);
          shade=.57+.28*beacon+.15*cos(z*.31);
        }
      }else if(pattern<5.5){
        // Light curtains remain horizontal bands, independent of any tunnel.
        for(int i=0;i<4;i++){
          float n=float(i);
          float bend=p.x*(2.6+n*.36)+n*1.6+clock;
          float ribbon=.17*sin(bend)+.045*cos(p.x*7.-clock)+n*.116-.17;
          ribbon+=travel*.035*sin(clock)*depthPower+n*p.x*.04;
          float folds=.015+(.026+.034*density)*(.5+.5*cos(bend));
          float across=(p.y-ribbon)/folds;
          float sheet=max(0.,1.-abs(across));
          float selvage=exp(-abs(abs(across)-.85)*12.);
          float silk=.58+.42*cos(across*19.+sin(bend)*2.);
          a=max(a,(sheet*silk*.58+selvage*.73)*(.51+.14*n));
        }
        shade=.6+.4*sin(p.x*2.+phase*tau);
      }else{
        // An open, drifting hexagonal lattice with transparent holes.
        float span=3.+floor(density*12.);
        vec2 hex=rotate(.24*sin(phase*tau))*p*span*(1.+depthPower*.22*sin(phase*tau));
        vec2 tile=vec2(1.,1.732);
        vec2 q=mod(hex,tile)-.5*tile;
        vec2 q2=mod(hex+.5*tile,tile)-.5*tile;
        q=dot(q,q)<dot(q2,q2)?q:q2;
        vec2 cell=hex-q;
        q=abs(q);
        float edge=max(q.x,dot(q,vec2(.5,.866)));
        float sweep=.5+.5*cos(dot(cell,vec2(.37,.21))-clock+variation*tau);
        float inlay=exp(-abs(edge-.32)*92.)*smoothstep(.74,1.,sweep);
        a=(exp(-abs(edge-.475)/(width*.39))+.62*inlay)*(.23+.77*sweep);
        shade=.59+.41*sweep;
      }
      if(surface>1.5 && surface<2.5) a=pow(clamp(a,0.,1.),.55)*.76;
      if(surface>2.5) a*=.42+.58*step(.23,rand(floor(gl_FragCoord.xy*.5)));
      float alpha=clamp(a*(.38+.62*energy),0.,1.);
      vec3 ink=mix(tint*.78,tint,shade);
      vec3 highlight=mix(ink,vec3(1.),.38*smoothstep(.64,1.,a)*shade);
      gl_FragColor=vec4(clamp(highlight*shade*(.88+energy*.32),0.,1.)*alpha,alpha);
    }`;
  let renderer;
  function surface() {
    if (renderer !== undefined) return renderer;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", {alpha:true, antialias:false, depth:false, preserveDrawingBuffer:true});
    if (!gl) return renderer = null;
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, "attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}"));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    const point = gl.getAttribLocation(program,"point");
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
    const names = ["size","direction","tint","phase","scale","density","energy","seed","pattern","surface","depthPower","travel","drift"];
    const uniforms = Object.fromEntries(names.map(name => [name,gl.getUniformLocation(program,name)]));
    canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); renderer = undefined; });
    return renderer = {canvas,gl,uniforms};
  }
  function background(ctx, t, amplitude, p) {
    if (!activeBackground(p)) return;
    const render = surface();
    if (!render) {
      if (window.__vfExportMode) throw new Error("WebGL is required for visual layers.");
      return;
    }
    const {canvas,gl,uniforms:u} = render;
    const {width,height} = ctx.canvas;
    const ratio = Math.min(1, (window.__vfExportMode ? 1536 : 900)/Math.max(width,height));
    const w = Math.max(1,Math.round(width*ratio)), h = Math.max(1,Math.round(height*ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h);
    gl.uniform2f(u.size,w,h);
    for (const layer of p.background.creativeLayers.slice(0,4)) {
      if (layer.enabled === false || !(layer.opacity > 0)) continue;
      const energy = drive(layer,t,amplitude,p);
      const rhythmShift = layer.trigger === "free" ? 0 : energy * (layer.reaction ?? .65) * .12;
      const phase = ((t * layer.speed / layer.loop + layer.phase + rhythmShift) % 1 + 1) % 1;
      const rgb = layer.color.match(/[\da-f]{2}/gi).map(v => parseInt(v,16)/255);
      gl.uniform2f(u.direction,Math.cos(layer.direction*Math.PI/180),Math.sin(layer.direction*Math.PI/180));
      gl.uniform3f(u.tint,...rgb);
      for (const [key,value] of Object.entries({
        phase,scale:layer.scale,density:layer.density,energy,seed:layer.seed,
        depthPower:layer.depth ?? .64,
        travel:{forward:-1,backward:1,drift:0,still:0}[layer.travel || "forward"],
        drift: layer.travel === "still" ? 0 : (layer.travel === "drift" ? .53 : .16)*Math.sin(phase*Math.PI*2),
        pattern:["vortex","tunnel","asteroids","polyhedra","horizon","ribbons","lattice","stars"].indexOf(layer.pattern),
        surface:["solid","wire","glow","grain"].indexOf(layer.surface)
      })) gl.uniform1f(u[key],value);
      gl.drawArrays(gl.TRIANGLES,0,3);
      ctx.save();
      ctx.globalAlpha=layer.opacity;
      ctx.globalCompositeOperation=layer.blend;
      ctx.drawImage(canvas,0,0,width,height);
      ctx.restore();
    }
  }

  return {activeText,activeBackground,background,letters,motion,drive,hash};
})();
