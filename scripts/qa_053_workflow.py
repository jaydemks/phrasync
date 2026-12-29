"""Exercise the 0.5.3 workflow in Chromium and verify real MP4 output."""
from __future__ import annotations

import base64
import json
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

from qa_053 import av, np, Image, render, run_ffmpeg, wait_editor, webgl


def upload_js(path, call):
    encoded = base64.b64encode(path.read_bytes()).decode()
    return f"""
        const bytes = Uint8Array.from(atob({json.dumps(encoded)}), c => c.charCodeAt(0));
        const file = new File([bytes], {json.dumps(path.name)});
        return await {call};
    """


def image_asset(dev, path):
    source = upload_js(path, 'uploadAsset("image",file)')
    return dev.evaluate(f"(async()=>{{{source}}})()")


def capture(dev, timecode, output):
    data = dev.evaluate(f"""(async()=>{{
        seekTo({timecode});
        for(let i=0;i<12;i++){{
          VFMedia.preview({timecode},false);
          await new Promise(resolve=>setTimeout(resolve,30));
        }}
        const canvas = document.querySelector('#footageCanvas');
        return canvas.toDataURL();
    }})()""")
    output.write_bytes(base64.b64decode(data.split(",", 1)[1]))


def rgb(image, x, y):
    return np.asarray(image.convert("RGB"))[int(image.height*y), int(image.width*x)].astype(int)


def frame_at(path, timecode):
    with av.open(str(path)) as clip:
        return next(frame.to_image() for frame in clip.decode(video=0) if frame.time >= timecode - .001)


