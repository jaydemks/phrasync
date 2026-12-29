"use strict";

// Private headless export profile, fixed-size reusable staging file. Only the
// initial rendezvous marker is flushed; frames use the operating system cache.
let handle;
self.onmessage = async ({data}) => {
  try {
    if (typeof data === "string") {
      const root = await navigator.storage.getDirectory();
      const file = await root.getFileHandle("phrasync-frame", {create:true});
      handle = await file.createSyncAccessHandle();
      handle.truncate(0);
      handle.write(new TextEncoder().encode(data), {at:0});
      handle.flush();
    } else if (handle.write(data,{at:0}) !== data.byteLength) {
      throw new Error("Incomplete local frame write");
    }
    self.postMessage(true);
  } catch (error) {
    self.postMessage(String(error));
  }
};
