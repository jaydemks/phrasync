"use strict";

// Library assets are separate from clip instances: importing never changes the edit.
const mediaImports = new Map();
const MEDIA_DRAG_TYPE = "application/x-phrasync-media";
let mediaBinSignature = "";
Object.assign(ITALIAN, {
  "Media bin": "Libreria media", "Drag media here": "Trascina qui i media",
  "Import into the media bin, then drag a file onto the background timeline.": "Importa nella libreria, poi trascina un file sulla timeline di sfondo.",
  "Ready. Drag media onto the timeline.": "Pronto. Trascina i media sulla timeline.",
  "Add at playhead": "Aggiungi al cursore", "Remove from bin": "Rimuovi dalla libreria",
  "Drag to a video or image track": "Trascina su una traccia video o immagini",
  "Drop images or videos here": "Rilascia qui immagini o video",
  "Preparing video…": "Preparazione video…", "Checking media…": "Verifica del file…",
  "This media is used on the timeline. Remove its clips first; original files are kept.": "Questo media è sulla timeline. Rimuovi prima i suoi clip; i file originali vengono conservati."
});

function libraryAssets() {
  const bg = project.background, library = bg.mediaLibrary ||= [];
  // Older local projects keep their footage and gain a reusable media bin.
  for (const clip of bg.clips || []) if (!library.some(a => a.id === clip.asset.id)) library.push(clone(clip.asset));
  return library;
}
function addMediaClip(assetId, time = currentPlaybackTime(), track = null) {
  const asset = libraryAssets().find(a => a.id === assetId); if (!asset) return;
  if (!project.background.tracks?.length) project.background.tracks = ["V1"];
  track = track===null ? project.background.tracks.length-1 : Math.max(0, Math.min(project.background.tracks.length-1, track));
  const start = Math.max(0, Number(time) || 0);
  const range = project.background.mediaTrims?.[assetId];
  const sourceIn = range?.in || 0, duration = range ? range.out - range.in : asset.duration || 5;
  const clip = { id: crypto.randomUUID(), asset: clone(asset), start, end: start + duration, in: sourceIn, rate: 1,
    zoomStart: 1, zoomEnd: 1, xStart: 0, yStart: 0, xEnd: 0, yEnd: 0, track, opacity:1, fadeIn:0, fadeOut:0, transition:"cut" };
  (project.background.clips ||= []).push(clip); selectedFootageId = clip.id;
  autoTrimFootage(clip);
  window.VFTimelineNavigation?.selectLane("footage");
  project.background.footageEnabled = true;
  refreshFootageControls(); footageChanged();
  if (asset.kind !== "visual") VFMedia.preload?.(asset);
}
function beginMediaImport(file) {
  const id = crypto.randomUUID(), item = { name: file.name, percent: 0, phase: "upload", error: null };
  mediaImports.set(id, item); refreshMediaBin();
  const status = document.getElementById("footageImportStatus");
  const update = () => {
    status.hidden = false;
    status.textContent = `${item.name} · ${item.phase === "checking" ? t("Checking media…") : item.percent + "%"}`;
    const card = document.getElementById(`import-${id}`);
    if (card) {
      card.querySelector("progress").value = item.percent;
      card.querySelector("small").textContent = item.error || (item.phase === "checking" ? t("Checking media…") : item.percent + "%");
    }
  };
  update();
  return {
    progress: (percent, phase) => { item.percent = percent; item.phase = phase; update(); },
    done: () => { mediaImports.delete(id); status.hidden = true; mediaBinSignature = ""; },
    failed: message => { item.error = message; update(); }
  };
}
function refreshMediaBin() {
  const bin = document.getElementById("footageBin"); if (!bin) return;
  const assets = libraryAssets();
  const key = JSON.stringify([assets.map(a => [a.id,a.name]), project.background.mediaTrims, [...mediaImports.keys()]]);
  if (key === mediaBinSignature) return; mediaBinSignature = key;
  bin.replaceChildren();
  if (!assets.length && !mediaImports.size) {
    const hint = document.createElement("span"); hint.className = "media-bin-empty";
    hint.textContent = t("Drop images or videos here"); bin.append(hint);
  }
  for (const asset of assets) {
    const card = document.createElement("article"); card.className = "media-card"; card.draggable = true;
    card.dataset.assetId = asset.id;
    card.title = `${asset.name} · ${t("Drag to a video or image track")}`;
    const preview = document.createElement(asset.kind === "image" ? "img" : "span"); preview.className = "media-thumb";
    if (asset.kind === "image") { preview.src = asset.url; preview.loading = "lazy"; preview.alt = ""; preview.draggable = false; }
    else preview.textContent = asset.kind === "visual" ? "◇" : "▶"; // Avoid decoding large files for bin thumbnails.
    const name = document.createElement("strong"); name.textContent = asset.name;
    const meta = document.createElement("small"); meta.textContent = `${asset.kind.toUpperCase()} · ${asset.duration ? asset.duration.toFixed(1) + "s · " : ""}${formatByteCount(asset.size || 0)}`;
    const add = document.createElement("button"); add.type = "button"; add.textContent = "+"; add.title = t("Add at playhead"); add.setAttribute("aria-label", t("Add at playhead"));
    add.onclick = () => addMediaClip(asset.id);
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.title = t("Remove from bin"); remove.setAttribute("aria-label", t("Remove from bin"));
    remove.onclick = () => {
      // Removing a library entry never removes an existing clip or the original file.
      if ((project.background.clips || []).some(c => c.asset.id === asset.id)) return toast(t("This media is used on the timeline. Remove its clips first; original files are kept."));
      project.background.mediaLibrary = libraryAssets().filter(a => a.id !== asset.id);
      if (project.background.mediaTrims) delete project.background.mediaTrims[asset.id];
      refreshMediaBin(); scheduleSave();
    };
    card.append(preview, name, meta);
    if (asset.kind === "video" && asset.duration >= .05) {
      const trim = document.createElement("button");
      trim.type = "button"; trim.className = "media-trim-button"; trim.textContent = t("Trim source");
      const range = project.background.mediaTrims?.[asset.id];
      if (range) meta.textContent = `${range.in.toFixed(2)}–${range.out.toFixed(2)} s`;
      trim.onclick = () => openMediaTrim(asset);
      trim.ondblclick = event => event.stopPropagation();
      card.append(trim);
    }
    card.append(add, remove);
    card.addEventListener("dragstart", event => {
      if (event.target.closest("button")) { event.preventDefault(); return; }
      event.dataTransfer.setData(MEDIA_DRAG_TYPE, asset.id);
      event.dataTransfer.effectAllowed = "copy";
    });
    card.addEventListener("dblclick", event => { if (!event.target.closest("button")) addMediaClip(asset.id); });
    bin.append(card);
  }
  for (const [id, item] of mediaImports) {
    const card = document.createElement("article"); card.className = "media-card importing"; card.id = `import-${id}`;
    const name = document.createElement("strong"); name.textContent = item.name;
    const progress = document.createElement("progress"); progress.max = 100; progress.value = item.percent;
    const state = document.createElement("small"); state.textContent = item.error || (item.phase === "checking" ? t("Checking media…") : item.percent + "%");
    card.append(name, progress, state); bin.append(card);
  }
}
function initMediaBin() {
  const bin = document.getElementById("footageBin"), lane = document.getElementById("footageLane");
  const dock = document.getElementById("timelineDock");
  const isMedia = event => event.dataTransfer.types.includes(MEDIA_DRAG_TYPE);
  const hasFiles = event => event.dataTransfer.types.includes("Files");
  const row = document.createElement("span"), cursor = document.createElement("span");
  const indicator = document.createElement("span");
  row.className = "footage-drop-row";
  cursor.className = "footage-drop-cursor";
  cursor.append(indicator);
  for (const element of [row, cursor]) element.setAttribute("aria-hidden", "true");
  const clear = () => { row.remove(); cursor.remove(); };
  const locate = event => {
    const box = lane.getBoundingClientRect();
    const x = Math.max(0, Math.min(box.width - 1, event.clientX - box.left));
    const track = backgroundTrackAtY(event.clientY - box.top);
    const time = Math.max(0, timeline.xToTime(x) + (project.timing.offset || 0));
    return { x, track, time };
  };
  const acceptCopy = event => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; };
  bin.addEventListener("dragover", event => {
    if (!hasFiles(event)) return;
    acceptCopy(event); bin.classList.add("drop-active");
  });
  bin.addEventListener("dragleave", event => {
    if (!bin.contains(event.relatedTarget)) bin.classList.remove("drop-active");
  });
  bin.addEventListener("drop", event => {
    if (!hasFiles(event)) return;
    acceptCopy(event); bin.classList.remove("drop-active");
    void importFootage([...event.dataTransfer.files]);
  });
  dock.addEventListener("dragover", event => {
    if ((!isMedia(event) && !hasFiles(event)) || !timeline) return;
    const bounds = dock.getBoundingClientRect(), edge = 28;
    if (event.clientY < bounds.top + edge) dock.scrollTop -= 14;
    else if (event.clientY > bounds.bottom - edge) dock.scrollTop += 14;
    const box = lane.getBoundingClientRect();
    if (event.clientY >= box.bottom || event.clientY < box.top || !lane.contains(event.target)) { clear(); return; }
    acceptCopy(event);
    const { x, track, time } = locate(event);
    const top = `${backgroundTrackRow(track) * 38}px`;
    row.style.top = cursor.style.top = top;
    cursor.style.left = `${x}px`;
    cursor.dataset.align = x > box.width - 125 ? "right" : "left";
    indicator.textContent = `V${track + 1} · ${formatTime(time)}`;
    if (!row.isConnected) lane.append(row, cursor);
  });
  dock.addEventListener("dragleave", event => { if (!dock.contains(event.relatedTarget)) clear(); });
  document.addEventListener("dragend", clear);
  lane.addEventListener("drop", async event => {
    if ((!isMedia(event) && !hasFiles(event)) || !timeline) return;
    acceptCopy(event);
    const { track, time } = locate(event);
    clear();
    const id = event.dataTransfer.getData(MEDIA_DRAG_TYPE);
    if (id) { addMediaClip(id, time, track); return; }
    const owner = project;
    const imported = await importFootage([...event.dataTransfer.files]);
    if (project !== owner) return;
    let start = time;
    for (const asset of imported) {
      addMediaClip(asset.id, start, track);
      start = selectedFootage()?.end ?? start;
    }
  });
  initNumericSliders();
  document.addEventListener("phrasync-language-change", () => { mediaBinSignature = ""; refreshMediaBin(); });
}

