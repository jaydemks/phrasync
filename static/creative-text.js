"use strict";

window.VFCreativeText = (() => {
  let scratch;
  let shader;
  // The face of a 3D word and the flat text pass use the same material model.
  // UVs run from top to bottom here. Leave coverage, outlines and dark shadows intact.
  const surfaceShader = `
    vec3 letterFinish(vec3 ink, vec2 uv, vec3 tint, float clock, float strength, int kind) {
      float light = max(ink.r, max(ink.g, ink.b));
      float amount = strength * smoothstep(.015, .30, light);
      float sweep = uv.x * .27 + uv.y + .035 * sin(clock * .9);
      if (kind == 1) {
        float horizon = smoothstep(.47, .54, sweep);
        float strip = exp(-24.0 * abs(sweep - .49));
        float rim = exp(-16.0 * abs(sweep - .72));
        vec3 metal = mix(.36 * tint + .43 * ink, .17 * tint + .24 * ink, horizon);
        return mix(ink, metal + strip * vec3(.90,.94,1.) + rim * (.24 + .42*tint), amount * .83);
      }
      if (kind == 2) {
        float pass = fract(uv.y * .83 - clock * .28 + uv.x * .09);
        float band = smoothstep(.27,.44,pass) * (1.0-smoothstep(.45,.65,pass));
        return mix(ink, tint * .74 + ink * .42, amount * (.08 + .70 * band));
      }
      if (kind == 3) {
        vec2 cell = floor(vec2(uv.x * 36., uv.y * 19.));
        float grain = fract(sin(dot(cell, vec2(12.9898,78.233))) * 43758.5453);
        float current = sin(cell.y*.68 - clock*2.7 + 1.8*grain);
        return mix(ink, tint*.73 + ink*.40, amount*(.13 + .48*smoothstep(.15,.95,current)));
      }
      if (kind == 4) {
        float pulse = pow(.5+.5*cos(clock*4.4), 5.);
        return mix(ink, .54*tint + .57*vec3(1.), amount * (.08+.31*pulse));
      }
      return ink;
    }`;
  function shade(source, config, power, time) {
    if (shader === undefined) {
      try { shader = makeShader(); } catch (_) { shader = null; }
    }
    if (!shader) return null;
    const {canvas,gl,texture,uniforms} = shader;
    if(canvas.width!==source.width||canvas.height!==source.height){canvas.width=source.width;canvas.height=source.height;}
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    const rgb=config.color.match(/[\da-f]{2}/gi).map(value=>parseInt(value,16)/255);
    gl.uniform3f(uniforms.tint,...rgb);
    gl.uniform1f(uniforms.power,power);
    gl.uniform1f(uniforms.clock,time*config.speed);
    gl.uniform1i(uniforms.surface,["solid","chrome","scan","noise","strobe"].indexOf(config.surface));
    gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  }
  function makeShader() {
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl",{alpha:true,antialias:false,premultipliedAlpha:false,preserveDrawingBuffer:true});
    if(!gl)return null;
    canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();shader=undefined;});
    const program=gl.createProgram();
    const compile=(type,source)=>{
      const object=gl.createShader(type);
      gl.shaderSource(object,source);gl.compileShader(object);
      if(!gl.getShaderParameter(object,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(object));
      gl.attachShader(program,object);
    };
    compile(gl.VERTEX_SHADER,`attribute vec2 point; varying vec2 uv;
      void main(){ uv=vec2(point.x+1.,1.-point.y)*.5; gl_Position=vec4(point,0.,1.); }`);
    compile(gl.FRAGMENT_SHADER,`precision highp float; varying vec2 uv;
      uniform sampler2D glyph; uniform vec3 tint; uniform float clock,power; uniform int surface;
      ${surfaceShader}
      void main(){
        vec4 c=texture2D(glyph,uv);
        c.rgb=letterFinish(c.rgb,uv,tint,clock,power,surface);
        gl_FragColor=c;
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const point=gl.getAttribLocation(program,"point");
    gl.enableVertexAttribArray(point);gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
    const uniforms=Object.fromEntries(["tint","power","clock","surface"].map(key=>[key,gl.getUniformLocation(program,key)]));
    return {canvas,gl,texture,uniforms};
  }
  function draw(target, time, p) {
    const config = p.style.creative;
    if (!VFCreative.activeText(p) || p.background.textSpace === "scene") return;
    const stage = els.stage.getBoundingClientRect();
    if (!stage.width || !stage.height) return;
    const sx = target.canvas.width / stage.width, sy = target.canvas.height / stage.height;
    const signal = VFCreative.drive(config,time,p.audioAssetId ? audioAmplitude() : 0,p);
    const power = signal * config.intensity;
    scratch ||= document.createElement("canvas");
    const label = getComputedStyle(els.lyricDisplay);
    for (const {nodes} of lyricCues.values()) for (const {el,word,paint} of nodes) {
      if (el.style.visibility === "hidden" || Number(el.style.opacity) < .003) continue;
      const base = el.firstElementChild, bounds = base.getBoundingClientRect(), computed = getComputedStyle(base);
      if (!bounds.width || !bounds.height) continue;
      const size = parseFloat(computed.fontSize) * sx;
      const font = `${computed.fontWeight} ${size}px ${label.fontFamily}`;
      const text = label.textTransform==="uppercase" ? base.textContent.toUpperCase() : base.textContent;
      const pad = Math.ceil(size*.6);
      // The DOM bounds locate the transformed centre. Rasterise at local size,
      // then apply the word transform once around that centre (including tilt).
      const widthPx=Math.ceil(base.offsetWidth*sx+2*pad),heightPx=Math.ceil(base.offsetHeight*sy+2*pad);
      if(scratch.width!==widthPx||scratch.height!==heightPx){scratch.width=widthPx;scratch.height=heightPx;}
      const ctx = scratch.getContext("2d");
      ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
      ctx.clearRect(0,0,scratch.width,scratch.height);
      ctx.font = font;
      ctx.textBaseline = "alphabetic";
      const spacing = (parseFloat(computed.letterSpacing) || 0) * sx;
      ctx.letterSpacing = spacing + "px";
      const measured = ctx.measureText(text);
      const baseline = (scratch.height + measured.actualBoundingBoxAscent - measured.actualBoundingBoxDescent)/2;
      const outline = parseFloat(computed.webkitTextStrokeWidth)*sx;
      const glyphs = /^[\x20-\x7e]+$/.test(text) && config.motion !== "none" ? VFCreative.letters(text) : [text];
      let x = (scratch.width-measured.width)/2, offset = 0;
      const total = measured.width;
      const fill = Number(el.style.getPropertyValue("--fill")) || 0;
      const fillAlpha = parseFloat(el.style.getPropertyValue("--fill-alpha"));
      let index = word.index * 29;
      for (const glyph of glyphs) {
        const width = ctx.measureText(glyph).width, entry = index++;
        const [dx,dy,dz,roll] = VFCreative.motion(config,entry,time,signal);
        ctx.save();
        ctx.translate(x + dx*size*.23,baseline+dy*size*.34);
        ctx.rotate(roll);
        ctx.scale(1+dz*.18,1+dz*.18);
        if (p.style.shadow > 0) { ctx.shadowColor="#000b"; ctx.shadowBlur=p.style.shadow*sx; ctx.shadowOffsetY=p.style.shadow*sx*.29; }
        if (outline > 0) { ctx.lineWidth=outline*2; ctx.strokeStyle=p.style.strokeColor; ctx.strokeText(glyph,0,0); }
        ctx.fillStyle = p.style.textColor;
        ctx.fillText(glyph,0,0);
        ctx.save();
        ctx.beginPath();
        ctx.rect(-outline,-size*1.6,Math.max(0,Math.min(width,total*fill-offset))+outline,size*2.2);
        if (total*fill > offset) { ctx.clip(); ctx.globalAlpha=Number.isFinite(fillAlpha)?fillAlpha:1; ctx.shadowColor="transparent"; ctx.fillStyle=p.style.accentColor; ctx.fillText(glyph,0,0); }
        ctx.restore();
        ctx.restore();
        x += width; offset += width;
      }
      const processed = config.surface !== "solid" && power > 0 ? shade(scratch,config,power,time) : null;
      if (!processed && config.surface !== "solid" && power > 0) {
        ctx.globalCompositeOperation = "source-atop";
        if (config.surface === "chrome") {
          const grad=ctx.createLinearGradient(0,pad,0,scratch.height-pad);
          for (const [stop,color] of [[0,"#202458"],[.38,config.color],[.48,"#ffffff"],[.58,"#202458"],[1,config.color]]) grad.addColorStop(stop,color);
          ctx.globalAlpha=power*.85;ctx.fillStyle=grad;ctx.fillRect(0,0,scratch.width,scratch.height);
        } else {
          ctx.fillStyle=config.color;
          const step=Math.max(2,Math.round(size*.055));
          for (let y=pad*.3;y<scratch.height;y+=step) {
            const noise=VFCreative.hash(Math.floor(y/step)+Math.floor(time*config.speed*12));
            ctx.globalAlpha=power*(config.surface==="strobe" ? .19*(.5+.5*Math.sin(time*config.speed*5)) : noise*.55);
            ctx.fillRect(0,y,scratch.width,config.surface==="scan" ? 1 : Math.max(1,step*.57));
          }
        }
      }
      target.save();
      target.globalAlpha=Number(el.style.opacity);
      target.translate((bounds.left+bounds.width/2-stage.left)*sx,(bounds.top+bounds.height/2-stage.top)*sy);
      target.rotate((paint?.rotate || 0)*Math.PI/180);
      target.scale(paint?.scale ?? 1,paint?.scale ?? 1);
      if (paint?.blur > .05) target.filter = `blur(${paint.blur*sx}px)`;
      if (paint?.glow > .02) {
        target.shadowColor = p.style.accentColor;
        target.shadowBlur = paint.glow * size * .34;
      }
      target.drawImage(processed || scratch,-scratch.width/2,-scratch.height/2);
      target.restore();
    }
  }

  function preview(time, p) {
    const canvas = $("#creativeTextCanvas");
    const needed=VFCreative.activeText(p) && p.background.textSpace!=="scene";
    canvas.hidden=!needed;
    els.lyricDisplay.classList.toggle("creative-processed",needed);
    if (!needed) return;
    const stage=els.stage.getBoundingClientRect(), width=Math.max(1,Math.round(stage.width)), height=Math.max(1,Math.round(stage.height));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const ctx=canvas.getContext("2d");
    ctx.clearRect(0,0,width,height);
    draw(ctx,time,p);
  }
  return {draw,preview,surfaceShader};
})();
