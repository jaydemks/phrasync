"""Verify project format and text effects against decoded MP4 frames."""
import argparse
import base64
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from tempfile import TemporaryDirectory

import av
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from phrasync import webgl_renderer as webgl
from phrasync.media import run_ffmpeg


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("origin")
    parser.add_argument("output", type=Path)
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--scene-only", action="store_true")
    args = parser.parse_args()
    args.output = args.output.resolve()
    args.output.mkdir(parents=True, exist_ok=True)
    checks = {}
    with TemporaryDirectory() as profile:
        port = webgl._free_port()
        browser = subprocess.Popen([
            str(webgl._browser_path()), "--headless=new", "--enable-unsafe-swiftshader",
            f"--remote-debugging-port={port}", "--remote-allow-origins=http://localhost:" + str(port),
            f"--user-data-dir={profile}", "about:blank",
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dev = None
        try:
            dev = webgl._DevTools(webgl._target_socket(port), port)
            dev.call("Page.enable")
            dev.call("Emulation.setDeviceMetricsOverride",
                     {"width": 1400, "height": 1100, "deviceScaleFactor": 1, "mobile": False})
            dev.call("Page.navigate", {"url": args.origin})
            wait_editor(dev)
            dev.evaluate("""
              document.querySelector('#onboardingContinue').click();
              for (const [id, value] of [['aspectSelect','9:16'],['fpsSelect','60']]) {
                const control = document.getElementById(id);
                control.value = value;
                control.dispatchEvent(new Event('change'));
              }
            """)
            time.sleep(.45)
            dev.call("Page.reload")
            wait_editor(dev)
            format_state = """(() => {
              const stage = els.stage.getBoundingClientRect();
              return {canvas:project.canvas,preview:stage.width/stage.height,
                      fps:Number(els.fpsSelect.value)};
            })()"""
            dev.evaluate("document.querySelector('#onboardingContinue').click()")
            checks["reload"] = dev.evaluate(format_state)
            if not args.baseline:
                assert abs(checks["reload"]["preview"] - 9 / 16) < .003, checks
                assert checks["reload"]["fps"] == 60, checks
            checks["project-file"] = dev.evaluate(f"""(async()=>{{
              const saved = structuredClone(project);
              saved.title = "QA loaded portrait project";
              const transfer = new DataTransfer();
              transfer.items.add(new File([JSON.stringify(saved)], "qa.phrasync.json"));
              els.projectInput.files = transfer.files;
              els.projectInput.dispatchEvent(new Event("change"));
              for (let i=0; i<30 && project.title!==saved.title; i++) {{
                await new Promise(resolve=>setTimeout(resolve,30));
              }}
              if (project.title!==saved.title) throw Error("Project file did not load");
              return {format_state};
            }})()""")
            if not args.baseline:
                assert checks["project-file"]["fps"] == 60
                assert abs(checks["project-file"]["preview"] - 9 / 16) < .003
            for fps in (30, 60):
                video = args.output / f"source-{fps}.mp4"
                run_ffmpeg(["-y", "-f", "lavfi", "-i", f"color=0x606060:s=320x320:r={fps}:d=2",
                            "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video)])
                data = base64.b64encode(video.read_bytes()).decode()
                target_fps = 60 if fps == 30 else 30
                checks[f"replace-{fps}"] = dev.evaluate(f"""(async () => {{
                  const fps = document.getElementById("fpsSelect");
                  fps.value = "{target_fps}";
                  fps.dispatchEvent(new Event("change"));
                  project.background.type = "video";
                  const bytes = Uint8Array.from(atob({json.dumps(data)}), c => c.charCodeAt(0));
                  await handleBackgroundFile(new File([bytes], "source-{fps}.mp4", {{type:"video/mp4"}}));
                  if (project.background.clips[0]?.asset?.name !== "source-{fps}.mp4") throw Error(els.assetStatus.textContent);
                  return {format_state};
                }})()""")
                assert checks[f"replace-{fps}"]["fps"] == target_fps, checks
            imported = dev.evaluate("structuredClone(project.background)")
            image = args.output / "gray.png"
            Image.new("RGB", (320, 320), "#606060").save(image)
            image_data = base64.b64encode(image.read_bytes()).decode()
            static_background = dev.evaluate(f"""(async()=>{{
              const bytes = Uint8Array.from(atob({json.dumps(image_data)}), c => c.charCodeAt(0));
              const asset = await uploadAsset("image", new File([bytes], "gray.png", {{type:"image/png"}}));
              return {{type:"image",assetId:asset.id,url:asset.url,footageEnabled:false,clips:[]}};
            }})()""")
            cases = [("scene", False), ("scene", True)]
            if not args.scene_only:
                cases = [("flat", False), ("flat", True)] + cases
            for space, footage in cases:
                for effect, preset, shadow in (("plain", "wipe-fill", 0), ("shadow", "wipe-fill", 24),
                                               ("glow", "neon-flux", 0), ("both", "neon-flux", 24)):
                    active = effect in {"glow", "both"}
                    key = f"{space}-{'footage' if footage else 'static'}-{effect}"
                    case = dev.evaluate(f"""(() => {{
                      const p=structuredClone(project);
                      p.title={json.dumps(key)};
                      p.duration=1.5;
                      p.canvas={{aspect:"9:16",width:360,height:640,fps:{60 if space == "scene" else 30}}};
                      p.exportRange={{in:.6,out:.7}};
                      p.background={{...{json.dumps(imported if footage else static_background)},
                        textSpace:"{space}",shade:0,grain:0,effects:{{}},effectClips:[],backgroundColor:"#606060"}};
                      p.style={{...p.style,preset:"{preset}",fontSize:280,animation:0,strokeWidth:0,
                        shadow:{shadow},textColor:"#f8f8f8",accentColor:"#ff1583",beatReact:false}};
                      p.cues=[{{id:"qa",start:0,end:1.45,text:"YOU",
                        words:[{{text:"YOU",start:.15,end:1.25}}]}}];
                      return p;
                    }})()""")
                    preview = dev.evaluate(f"""(async()=>{{
                      project=migrateProject({json.dumps(case)});
                      applyProjectToControls();
                      seekTo(.65);
                      await new Promise(resolve=>setTimeout(resolve,300));
                      const r=els.stage.getBoundingClientRect();
                      const scene=VFSceneGL.get(els.glCanvas);
                      return {{clip:{{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}},
                        filters:[...els.lyricDisplay.querySelectorAll(".lyric-word")].map(e=>e.style.filter),
                        layers:[...scene.textMeshes.values()].flatMap(m=>m.children)
                          .filter(e=>e.userData.effect).map(e=>[e.userData.effect,e.material.opacity])}};
                    }})()""")
                    screenshot = dev.call("Page.captureScreenshot", {"format": "png", "clip": preview["clip"]})
                    (args.output / f"{key}-preview.png").write_bytes(base64.b64decode(screenshot["data"]))
                    result = render(args.origin, args.output, case)
                    checks[key] = {"preview": preview, **result}
                    assert result["size"] == [360, 640] and result["fps"] == case["canvas"]["fps"], checks[key]
                    assert result["frames"] == case["canvas"]["fps"] // 10, checks[key]
                    assert result["max"] > 160, checks[key]
                    current = dev.evaluate(format_state)
                    if not args.baseline:
                        assert current["canvas"] == case["canvas"] and abs(current["preview"] - 9 / 16) < .005, current
                    if space == "scene" and not args.baseline:
                        names = {name for name, opacity in preview["layers"] if opacity > .004}
                        assert ("shadow" in names) == bool(shadow), checks[key]
                        assert ("glow" in names) == active, checks[key]
                    print(key, result, flush=True)
                base = f"{space}-{'footage' if footage else 'static'}"
                for medium in ("preview", "export"):
                    plain, shadow, glow, both = [
                        np.asarray(Image.open(args.output / f"{base}-{name}-{medium}.png").convert("RGB"), dtype=np.int16)
                        for name in ("plain", "shadow", "glow", "both")
                    ]
                    darkened = int((np.mean(plain - shadow, axis=2) > 5).sum())
                    changed = int((np.max(np.abs(glow - both), axis=2) > 10).sum())
                    halo_color = glow[:, :, 0] - glow[:, :, 1]
                    core = Image.fromarray((halo_color > 85).astype(np.uint8) * 255)
                    outside_core = np.asarray(core.filter(ImageFilter.MaxFilter(5))) == 0
                    pink = int(((halo_color > 12) & outside_core).sum())
                    checks[f"{base}-{medium}-effects"] = dict(shadow_pixels=darkened, combined_shadow_pixels=changed, halo_pixels=pink)
                    if not args.baseline:
                        assert darkened > 20 and changed > 20 and pink > 20, checks[f"{base}-{medium}-effects"]
            if not args.baseline and not args.scene_only:
                # Exercise a second font, neutral and saturated fills, and two
                # bitrates on the landscape path with the same source frame.
                for font, colors in (("impact", ("#f8f8f8", "#f0e9fa")), ("serif", ("#ffffff", "#ff1583"))):
                    for bitrate in (2, 12):
                        key = f"edge-{font}-{bitrate}mbps"
                        edge = json.loads(json.dumps(case))
                        edge.update(title=key, canvas={"aspect": "16:9", "width": 640, "height": 360, "fps": 60})
                        edge["background"].update(static_background, textSpace="flat")
                        edge["style"].update(fontPreset=font, textColor=colors[0], accentColor=colors[1],
                                             shadow=0, preset="wipe-fill", fontSize=280)
                        edge["export"]["bitrateMbps"] = bitrate
                        preview_clip = dev.evaluate(f"""(async()=>{{
                          project=migrateProject({json.dumps(edge)});
                          applyProjectToControls();
                          seekTo(.65);
                          await new Promise(resolve=>setTimeout(resolve,300));
                          const r=els.stage.getBoundingClientRect();
                          return {{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}};
                        }})()""")
                        assert abs(preview_clip["width"] / preview_clip["height"] - 16 / 9) < .005
                        shot = dev.call("Page.captureScreenshot", {"format": "png", "clip":preview_clip})
                        (args.output / f"{key}-preview.png").write_bytes(base64.b64decode(shot["data"]))
                        result = render(args.origin, args.output, edge)
                        assert result["size"] == [640, 360] and result["fps"] == 60 and result["max"] > 160, result
                        checks[key] = result
        finally:
            if dev:
                dev.close()
            browser.terminate()
            browser.wait(timeout=15)
            (args.output / "results.json").write_text(json.dumps(checks, indent=2), encoding="utf-8")


def wait_editor(dev):
    for _ in range(100):
        if dev.evaluate("Boolean(window.VFSceneGL?.ready && document.querySelector('#fpsSelect'))"):
            return
        time.sleep(.1)
    raise RuntimeError("Editor did not become ready")


def render(origin, output, project, *, return_path=False):
    request = urllib.request.Request(origin + "/api/render", data=json.dumps({
        "project": {**project, "__renderOrigin": origin}, "outputDirectory": str(output),
    }).encode(), headers={"Content-Type": "application/json", "Origin": origin})
    with urllib.request.urlopen(request, timeout=15) as response:
        job = json.load(response)["id"]
    for _ in range(360):
        with urllib.request.urlopen(f"{origin}/api/render/{job}", timeout=10) as response:
            status = json.load(response)
        if status["state"] == "complete":
            break
        if status["state"] in {"failed", "cancelled"}:
            raise RuntimeError(status)
        time.sleep(.25)
    else:
        raise TimeoutError(status)
    path = Path(status["result"]["path"])
    with av.open(str(path)) as container:
        stream = container.streams.video[0]
        # The MP4 muxer writes the frame count in the stream header. Retain
        # only the representative frame, including for 4K/60 QA exports.
        center = stream.frames // 2
        frame = None
        count = 0
        for count, decoded in enumerate(container.decode(stream), start=1):
            if count == center + 1:
                frame = decoded.to_ndarray(format="rgb24")
        assert frame is not None, f"Missing video frame in {path}"
        Image.fromarray(frame).save(output / f"{project['title']}-export.png")
        result = {"size": [stream.width, stream.height], "fps": float(stream.average_rate),
                  "frames": count, "min": int(np.min(frame)), "max": int(np.max(frame))}
        return (result, path) if return_path else result


if __name__ == "__main__":
    main()
