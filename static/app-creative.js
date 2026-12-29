"use strict";

const creativeBase = {trigger:"free",speed:1,color:"#6af0dc"};
const vjDefaults = {...creativeBase,enabled:true,pattern:"stars",surface:"solid",scale:1,density:.48,opacity:.58,
  blend:"screen",direction:0,loop:8,phase:0,seed:7,division:1,reaction:.65,depth:.64,travel:"forward"};
const textFxDefaults = {...creativeBase,enabled:false,surface:"chrome",motion:"wave",intensity:.65,division:1};

Object.assign(ITALIAN, {
  "Vary this layer":"Varia questo livello","Undo variation":"Annulla variazione",
  "Layer combination":"Combinazione di livelli","Orbital dust":"Polvere orbitale","Midnight runway":"Pista di mezzanotte",
  "Silk and light":"Seta e luce","Add two layers":"Aggiungi due livelli","Requires two free layers":"Servono due livelli liberi",
  "Visual layers":"Livelli visuali","Text FX":"Effetti testo","Add visual layer":"Aggiungi livello visuale","Remove visual layer":"Rimuovi livello visuale",
  "Layer":"Livello","Vortex":"Vortice","Infinite tunnel":"Tunnel infinito",
  "Asteroid galaxy":"Galassia di asteroidi","Flying geometry":"Geometrie volanti","Pattern":"Forma","Shader":"Shader","Solid":"Pieno",
  "Wireframe":"Reticolo","Soft glow":"Alone morbido","Grain":"Grana","Chrome":"Cromo","Scanlines":"Linee di scansione",
  "Noise":"Rumore","Soft strobe":"Strobo delicato","Letter motion":"Movimento lettere","None":"Nessuno","Burst":"Esplosione",
  "Wave":"Onda","Glitch":"Glitch","Orbit":"Orbita","Tint":"Colore","Free-running":"Tempo libero","Rhythm":"Ritmo",
  "Audio energy":"Energia audio","Screen":"Scolora","Additive":"Additivo","Normal":"Normale","Multiply":"Moltiplica","Blend mode":"Fusione",
  "Loop duration (s)":"Durata loop (s)","Direction (°)":"Direzione (°)","Density":"Densità","Phase":"Fase","Scale":"Scala","Seed":"Seme",
  "Rhythm intensity":"Intensità ritmica",
  "Horizon grid":"Griglia all’orizzonte","Light ribbons":"Nastri di luce","Hex lattice":"Trama esagonale","Starfield":"Campo stellare",
  "Travel":"Movimento","Into depth":"Verso la profondità","Toward camera":"Verso la camera","Lateral drift":"Scorrimento laterale",
  "In place":"Sul posto","Depth":"Profondità","Move layer up":"Sposta livello sopra","Move layer down":"Sposta livello sotto",
  "Add up to four transparent layers above your background.":"Sovrapponi fino a quattro livelli trasparenti sullo sfondo.",
  "The shader and geometry controls work independently. Strobe can affect photosensitive viewers.":"Shader e geometria sono indipendenti. Lo strobo può disturbare le persone fotosensibili."
});

