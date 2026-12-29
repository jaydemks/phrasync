"use strict";

Object.assign(ITALIAN, {
  "Generate random look":"Genera look casuale",
  "Generate coordinated visual layers and editable timeline effects":"Genera livelli visuali coordinati ed effetti modificabili in timeline",
  "Replace the current look?":"Sostituire il look attuale?",
  "Save your project first if you want to keep this look. Generating again replaces the visual layers, timeline FX and lyric preset and accent colours. Your media clips, lyrics and font stay in place.":"Salva prima il progetto se vuoi conservare questo look. La generazione sostituisce i livelli visuali, gli FX in timeline, il preset e i colori d’accento del testo. Le clip, le parole e il font restano al loro posto.",
  "Save your project first if you want to keep this look. Generating again replaces the visual layers and timeline FX.":"Salva prima il progetto se vuoi conservare questo look. La generazione sostituisce i livelli visuali e gli FX in timeline.",
  "Replace look":"Sostituisci look", "New look added to the effects timeline.":"Nuovo look aggiunto alla timeline effetti."
});

// Each family pairs a distant texture with one foreground motif. Store the
// concrete choices on the project so seeking, reopening and exporting agree.
const lookFamilies = [
  {patterns:["stars","asteroids"], colors:["#a5cef5","#edbb85"], preset:"constellation", bed:"particles", hit:"lightLeak"},
  {patterns:["horizon","tunnel"], colors:["#9caaff","#ffba86"], preset:"kinetic-slam", bed:"gradient", hit:"drop"},
  {patterns:["ribbons","stars"], colors:["#98ddce","#efadca"], preset:"wipe-fill", bed:"lightLeak", hit:"pulse"},
  {patterns:["lattice","polyhedra"], colors:["#ceadfc","#97f0d7"], preset:"focus-word", bed:"particles", hit:"shake"},
  {patterns:["stars","vortex"], colors:["#ffe1a1","#bba7ff"], preset:"spiral", bed:"gradient", hit:"drop"},
  {patterns:["horizon","ribbons"], colors:["#95c6ee","#efaf9e"], preset:"neon-flux", bed:"gradient", hit:"pulse"}
];

function createRandomLook(p, duration, audioAnalysis) {
  const pick = (low,high) => low+Math.random()*(high-low);
  const choices = lookFamilies.filter(family => family.patterns.join() !== p.background.randomLookFamily);
  const family = choices[Math.floor(pick(0,choices.length))];
  const bpm=Number(p.background.effects?.bpm)||Number(p.timing?.bpm)||0;
  const period=bpm>0 ? 60/bpm : 0;
  const hasAudio=Boolean(p.audioAssetId), length=Math.min(86400,duration);
  const layers=family.patterns.map((pattern,i)=>({...vjDefaults,pattern,color:family.colors[i],
    seed:Math.floor(pick(0,1000)),phase:pick(0,1),density:pick(.25,.65),scale:pick(.72,1.34),
    loop:Math.round(pick(7,19)),depth:pick(.48,.91),speed:pick(.55,1.25),opacity:i?pick(.38,.57):pick(.40,.66),
    travel:i===0?"drift":Math.random()<.25?"backward":"forward",
    trigger:i&&hasAudio?(bpm?"beat":"audio"):"free", reaction:pick(.28,.65)}));
  const clips=[];
  function add(track,kind,start,end,amount,mode="one-shot") {
    const span=end-start;
    if(span<=0)return;
    clips.push({id:crypto.randomUUID(),track,kind,start,end,amount:Math.round(amount),mode,enabled:true,
      attack:Math.min(track===2?.028:.55,span*.16), release:Math.min(track===2?.65:1.6,span*.58),division:1});
  }
  // Keep the edit readable on a short loop and bounded on a four-hour project.
  const sections=Math.min(32,Math.max(1,Math.round(length/(period?period*16:8))));
  for(let i=0;i<sections;i++) {
    const start=i*length/sections, end=(i+1)*length/sections, span=end-start;
    const energy=audioAnalysis?.energy, rate=audioAnalysis?.energyRate;
    let accent=start+span*pick(.28,.72);
    if(energy?.length && rate>0) {
      // Pick the strongest of 12 candidate accents within this section.
      for(let j=1;j<=12;j++) {
        const time=start+span*(.16+.68*j/13);
        if((energy[Math.floor(time*rate)]||0)>(energy[Math.floor(accent*rate)]||0))accent=time;
      }
    }
    if(period) {
      const offset=Number(p.timing?.beatOffset)||0;
      const snapped=offset+Math.round((accent-offset)/period)*period;
      if(snapped>=start && snapped<end)accent=snapped;
    }
    add(0,family.bed,start,end,pick(10,25),"constant");
    const detail=hasAudio && i%2===0?"spectrum":"particles";
    add(1,detail===family.bed?"lightLeak":detail,start+span*.12,start+span*.89,pick(12,30),"constant");
    const strength=window.VFEffects.limits[family.hit]*pick(.24,.48);
    add(2,family.hit,accent,Math.min(end,accent+Math.min(span*.36,period?period*2:1.2)),strength);
  }
  return {family:family.patterns.join(), layers, clips, preset:family.preset, colors:family.colors};
}

async function generateRandomLook() {
  const owner=project, bg=owner.background, changeText=owner.mode!=="subtitles";
  const styled=changeText && ["preset","accentColor","accentColor2"].some(key=>owner.style[key]!==DEFAULT_PROJECT.style[key]);
  if(bg.randomLookFamily || bg.creativeLayers?.length || bg.effectClips?.length || styled) {
    const message=changeText
      ? "Save your project first if you want to keep this look. Generating again replaces the visual layers, timeline FX and lyric preset and accent colours. Your media clips, lyrics and font stay in place."
      : "Save your project first if you want to keep this look. Generating again replaces the visual layers and timeline FX.";
    if(!await confirmAction(message,{title:"Replace the current look?",action:"Replace look"}) || project!==owner)return;
  }
  const result=createRandomLook(owner,projectDuration(),analysis);
  bg.creativeLayers=result.layers;
  bg.effectClips=result.clips;
  bg.randomLookFamily=result.family;
  selectedEffectId=result.clips[0].id;
  if(changeText) {
    Object.assign(owner.style,{preset:result.preset,accentColor:result.colors[0],accentColor2:result.colors[1]});
    els.stylePreset.value=result.preset;
    els.accentColor.value=result.colors[0];
    els.accentColor2.value=result.colors[1];
    updatePresetPresentation();
    applyStageStyle();
    restartLyricAnimation();
  }
  window.refreshCreativeControls?.();
  refreshEffectControls();
  effectChanged();
  toast(t("New look added to the effects timeline."));
}
