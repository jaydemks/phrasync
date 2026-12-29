"""Capture README screenshots from a running local Phrasync instance."""

from __future__ import annotations

import argparse
import base64
import json
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from websockets.sync.client import connect


def chrome_path() -> Path:
    candidates = [
        shutil.which("chrome"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return Path(candidate)
    raise RuntimeError("Chrome or Edge was not found")


class DevTools:
    def __init__(self, url: str):
        self.socket = connect(url, origin="http://localhost:9224")
        self.counter = 0

    def call(self, method: str, params: dict | None = None) -> dict:
        self.counter += 1
        request_id = self.counter
        self.socket.send(json.dumps({"id": request_id, "method": method, "params": params or {}}))
        while True:
            reply = json.loads(self.socket.recv())
            if reply.get("id") != request_id:
                continue
            if "error" in reply:
                raise RuntimeError(f"{method}: {reply['error']}")
            return reply.get("result", {})

    def evaluate(self, expression: str) -> object:
        result = self.call(
            "Runtime.evaluate",
            {"expression": expression, "awaitPromise": True, "returnByValue": True},
        )
        if "exceptionDetails" in result:
            error = result["exceptionDetails"]
            raise RuntimeError(error.get("exception", {}).get("description", error["text"]))
        return result.get("result", {}).get("value")

    def screenshot(self, path: Path, selector: str | None = None) -> None:
        params: dict = {"format": "png", "fromSurface": True, "captureBeyondViewport": False}
        if selector:
            box = self.evaluate(
                "(() => { const r = document.querySelector(%s).getBoundingClientRect(); "
                "return {x:r.x,y:r.y,width:r.width,height:r.height}; })()" % json.dumps(selector)
            )
            params["clip"] = {**box, "scale": 1}
        data = self.call("Page.captureScreenshot", params)["data"]
        path.write_bytes(base64.b64decode(data))

    def close(self) -> None:
        self.socket.close()


def target_websocket(port: int) -> str:
    endpoint = f"http://127.0.0.1:{port}/json/list"
    for _ in range(50):
        try:
            with urllib.request.urlopen(endpoint, timeout=0.5) as response:
                targets = json.load(response)
            page = next(target for target in targets if target.get("type") == "page")
            return page["webSocketDebuggerUrl"]
        except (OSError, StopIteration):
            time.sleep(0.1)
    raise RuntimeError("Chrome DevTools did not become ready")


def capture_editor(devtools: DevTools, output: Path) -> None:
    """Open a sample edit in the isolated browser profile."""
    devtools.evaluate(
        """(async () => {
          setInterfaceLanguage("en");
          project.title = "Signal After Dark";
          project.timelineDuration = 24;
          project.exportRange = {in: 2, out: 21};
          project.cues = [
            [1, 5, "TUNE INTO THE NIGHT"], [5.4, 9.5, "FOLLOW THE SIGNAL"],
            [10, 14, "COLOUR IN THE QUIET"], [14.5, 18, "WE FIND OUR WAY"],
            [18.5, 22.8, "OUT PAST THE CITY"]
          ].map(([start, end, text], i) => ({id: "demo-" + i, start, end, text, words: []}));
          const bg = project.background;
          Object.assign(bg, {visual: "scene3d", sceneKit: "ocean", daytime: "sunset", shade: .06, textSpace: "flat"});
          project.style.preset = "bold-stack";
          project.style.fontSize = 140;
          if (document.getElementById("footageAutoTrim")) {
            const rate = 16000, samples = rate * 24;
            const wave = new DataView(new ArrayBuffer(44 + samples * 2));
            const label = (offset, text) => [...text].forEach((letter, i) => wave.setUint8(offset + i, letter.charCodeAt(0)));
            label(0, "RIFF"); wave.setUint32(4, wave.byteLength - 8, true);
            label(8, "WAVEfmt "); wave.setUint32(16, 16, true);
            wave.setUint16(20, 1, true); wave.setUint16(22, 1, true);
            wave.setUint32(24, rate, true); wave.setUint32(28, rate * 2, true);
            wave.setUint16(32, 2, true); wave.setUint16(34, 16, true);
            label(36, "data"); wave.setUint32(40, samples * 2, true);
            for (let i = 0; i < samples; i++) {
              const time = i / rate, pulse = Math.exp(-(time % .5) * 11);
              const phrase = .72 + .28 * Math.sin(time * .92);
              wave.setInt16(44 + 2*i, 15000 * pulse * phrase * (Math.sin(time * 2 * Math.PI * 110) + .36 * Math.sin(time * 2 * Math.PI * 330)), true);
            }
            await handleAudioFile(new File([wave.buffer], "Signal After Dark.wav", {type:"audio/wav"}));
            const graphic = async (logo) => {
              const art = document.createElement("canvas");
              art.width = logo ? 480 : 960;
              art.height = logo ? 220 : 540;
              const ink = art.getContext("2d");
              if (logo) {
                ink.fillStyle = "#59e1d5"; ink.font = "bold 92px sans-serif";
                ink.fillText("◉ SIGNAL", 14, 135);
              } else {
                const skyline = ink.createLinearGradient(0, 0, 840, 540);
                skyline.addColorStop(0, "#10274e"); skyline.addColorStop(.58, "#795388");
                skyline.addColorStop(1, "#e2906c");
                ink.fillStyle = skyline; ink.fillRect(0, 0, 960, 540);
                ink.fillStyle = "#ffdab0"; ink.beginPath(); ink.arc(684,205,64,0,Math.PI*2); ink.fill();
                for (let n = 0; n < 3; n++) {
                  ink.fillStyle = ["#44416c", "#272a50", "#151d3b"][n]; ink.beginPath(); ink.moveTo(0,540);
                  for (let x = 0; x <= 960; x += 8) ink.lineTo(x,278 + n*61 + Math.cos(x*.008+n)*58 + Math.sin(x*.019+n)*21);
                  ink.lineTo(960,540); ink.fill();
                }
              }
              const png = await new Promise(resolve => art.toBlob(resolve));
              const file = new File([png], logo ? "Signal logo.png" : "Night ridge.png", {type:"image/png"});
              return uploadAsset("image", file);
            };
            const scenery = await graphic(false);
            const logo = await graphic(true);
            const visual = {id: "visual-readme-ocean", name: "Lost in the Ocean", kind: "visual", duration: 12,
                            settings: { ...bg, clips: [], effects: {}, weather: "clear" }};
            bg.tracks = ["V1", "V2", "V3"];
            bg.mediaLibrary = [scenery, logo, visual];
            addMediaClip(visual.id, 0, 0);
            addMediaClip(scenery.id, 12, 0);
            selectedFootage().end = 24;
            addMediaClip(scenery.id, 17, 1);
            Object.assign(selectedFootage(), {end: 21.5, fit: "overlay", overlayScale: .32, overlayX: .55, overlayY: -.54});
            addMediaClip(logo.id, 2, 2);
            Object.assign(selectedFootage(), {end: 19, fit: "overlay", overlayScale: .22, overlayX: .67, overlayY: -.67});
            bg.effectClips = [
              {id:"readme-pulse", kind:"pulse", start:5, end:6.4, amount:18, mode:"one-shot", track:0},
              {id:"readme-particles", kind:"particles", start:9, end:17.5, amount:25, mode:"constant", track:1},
              {id:"readme-grad", kind:"gradient", start:13, end:20, amount:32, mode:"constant", track:0}
            ];
            document.getElementById("footageSection").open = true;
          }
          applyProjectToControls();
          timeline.fitAll();
          if (project.audio?.id) {
            await ensureAnalysis();
            selectedCueId = project.cues[2].id;
            renderCueList();
            updateWordLabel();
          }
          seekTo(13.4);
          await document.fonts.ready;
          for (let attempt = 0; document.querySelector(".toast") && attempt < 30; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 150));
          }
        })()"""
    )
    time.sleep(1.2)
    if devtools.evaluate("Boolean(document.getElementById('footageAutoTrim'))"):
        devtools.evaluate("document.getElementById('footageBin').scrollIntoView({block:'center'})")
        time.sleep(.2)
    devtools.screenshot(output / "editor-overview.png")
    devtools.screenshot(output / "kinetic-preview.png", "#stageShell")
    devtools.screenshot(output / "timeline-editor.png", "#timelineDock")
    if devtools.evaluate("Boolean(document.getElementById('footageAutoTrim'))"):
        devtools.evaluate("document.querySelector('.workspace').style.setProperty('--dock-height','70%'); timeline.fitAll();")
        time.sleep(.3)
        devtools.screenshot(output / "multitrack-editing.png", "#timelineDock")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:5500")
    parser.add_argument("--out", type=Path, default=Path("docs/media"))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="phrasync-chrome-") as profile:
        process = subprocess.Popen(
            [
                str(chrome_path()),
                "--headless=new",
                "--enable-unsafe-swiftshader",
                "--hide-scrollbars",
                "--remote-debugging-port=9224",
                "--remote-allow-origins=*",
                f"--user-data-dir={profile}",
                "--window-size=1440,1000",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        devtools = None
        try:
            devtools = DevTools(target_websocket(9224))
            devtools.call("Page.enable")
            devtools.call("Runtime.enable")
            devtools.call(
                "Emulation.setDeviceMetricsOverride",
                {"width": 1440, "height": 1000, "deviceScaleFactor": 1, "mobile": False},
            )
            devtools.call("Page.navigate", {"url": args.url})
            time.sleep(2.0)
            if not devtools.evaluate("Boolean(document.querySelector('#stage'))"):
                raise RuntimeError("Phrasync did not load")
            if devtools.evaluate("Boolean(document.querySelector('#onboardingDialog')?.open)"):
                devtools.screenshot(args.out / "first-run.png", "#onboardingDialog .modal-card")
                devtools.evaluate("document.querySelector('#onboardingContinue').click()")
                time.sleep(0.2)
            capture_editor(devtools, args.out)
            devtools.evaluate("document.querySelector('#settingsButton').click()")
            time.sleep(0.2)
            devtools.screenshot(args.out / "local-ai-settings.png", "#settingsDialog .modal-card")
        finally:
            if devtools:
                devtools.close()
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()


if __name__ == "__main__":
    main()