// Keep the existing precise inputs and their handlers; sliders drive that same path.
function syncNumericSliders() {
  for (const input of document.querySelectorAll('input[type="number"]')) {
    if (input.closest("#mediaTrimDialog")) continue;
    if (!input.id || !input.closest("label.field, .two-columns, .control-grid")) continue;
    let slider = document.getElementById(`${input.id}-slider`);
    if (!slider) {
      slider = document.createElement("input"); slider.type = "range"; slider.id = `${input.id}-slider`;
      slider.className = "numeric-slider"; slider.setAttribute("aria-label", input.getAttribute("aria-label") || input.id);
      input.insertAdjacentElement("afterend", slider);
      slider.addEventListener("input", () => {
        input.value = slider.value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      input.addEventListener("input", () => { slider.value = input.value; });
    }
    slider.min = input.min || "0";
    slider.max = input.max || String(Math.max(100, Number(input.value) || 0, projectDuration(), selectedFootage()?.asset.duration || 0));
    slider.step = input.step && input.step !== "any" ? input.step : ".01";
    slider.value = input.value; slider.disabled = input.disabled;
    slider.style.setProperty("--range-fill", `${Math.max(0, Math.min(100, (Number(slider.value) - Number(slider.min)) / Math.max(.001, Number(slider.max) - Number(slider.min)) * 100))}%`);
  }
}
function initNumericSliders() {
  let pending = false;
  const schedule = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; syncNumericSliders(); }); };
  new MutationObserver(records => { if (records.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('input[type="number"]') || n.querySelector?.('input[type="number"]'))))) schedule(); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("change", schedule);
  schedule();
}
