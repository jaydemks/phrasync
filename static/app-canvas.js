"use strict";

function setCanvasDimensions() {
  const aspect = project.canvas.aspect;
  const resolution = Number(els.resolutionSelect.value || 1080);
  if (aspect === "16:9") {
    project.canvas.width = Math.round(resolution * 16 / 9);
    project.canvas.height = resolution;
  } else if (aspect === "9:16") {
    project.canvas.width = resolution;
    project.canvas.height = Math.round(resolution * 16 / 9);
  } else {
    project.canvas.width = resolution;
    project.canvas.height = resolution;
  }
  syncCanvasPreview();
  saveLocalProject();
}

function syncCanvasPreview() {
  els.previewResolution.textContent = `${project.canvas.width} × ${project.canvas.height} · ${project.canvas.fps} fps`;
  els.stage.dataset.aspect = project.canvas.aspect;
  const ratio = project.canvas.width / Math.max(1, project.canvas.height);
  els.stage.style.setProperty("--stage-ar", `${project.canvas.width} / ${project.canvas.height}`);
  els.stage.style.setProperty("--stage-ar-num", ratio.toFixed(4));
  applyStageStyle();
}

function inferResolution() {
  if (project.canvas.aspect === "16:9") return project.canvas.height;
  return project.canvas.width;
}

function displayCanvasOption(select, value) {
  select.querySelector("[data-saved-canvas-value]")?.remove();
  const label = String(value);
  if (![...select.options].some(option => option.value === label)) {
    const option = new Option(label, label);
    option.dataset.savedCanvasValue = "";
    select.add(option);
  }
  select.value = label;
}

function bindCanvasControls() {
  els.aspectSelect.addEventListener("change", () => { project.canvas.aspect = els.aspectSelect.value; setCanvasDimensions(); });
  els.resolutionSelect.addEventListener("change", setCanvasDimensions);
  els.fpsSelect.addEventListener("change", () => {
    const fps = Number(els.fpsSelect.value);
    if (!fps) return;
    project.canvas.fps = fps;
    syncCanvasPreview();
    saveLocalProject();
  });
  window.addEventListener("pagehide", () => {
    if (saveTimer !== null) saveLocalProject();
  });
}

function initParticles(width, height) {
  const key = `${width}x${height}:${project.background.sceneSeed || 1337}`;
  if (key === lastParticleSize && particles.length) return;
  lastParticleSize = key;
  // Keep the same population and layout in the preview and a 4K encode.
  const count = 84;
  const rand = n => { const x=Math.sin(n*127.1+(project.background.sceneSeed||1337))*43758.5453; return x-Math.floor(x); };
  particles = Array.from({ length: count }, (_,i) => ({
    x: rand(i*5+1) * width,
    y: rand(i*5+2) * height,
    r: .5 + rand(i*5+3) * 2.2,
    speed: .15 + rand(i*5+4) * .55,
    phase: rand(i*5+5) * Math.PI * 2
  }));
}
