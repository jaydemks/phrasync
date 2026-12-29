import json
import shutil
import subprocess
from pathlib import Path

import pytest

from phrasync.footage import prepare_footage


ROOT = Path(__file__).resolve().parents[1]


def test_random_look_edits_reload_and_export_validation():
    if not shutil.which("node"):
        pytest.skip("Node is required for editor tests")
    probe = r"""
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
const style={preset:'kinetic-slam',accentColor:'#135799',accentColor2:'#ffffff',fontName:'Custom',positionY:23};
const defaults={style};
let accepted=true, prompts=0, saves=0, active=32;
const context={window:{},ITALIAN:{},DEFAULT_PROJECT:defaults,project:{mode:'lyric',timing:{bpm:120,beatOffset:.25},style:{...style},
  audioAssetId:'audio', cues:[{text:'Existing lyric'}],background:{clips:[{id:'my-video'}],effects:{shake:2}}},
  selectedEffectId:null,analysis:{energy:[32,64,255],energyRate:2},projectDuration:()=>active,crypto:require('node:crypto'),
  els:{stylePreset:{},accentColor:{},accentColor2:{}},confirmAction:async msg=>{assert.match(msg,/Save your project/);prompts++;return accepted},
  updatePresetPresentation(){},applyStageStyle(){},restartLyricAnimation(){},refreshEffectControls(){},effectChanged(){saves++},toast(){},t:x=>x};
for(const file of ['effect-automation','app-creative','app-random-look'])vm.runInNewContext(fs.readFileSync('static/'+file+'.js','utf8'),context);
const generate=()=>context.generateRandomLook();
(async()=>{
  await generate();
  assert.equal(prompts,0); assert.equal(saves,1);
  const saved=JSON.stringify(context.project),originalFamily=context.project.background.randomLookFamily;
  assert.equal(context.project.background.creativeLayers.length,2);
  const clips=context.project.background.effectClips;
  assert.equal(new Set(clips.map(c=>c.track)).size,3);
  assert(clips.every(c=>c.start>=0 && c.end<=32 && c.end>c.start));
  assert.deepEqual(context.project.background.clips,[{id:'my-video'}]);assert.equal(context.project.background.effects.shake,2);
  assert.equal(context.project.audioAssetId,'audio');assert.equal(context.project.cues[0].text,'Existing lyric');
  assert.equal(context.project.style.fontName,'Custom');assert.equal(context.project.style.positionY,23);
  context.project=JSON.parse(saved); accepted=false; await generate();
  assert.equal(prompts,1);assert.equal(saves,1);assert.equal(JSON.stringify(context.project),saved);
  accepted=true;active=.5;await generate();
  assert.notEqual(context.project.background.randomLookFamily,originalFamily);
  assert.equal(context.project.background.effectClips.length,3);
  active=14400;context.project.mode='subtitles';const subtitleStyle=JSON.stringify(context.project.style);
  await generate();assert.equal(JSON.stringify(context.project.style),subtitleStyle);
  assert(context.project.background.effectClips.length<=256);
  context.project.background.randomLookFamily=null;context.project.background.creativeLayers=[];accepted=false;
  const before=JSON.stringify(context.project);await generate();assert.equal(JSON.stringify(context.project),before);
  const validated=context.project;validated.background.clips=[];console.log(JSON.stringify(validated));
})().catch(err=>{console.error(err);process.exitCode=1;});
"""
    result = subprocess.run(["node", "-"], cwd=ROOT, input=probe, text=True, capture_output=True, timeout=15)
    assert result.returncode == 0, result.stderr
    assert len(prepare_footage(json.loads(result.stdout))["background"]["effectClips"]) == 96
