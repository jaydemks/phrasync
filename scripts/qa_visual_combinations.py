"""Verify the visual combination controls, and render their saved settings to MP4."""
import argparse
import base64
import json
import subprocess
import time
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageChops, ImageDraw, ImageStat
import av
from qa_053 import render, webgl


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", type=int, choices=[960, 1920, 3840], default=960)
    parser.add_argument("--fps", type=int, choices=[30, 60], default=30)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    cases = {}
    with TemporaryDirectory() as profile:
        port = webgl._free_port()
        browser = subprocess.Popen([
            str(webgl._browser_path()), "--headless=new", "--enable-unsafe-swiftshader",
            f"--remote-debugging-port={port}", f"--remote-allow-origins=http://localhost:{port}",
            f"--user-data-dir={profile}", "about:blank",
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dev = None
        try:
            dev = webgl._DevTools(webgl._target_socket(port), port)
            dev.call("Page.enable")
            dev.call("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 1100, "deviceScaleFactor": 1, "mobile": False})
            dev.call("Page.navigate", {"url": args.origin})
            for _ in range(100):
                if dev.evaluate("Boolean(window.VFSceneGL?.ready && document.querySelector('#visualLookAdd')?.onclick)"):
                    break
                time.sleep(.1)
            dev.evaluate("$('#onboardingContinue').click();")
            for look in ["orbital", "runway", "silk"]:
                project = dev.evaluate(f"""(async()=>{{
                    project=migrateProject({{}});
                    project.canvas={{width:{args.width},height:{args.width*9//16},fps:{args.fps},aspect:'16:9'}};
                    project.timelineDuration=4;
                    project.exportRange={{in:1,out:2.5}};
                    project.title='{look}';
                    project.cues=[{{id:'title',start:0,end:4,text:'AFTER HOURS',words:[]}}];
                    Object.assign(project.style,{{preset:'wipe-fill',fontSize:190,animation:0,accentColor:'#a5ecea',accentColor2:'#ffcaa0'}});
                    Object.assign(project.background,{{backgroundColor:'#070910',secondaryColor:'#24384c',visualIntensity:.35,grain:0}});
                    applyProjectToControls();
                    $('#visualLook').value='{look}'; $('#visualLookAdd').click();
                    const before=JSON.stringify(project.background.creativeLayers);
                    $('#visualVariation').click();
                    if(JSON.stringify(project.background.creativeLayers)===before)throw Error('Missing variation');
                    $('#restoreVariation').click();
                    if(JSON.stringify(project.background.creativeLayers)!==before)throw Error('Undo changed the composition');
                    seekTo(1+Math.floor(1.5*{args.fps}/2)/{args.fps});
                    await new Promise(resolve=>setTimeout(resolve,450));
                    if(window.__mediaErrorShown||window.__visualErrorShown)throw Error('Preview failed');
                    return structuredClone(project);
                }})()""")
                assert len(project["background"]["creativeLayers"]) == 2
                (output / f"{look}.phrasync.json").write_text(json.dumps(project, indent=2), encoding="utf-8")
                box = dev.evaluate("(() => {const {x,y,width,height}=els.stage.getBoundingClientRect();return {x,y,width,height,scale:1}})()")
                capture = dev.call("Page.captureScreenshot", {"format": "png", "clip": box})
                (output / f"{look}-preview.png").write_bytes(base64.b64decode(capture["data"]))
                dev.evaluate("$('#visualLookAdd').click();")
                assert dev.evaluate("$('#visualLookAdd').disabled && project.background.creativeLayers.length===4")
                info, movie = render(args.origin, output, project, return_path=True)
                assert info["frames"] == round(1.5*args.fps) and info["fps"] == args.fps
                assert info["size"] == [project["canvas"]["width"], project["canvas"]["height"]]
                with av.open(str(movie)) as container:
                    frames = [frame.to_image().convert("RGB").resize((96,54)) for frame in container.decode(video=0)]
                    movement = sum(ImageStat.Stat(ImageChops.difference(frames[0], frames[-1])).mean)/3
                    assert movement > .35, (look, movement)
                cases[look] = {**info, "mean_motion": round(movement, 2)}
        finally:
            if dev:
                dev.close()
            browser.terminate()
            browser.wait(timeout=10)
    sheet = Image.new("RGB", (960, 255), "#14161c")
    pen = ImageDraw.Draw(sheet)
    for i, look in enumerate(cases):
        sheet.paste(Image.open(output / f"{look}-export.png").resize((320,180)), (i*320, 38))
        pen.text((i*320+12, 228), {"orbital":"Orbital dust","runway":"Midnight runway","silk":"Silk and light"}[look], fill="white")
    pen.text((12,12), "PHRASYNC   /   MP4 FRAME STUDIES", fill="white")
    sheet.save(output / "combinations.png")
    report=json.dumps(cases, indent=2)
    (output / "results.json").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