function initCreative() {
  $("#generateRandomLook").onclick=generateRandomLook;
  const vj = $("#vjEditor"), text = $("#textFxEditor"), chooser = $("#vjLayerSelect"), patternPicker = $("#visualLayerPattern");
  const previousVariation = new WeakMap();
  let selected = 0;
  const refresh = () => {
    const layers = project.background.creativeLayers || [];
    selected = Math.min(selected, Math.max(0,layers.length-1));
    chooser.replaceChildren(...layers.slice().reverse().map((layer,index) =>
      new Option(`${t("Layer")} ${layers.length-index} · ${t(patterns[layer.pattern])}`,layers.length-1-index)));
    chooser.value = String(selected);
    chooser.hidden = !layers.length;
    vj.hidden = !layers.length;
    $("#visualVariationActions").hidden = !layers.length;
    $("#restoreVariation").disabled = !previousVariation.has(layers[selected]);
    $("#vjRemove").disabled = !layers.length;
    $("#vjAdd").disabled = layers.length >= 4;
    patternPicker.disabled = layers.length >= 4;
    $("#visualLookAdd").disabled = layers.length > 2;
    $("#visualLookAdd").title = layers.length > 2 ? t("Requires two free layers") : "";
    $("#visualLayerUp").disabled = !layers.length || selected >= layers.length-1;
    $("#visualLayerDown").disabled = !layers.length || selected === 0;
    for (const [editor,config] of [[vj,layers[selected] && {...vjDefaults,...layers[selected]}],[text,{...textFxDefaults,...project.style.creative}]]) {
      if (!config) continue;
      for (const input of editor.querySelectorAll("[data-creative-key]")) {
        const key=input.dataset.creativeKey;
        if(input.type==="checkbox") input.checked=Boolean(config[key]);
        else input.value=config[key];
        const out=input.parentElement.querySelector("output");
        if(out) out.textContent=input.value;
      }
    }
  };
  const patterns={stars:"Starfield",horizon:"Horizon grid",ribbons:"Light ribbons",lattice:"Hex lattice",
    asteroids:"Asteroid galaxy",polyhedra:"Flying geometry",tunnel:"Infinite tunnel",vortex:"Vortex"};
  function populatePatterns() {
    const current=patternPicker.value || "stars";
    patternPicker.replaceChildren(...Object.entries(patterns).map(([key,label])=>new Option(t(label),key)));
    patternPicker.value=current;
  }
  const trigger={free:"Free-running",beat:"Beat grid",transient:"Audio transients",audio:"Audio energy"};
  // Keep the layer's role in the composition (including its timing and blend)
  // while varying its palette, spacing and motion within the chosen motif.
  const palettes = {
    stars:["#cedffc","#97b8ff","#ffe0af"], asteroids:["#ecb88d","#99bbc8","#c39fa6"],
    vortex:["#9dc5ff","#e694c7","#73dbc8"], tunnel:["#fca784","#86d8e6","#c0aff8"],
    ribbons:["#f49ac4","#69dbc8","#efc482"], horizon:["#d692ad","#72bde1","#ffa67f"],
    polyhedra:["#d5a5ef","#efbb84","#7bc9ca"], lattice:["#93cfbf","#b4a1ef","#edb8a0"]
  };
  $("#visualVariation").onclick=()=>{
    const layer=project.background.creativeLayers?.[selected];
    if (!layer) return;
    const pick=(low,high)=>Math.round((low+Math.random()*(high-low))*100)/100;
    const colors=palettes[layer.pattern] || palettes.stars;
    const changes={color:colors[Math.floor(Math.random()*colors.length)],phase:pick(0,1),
      density:pick(.25,.78),depth:pick(.42,.95),scale:pick(.72,1.45),seed:Math.floor(pick(0,999))};
    previousVariation.set(layer,Object.fromEntries(Object.keys(changes).map(key=>[key,layer[key]??vjDefaults[key]])));
    Object.assign(layer,changes);
    refresh();
    scheduleSave();
  };
  $("#restoreVariation").onclick=()=>{
    const layer=project.background.creativeLayers?.[selected];
    if (!previousVariation.has(layer)) return;
    Object.assign(layer,previousVariation.get(layer));
    previousVariation.delete(layer);
    refresh();
    scheduleSave();
  };
  function controls(editor, fields) {
    for (const [key,label,settings] of fields) {
      const wrapper=document.createElement("label"), title=document.createElement("span");
      wrapper.className=settings==="checkbox" ? "toggle-row" : "field";
      title.textContent=label;
      const input=document.createElement(typeof settings==="object"&&!Array.isArray(settings)?"select":"input");
      input.dataset.creativeKey=key;
      if (Array.isArray(settings)) {
        const [min,max,step]=settings;
        Object.assign(input,{type:key==="seed"?"number":"range",min,max,step});
        if(input.type==="range") title.append(" ",document.createElement("output"));
      } else if (typeof settings==="string") input.type=settings;
      else for(const [value,name] of Object.entries(settings)) input.add(new Option(name,value));
      wrapper.append(...(settings==="checkbox"?[input,title]:[title,input]));
      editor.append(wrapper);
      input.addEventListener("input",()=>{
        const config=editor===vj ? project.background.creativeLayers?.[selected] : project.style.creative ||= {...textFxDefaults};
        if (!config || (Array.isArray(settings) && !Number.isFinite(input.valueAsNumber))) return;
        config[key]=input.type==="checkbox"?input.checked:Array.isArray(settings)
          ? Math.max(Number(input.min),Math.min(Number(input.max),input.valueAsNumber)):input.value;
        const out=wrapper.querySelector("output");if(out) out.textContent=input.value;
        if(key==="trigger" && input.value!=="free" && project.audioAssetId) void ensureAnalysis();
        if(key==="pattern") refresh();
        if(editor===text && (key==="enabled"||key==="motion")) restartLyricAnimation();
        scheduleSave();
      });
    }
  }
  controls(vj,[
    ["enabled","Enabled","checkbox"],["pattern","Pattern",patterns],
    ["surface","Shader",{solid:"Solid",wire:"Wireframe",glow:"Soft glow",grain:"Grain"}],
    ["blend","Blend mode",{"source-over":"Normal",screen:"Screen",lighter:"Additive",multiply:"Multiply"}],
    ["trigger","Rhythm",trigger],["color","Tint","color"],
    ["opacity","Clip opacity",[0,1,.01]],["scale","Scale",[.25,2.5,.01]],["density","Density",[0,1,.01]],
    ["travel","Travel",{forward:"Into depth",backward:"Toward camera",drift:"Lateral drift",still:"In place"}],
    ["depth","Depth",[0,1,.01]],["speed","Speed",[0,3,.01]],["direction","Direction (°)",[0,360,1]],["loop","Loop duration (s)",[1,32,1]],
    ["phase","Phase",[0,1,.01]],["division","Beat spacing",[.25,8,.25]],["reaction","Rhythm intensity",[0,1,.01]],["seed","Seed",[0,999,1]]
  ]);
  controls(text,[
    ["enabled","Enabled","checkbox"],
    ["surface","Shader",{solid:"Solid",chrome:"Chrome",scan:"Scanlines",noise:"Noise",strobe:"Soft strobe"}],
    ["motion","Letter motion",{none:"None",burst:"Burst",wave:"Wave",glitch:"Glitch",orbit:"Orbit"}],
    ["trigger","Rhythm",trigger],["color","Tint","color"],["intensity","Intensity",[0,1,.01]],
    ["speed","Speed",[0,3,.01]],["division","Beat spacing",[.25,8,.25]]
  ]);
  chooser.onchange=()=>{selected=Number(chooser.value);refresh();};
  $("#vjAdd").onclick=()=>{
    const layers=project.background.creativeLayers ||= [];
    if(layers.length>=4)return;
    layers.push({...vjDefaults,pattern:patternPicker.value,seed:7+layers.length*13});
    selected=layers.length-1;
    refresh();
    scheduleSave();
  };
  // Back plate first, foreground motif second. Pairs remain ordinary,
  // independently editable layers and retain the user's underlying footage.
  const combinations={
    orbital:[
      {pattern:"stars",color:"#c8dbff",opacity:.78,density:.68,depth:.91,speed:.44,loop:17},
      {pattern:"asteroids",color:"#ecb07e",opacity:.66,density:.36,depth:.8,scale:1.12,phase:.29,seed:67,loop:22}
    ],
    runway:[
      {pattern:"horizon",color:"#466dc8",opacity:.72,density:.58,depth:.88,loop:12},
      {pattern:"tunnel",color:"#ffae83",opacity:.5,density:.34,scale:1.25,depth:.83,loop:12,seed:49}
    ],
    silk:[
      {pattern:"ribbons",color:"#90cdd5",opacity:.66,density:.32,speed:.63,travel:"drift",phase:.62},
      {pattern:"stars",color:"#ffd8ba",opacity:.53,density:.27,depth:.42,loop:17,travel:"drift",direction:152}
    ]
  };
  $("#visualLookAdd").onclick=()=>{
    const layers=project.background.creativeLayers ||= [];
    if(layers.length>2)return;
    layers.push(...combinations[$("#visualLook").value].map(settings=>({...vjDefaults,...settings})));
    selected=layers.length-1;
    refresh();
    scheduleSave();
  };
  $("#vjRemove").onclick=()=>{
    project.background.creativeLayers.splice(selected,1);
    refresh();
    scheduleSave();
  };
  for (const [id,direction] of [["visualLayerUp",1],["visualLayerDown",-1]]) {
    $(`#${id}`).onclick=()=>{
      const layers=project.background.creativeLayers;
      const next=selected+direction;
      if (!layers || next<0 || next>=layers.length) return;
      [layers[selected],layers[next]]=[layers[next],layers[selected]];
      selected=next;
      refresh();
      scheduleSave();
    };
  }
  document.addEventListener("phrasync-language-change",()=>{populatePatterns();refresh();});
  window.refreshCreativeControls=refresh;
  populatePatterns();
  refresh();
}