def run(dev, origin, output):
    dev.call("Page.enable")
    dev.call("Emulation.setDeviceMetricsOverride",
             {"width": 1440, "height": 1000, "deviceScaleFactor": 1, "mobile": False})
    dev.call("Page.navigate", {"url": origin})
    wait_editor(dev)
    dev.evaluate("document.querySelector('#onboardingContinue').click()")
    results = {}
    for codec, flags in (("h264", ["-c:v", "libx264"]), ("hevc", ["-c:v", "libx265", "-threads", "2"]),
                         ("prores", ["-c:v", "prores_ks", "-threads", "2", "-pix_fmt", "yuv422p10le"])):
        movie = output / f"{codec}.mov"
        run_ffmpeg(["-y", "-f", "lavfi", "-i", "color=red:s=256x144:r=30:d=1",
                    "-f", "lavfi", "-i", "color=blue:s=256x144:r=30:d=1",
                    "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0", *flags, str(movie)])
        if codec == "h264":
            imports = upload_js(movie, 'handleBackgroundFile(file)')
            data = dev.evaluate(f"""(async()=>{{
                project.background.type="video";
                await (async()=>{{{imports}}})();
                return selectedFootage()?.asset;
            }})()""")
        elif codec == "hevc":
            imports = upload_js(movie, """(async()=>{
                const transfer = new DataTransfer(); transfer.items.add(file);
                $('#footageBin').dispatchEvent(new DragEvent("drop", {dataTransfer:transfer, bubbles:true}));
                for(let i=0;i<120 && !project.background.mediaLibrary.some(asset=>asset.name===file.name);i++)
                    await new Promise(resolve=>setTimeout(resolve,25));
                return project.background.mediaLibrary.find(asset=>asset.name===file.name);
            })()""")
            data = dev.evaluate(f"(async()=>{{{imports}}})()")
        else:
            imports = upload_js(movie, 'importFootage([file])')
            data = dev.evaluate(f"""(async()=>{{
                await (async()=>{{{imports}}})();
                return project.background.mediaLibrary.at(-1);
            }})()""")
        assert data["name"] == movie.name and data["duration"] == 2 and data["previewUrl"].endswith(".mp4"), data
        results[codec] = data
    wav = output / "tones.wav"
    run_ffmpeg(["-y", "-f", "lavfi", "-i", "sine=frequency=330:sample_rate=48000:duration=1",
                "-f", "lavfi", "-i", "sine=frequency=880:sample_rate=48000:duration=1",
                "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1", str(wav)])
    data = upload_js(wav, 'handleAudioFile(file)')
    dev.evaluate(f"(async()=>{{{data}}})()")
    audio_ready = dev.evaluate("""(async()=>{
        document.querySelector('#audioTrim').click();
        const player = $('#mediaTrimAudio');
        for(let i=0;i<40 && player.readyState<2;i++) await new Promise(r=>setTimeout(r,25));
        $('#mediaTrimIn').value=1.1; $('#mediaTrimOut').value=1.85;
        $('#mediaTrimApply').click();
        for(let i=0;i<160 && (!project.audioTrim || !player.hidden);i++) await new Promise(r=>setTimeout(r,25));
        return [player.hidden,project.audio?.duration,project.audioTrim?.source.name];
    })()""")
    assert audio_ready == [True, .75, wav.name], audio_ready
    results["audioTrim"] = audio_ready

    for name in ("yellow", "logo"):
        canvas = Image.new("RGBA", (256, 144), "yellow" if name == "yellow" else (0, 0, 0, 0))
        if name == "logo":
            canvas.paste((0, 255, 0, 255), (96, 42, 160, 102))
        canvas.save(output / f"{name}.png")
        results[name] = image_asset(dev, output / f"{name}.png")
    project = dev.evaluate(f"""(async()=>{{
        const media = {json.dumps(results)};
        project.canvas={{width:640,height:360,fps:30,aspect:"16:9"}};
        project.cues=[{{id:"after-range",start:.8,end:1.0,text:"OUTSIDE",words:[]}}];
        project.duration=1;
        project.timelineDuration=1;
        project.exportRange={{in:0,out:.75}};
        Object.assign(project.background,{{type:"dynamic",visual:"aurora",textSpace:"flat", clips:[],
            tracks:["V1"], mediaLibrary:[media.prores,{{...media.yellow,duration:.2}},media.logo],
            brightness:1, shade:0, blur:0, effects:{{}},effectClips:[] }});
        refreshFootageControls();
        const trim = document.querySelector(`[data-asset-id="${{media.prores.id}}"] .media-trim-button`);
        trim.click();
        $('#mediaTrimIn').value=.6; $('#mediaTrimOut').value=1.35;
        $('#mediaTrimApply').click();
        addMediaClip(media.prores.id,0,0);
        addMediaClip(media.yellow.id,.25,0);
        for(let i=1;i<8;i++) $('#addVisualTrack').click();
        addMediaClip(media.logo.id,0,7);
        const logo=selectedFootage(); logo.end=.75;
        $('#clipFit').value="overlay"; $('#clipFit').dispatchEvent(new Event('change'));
        Object.assign(logo, {{overlayScale:.6, overlayX:-.55, overlayY:-.55, opacity:.8}});
        applyProjectToControls(); saveLocalProject();
        return structuredClone(project);
    }})()""")
    # Preview plus export exercise all layer types, persistence, transparency and cut timing.
    tracks = project["background"]["tracks"]
    cuts = [(c["start"], c["end"], c["in"]) for c in project["background"]["clips"] if not c["track"]]
    expected_cuts = [(0, .25, .6), (.45, .75, 1.05), (.25, .45, 0)]
    assert len(tracks) == 8 and np.allclose(cuts, expected_cuts), cuts
    dev.call("Page.reload")
    wait_editor(dev)
    dev.evaluate("document.querySelector('#onboardingContinue').click()")
    assert dev.evaluate("project.background.tracks.length") == 8
    project["title"] = "workflow"
    results["workflow"], movie_path = render(origin, output, project, return_path=True)
    results["footageCuts"] = cuts
    checks = [(0.15, [255, 0, 0]), (0.32, [255, 255, 0]), (0.62, [0, 0, 255])]
    for clock, color in checks:
        thumb = output / f"workflow-preview-{clock:.2f}.png"
        capture(dev, clock, thumb)
        frame = frame_at(movie_path, clock)
        frame.save(output / f"workflow-export-{clock:.2f}.png")
        for shown in (Image.open(thumb), frame):
            assert np.max(np.abs(rgb(shown, .75, .6) - color)) < 36, (clock, rgb(shown, .75, .6), color)
            assert rgb(shown, .225, .225)[1] > 170
    with av.open(str(movie_path)) as clip:
        audio = list(clip.decode(audio=0))
        signal = np.concatenate([frame.to_ndarray()[0] for frame in audio])
        freq = np.fft.rfftfreq(len(signal), 1 / audio[0].sample_rate)[np.abs(np.fft.rfft(signal)).argmax()]
        assert abs(freq - 880) < 10, freq
        results["exportToneHz"] = float(freq)
    for codec in ("h264", "hevc"):
        sample = json.loads(json.dumps(project))
        sample["title"] = f"mov-{codec}"
        sample["background"]["clips"][0]["asset"] = results[codec]
        sample["exportRange"] = {"in":0,"out":.2}
        dev.evaluate(f"project=migrateProject({json.dumps(sample)}); applyProjectToControls();")
        thumb = output / f"mov-{codec}-preview.png"
        capture(dev, .1, thumb)
        results[f"mov-{codec}"], encoded = render(origin, output, sample, return_path=True)
        for shown in (Image.open(thumb), frame_at(encoded, .1)):
            assert np.max(np.abs(rgb(shown, .75, .6) - [255, 0, 0])) < 36
    stacked = json.loads(json.dumps(project))
    stacked["title"] = "eight-active-tracks"
    stacked["exportRange"] = {"in":0,"out":.2}
    for track in range(1, 7):
        overlay = stacked["background"]["clips"][-1]
        stacked["background"]["clips"].append({
            **overlay, "id":f"test-overlay-{track}", "asset":overlay["asset"], "track":track,
            "overlayX":-.55 + (track % 3 + 1) * .32, "overlayY":.28 + (track // 3) * .25
        })
    dev.evaluate(f"project=migrateProject({json.dumps(stacked)}); applyProjectToControls();")
    thumb = output / "eight-active-tracks-preview.png"
    capture(dev, .1, thumb)
    results["eight-active-tracks"], encoded = render(origin, output, stacked, return_path=True)
    for shown in (Image.open(thumb), frame_at(encoded, .1)):
        assert rgb(shown, .225, .225)[1] > 170
        assert rgb(shown, .385, .715)[1] > 170
        assert rgb(shown, .705, .765)[1] > 170

    for index, preset in enumerate(("kinetic-slam", "neon-flux", "focus-word", "cascade", "bold-stack", "minimal")):
        aspect, width, height = ("16:9", 640, 360) if index % 2 == 0 else ("9:16", 360, 640)
        project["title"] = f"3d-{preset}"
        project["canvas"] = {"width": width, "height": height, "aspect": aspect, "fps": 30}
        project["exportRange"] = {"in": .2, "out": .65}
        project["background"]["textSpace"] = "scene"
        project["style"].update(preset=preset, animation=1, fontSize=130)
        project["cues"] = [{"id":"word", "start":0, "end":.7, "text":"YOU",
                             "words":[{"text":"YOU", "start":.28, "end":.67}]}]
        preview = dev.evaluate(f"""(async()=>{{
            project=migrateProject({json.dumps(project)});
            applyProjectToControls(); seekTo(.3);
            await new Promise(resolve=>setTimeout(resolve,300));
            const r=els.stage.getBoundingClientRect();
            const meshes=[...VFSceneGL.get(els.glCanvas).textMeshes.values()].filter(mesh=>mesh.visible);
            return {{ clip:{{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}},
                transforms:meshes.map(mesh=>[...mesh.position.toArray(),...mesh.quaternion.toArray()]) }};
        }})()""")
        assert preview["transforms"], preset
        shot = dev.call("Page.captureScreenshot", {"format":"png","clip":preview["clip"]})
        (output / f"3d-{preset}-preview.png").write_bytes(base64.b64decode(shot["data"]))
        result, encoded = render(origin, output, project, return_path=True)
        settled = frame_at(encoded, .35)
        pixels = np.asarray(settled.convert("RGB"), dtype=np.int16)
        text_pixels = int(((pixels[:, :, 0] > 170) & (pixels[:, :, 1] < 130) & (pixels[:, :, 2] > 60)).sum())
        assert text_pixels > 25, (preset, text_pixels)
        results[preset] = {**result, "transforms":preview["transforms"], "visibleTextPixels":text_pixels}
        assert results[preset]["size"] == [width, height], results[preset]
        preview_frame = Image.open(output / f"3d-{preset}-preview.png")
        export_frame = Image.open(output / f"3d-{preset}-export.png")
        assert max(preview_frame.size) > 320 and export_frame.size == (width, height)
    (output / "results.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    assert len({str(results[preset]["transforms"]) for preset in
                ("kinetic-slam","neon-flux","focus-word","cascade","bold-stack","minimal")}) == 6, results
    print(output / "results.json", flush=True)


def main():
    origin, directory = sys.argv[1:]
    output = Path(directory).resolve()
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as profile:
        port = webgl._free_port()
        browser = subprocess.Popen([str(webgl._browser_path()), "--headless=new", "--enable-unsafe-swiftshader",
            f"--remote-debugging-port={port}", f"--remote-allow-origins=http://localhost:{port}",
            f"--user-data-dir={profile}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dev = None
        try:
            dev = webgl._DevTools(webgl._target_socket(port), port)
            run(dev, origin, output)
        finally:
            if dev:
                dev.close()
            browser.terminate()
            browser.wait(timeout=15)
            time.sleep(.2)


if __name__ == "__main__":
    main()
