"use strict";

window.VFFrameTransport = (() => {
  let scratch, worker, mode = "raw", fallbackReason = null;
  const now = () => globalThis.performance?.now() ?? Date.now();

  function writeLocal(data) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Local frame write timed out")), 5000);
      worker.onmessage = ({data: result}) => {
        clearTimeout(timer);
        if (result === true) resolve();
        else reject(new Error(result));
      };
      worker.onerror = event => { clearTimeout(timer); reject(new Error(event.message)); };
      worker.postMessage(data, typeof data === "string" ? [] : [data.buffer]);
    });
  }

  async function local(marker) {
    try {
      worker = new Worker("/static/export-frame-worker.js");
      await writeLocal(marker);
      return true;
    } catch (_) {
      worker?.terminate();
      worker = null;
      return false;
    }
  }

  async function send(source, endpoint) {
    const start = now();
    scratch ||= document.createElement("canvas");
    if (scratch.width !== source.width || scratch.height !== source.height) {
      scratch.width = source.width; scratch.height = source.height;
    }
    let body, headers;
    function pixels() {
      const ctx = scratch.getContext("2d", {willReadFrequently:true});
      if (!ctx) throw new Error("Canvas pixel reader is unavailable");
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(source, 0, 0);
      const data = ctx.getImageData(0, 0, scratch.width, scratch.height).data;
      if (data.byteLength !== source.width * source.height * 4) throw new Error("Incomplete canvas pixels");
      return data;
    }
    if (mode === "raw") {
      try { body = pixels(); }
      catch (error) { mode = "png"; fallbackReason = error?.message || String(error); }
    }
    const readback = now()-start;
    if (endpoint.endsWith("?local")) {
      if (worker && body) {
        try { await writeLocal(body); body = "ready"; }
        catch (_) {
          // A failed worker has never notified the encoder. Re-read this exact
          // frame for the regular lossless upload before advancing the clock.
          worker.terminate(); worker=null;
          return send(source,endpoint.slice(0,-6));
        }
      } else endpoint=endpoint.slice(0,-6);
    }
    if (mode === "png") {
      body = await new Promise((resolve, reject) => {
        try { source.toBlob(blob => blob ? resolve(blob) : reject(new Error("Canvas PNG encoding failed")), "image/png"); }
        catch (error) { reject(error); }
      });
      headers = { "Content-Type": "image/png" };
    }
    const response = await fetch(endpoint, {method:"POST",body,headers});
    if (!response.ok) throw new Error(`Canvas frame transport failed: ${response.status}`);
    return {mode, fallbackReason, readback};
  }
  return { send, local };
})();
