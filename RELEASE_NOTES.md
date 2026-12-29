# Phrasync v0.5.3

## Editing and source trim

Drag IN and OUT on the source timeline, use I and O, or enter precise times before adding a clip. Video thumbnails and a selection counter show what you keep. Audio excerpts start at zero. A preview rounding fix keeps frame selection accurate near the end of long footage. We checked every frame of a three second selection near the end of a four hour source at 30 and 60 fps.

Import MOV footage, including tested H.264, HEVC and ProRes samples. Drag media from Studio to any of eight tracks. Resize and position logos and artwork, adjust opacity, and optionally trim overlaps on the same track. Use View to choose which panels are visible.

## Visuals and typography

Generate a random look with editable visual layers and timed effects. Phrasync asks before replacing an existing look. Stack up to four procedural layers and adjust their movement, shading and response to music. New text effects include chrome, scanlines, waves and glitch. The 3D presets have more distinct movement and updated environments.

## Fixes and performance

Projects retain the selected aspect ratio and frame rate. MP4 export preserves shadows and glow, reduces text edge artifacts and speeds up 4K rendering in tested scenes with flat lyrics. Stopping transcription also cancels an active model download.

The [Windows installer](https://apps.microsoft.com/detail/9NF9JBG2PKHX) is distributed through Microsoft Store. Version 0.5.3.0 becomes available after certification and rollout. GitHub provides the source code.

Thanks to Impaler Music and everyone who tested Phrasync and reported issues.

# Phrasync v0.5.2

## Editor layout on smaller screens

- Scroll the Lyrics panel from the editing tools through the last phrase. The paste area starts collapsed in shorter windows to keep more lyrics in view.
- Switch between a centered timeline, with full-height Studio and Lyrics panels, and a full-width timeline. Phrasync saves the layout choice and panel sizes.
- Resize both side panels and the timeline with colored handles. The handles also support keyboard resizing. The video preview scales proportionally as the timeline expands.
- The compact layout was checked at 1024 × 600 and 800 × 480, including scrolling to and editing the last lyric.

## Community credits

- See Community Contributors and Supporters in the welcome screen and in Credits & supporters, accessible from File and Settings.

The Microsoft Store package for this release is version 0.5.2.0. Store availability follows Microsoft certification and rollout.

## Phrasync v0.5.1

This release improves export recovery, editing control and weather across backgrounds. It also protects projects from delayed analysis, transcription and import results. Phrasync remains free and local.

The GitHub source and Windows Store package use version 0.5.1 and 0.5.1.0 respectively. The Store package was submitted for certification on November 1, 2026, with automatic publication after approval. The previous approved Store version remains available until certification and rollout complete.

## Export and recovery

- Improve exports that could stall near the beginning when background footage, particles and 3D lyrics were combined. Encoder flushes, frame transfer and cleanup have bounded waits. A failed GPU session can restart the complete pass in a fresh renderer through the compatibility path.
- Preserve footage, effects, typography and selected export ranges during recovery. Complex compositions use the compatibility encoder when direct browser encoding is unsuitable; available NVIDIA encoding can still be used there. Supported worlds with only weather retain direct GPU canvas encoding.
- Prefer the high-performance GPU when the browser and Windows support that preference. This is a preference, not a guarantee that every driver selects the same device.
- Fix direct image/video backgrounds becoming black in some 3D-text exports when effects were disabled. Media loading and seeking now use the shared export loader.
- Clearly explain in English or Italian that editing is temporarily unavailable during export. Wait for completion or choose Cancel render. Escape, the close button and editing shortcuts no longer dismiss or edit behind an active export.
- Handle cancellation requested while the job is still starting. Restore controls after completion, failure or confirmed cancellation, clear old errors on retry and recover when an export session no longer exists.

## Timeline and background editing

- The quick image/video background picker creates an editable timeline clip. Its media remains available in the bin; the clip can be selected, removed or disabled. Older background references migrate into the same workflow without repeatedly restoring a removed clip.
- Looping video backgrounds can cover the selected timeline length. Loop-aware trimming, splitting and source timing preserve the selected section of the source.
- Add shared navigation controls for lyrics, footage and FX: a zoom slider, zoom buttons, panning and shortcuts to fit the full timeline, selection or IN/OUT range and center the playhead. Mouse-wheel zoom and middle-mouse panning work across the lanes.
- Display higher background tracks above lower ones, consistently with compositing order. Drag-and-drop destinations and track selection follow that order.
- Keep enough video decoders for four simultaneous crossfades and two clips preparing ahead. Bound the retained 3D visual contexts so hidden overlapping clips do not accumulate GPU resources.

## Creative effects and atmosphere

- Add four FX timeline lanes for individual drops, light pulses, flashes, light leaks, shake, pendulum movement, gradients, particles, spectrum, black-and-white and weather events. Move, trim, duplicate, disable or remove events, with their own intensity and fades.
- Choose continuous, single-hit, beat-grid, transient or audio-energy timing where applicable. Global effects also have individual timing controls. Evaluation is shared by preview and export and supports nonzero IN/OUT selections.
- Place the footage gradient beneath the typography to preserve text colours.
- Make rain, snow, fog, storms and falling leaves available in Lost in the Ocean, other 3D worlds and overlays above images, videos and layered backgrounds. Add weather intensity, wind and speed controls, plus optional lightning.
- Anchor precipitation in world space so camera translation and rotation produce proper 3D parallax. Ocean precipitation is bounded at the mean water level. Fixed-size particle buffers and deterministic positioning support scrubbing and export without accumulated simulation state.

## Generation, fonts and project protection

- Replace the old transcription action wording with Generate lyrics or Generate subtitles. Add clearer model descriptions, a green wand button, generation/download states and an animated busy treatment that respects reduced-motion settings.
- Replace browser message boxes, including Save and Stop confirmations, with dialogs inside Phrasync.
- Keep analysis, alignment, transcription and media imports attached to the project and source that started them. Delayed responses cannot overwrite a different project, newer manual lyric edits, or a more recent media/font choice. Alignment can wait for an analysis already in progress.
- Preserve transcription job tracking through a temporary connection failure, allow cancellation during job creation and restore controls if the session is gone. Save and Stop also checks jobs that are still being created.
- Allow retrying a custom font after a temporary load failure. Resetting the font or selecting another saved font takes precedence over an older pending upload. Existing TTF, OTF, variable-font and CJK collection support remains included.

## Validation and availability

350 automated Windows tests passed, with targeted final checks after the shutdown guard update. Release review included nine exports from a real project, fourteen Windows-package export cases and a forced pixel-readback recovery case. These covered 2D/3D text, multiple background tracks, transitions, IN/OUT, offered frame rates, short selections, 4K and portrait output. A stalled GPU encoder, unavailable browser codec and real export cancellation were exercised. Separate font and weather matrices are also included in the local verification records.

Windows package code and static resources were checked against the tested source. This is not a claim of testing every font, graphics driver or project combination. Native macOS/Linux builds and the reporter's hybrid AMD/NVIDIA machine were not available for testing. A real Store upgrade to this release still needs to be checked after publication.

## Phrasync v0.5.0

This maintenance release focuses on reliable video export, faster supported GPU rendering and closer preview/export synchronization. GitHub provides the source release. The matching 0.5.0.0 Microsoft Store package was submitted for certification on October 24, 2026, with automatic publication after approval. The previous approved version remains available until rollout completes.

Fix the local frame transport becoming blocked by an idle browser connection. Restore verified image/video references from older projects before rendering and report missing media early. Preserve the original browser error, stack and failing timeline time in Diagnostics instead of a generic missing-frame message.

Encode supported 3D compositions directly from the GPU canvas, including layered footage, effects and offline spectrum data. Decode compatible H.264 footage sequentially from its original compressed packets. Bounded queues avoid retaining the full video in memory. Complete CPU/raw/PNG compatibility paths remain available; no layers are removed to obtain the speed improvement.

Correct persistent footage-preview drift and prepare trimmed clips before transitions, including clips that reuse the same source file. Add explicit GPU-video colour metadata to prevent player-dependent colour shifts.

Align offline spectrum analysis with the preview's FFT, sample rate, bins, dB mapping and smoothing history, including nonzero IN/OUT selections. Preserve exact frame timestamps and avoid phantom extra frames for decimal ranges. Accept valid, decodable single-frame exports.

Work around the faster-whisper/PyAV audio-decoding compatibility issue without masking unrelated errors or changing the transcription model.

On an RTX 3090, a real 16-second 1080p30 project with footage, a crossfade, effects and 3D lyrics exported in 15.765 seconds, compared with the initial diagnostic run's 101.093 seconds. Encoder/decoder GPU activity and preview/output frames were checked. This is a project-specific result, not a universal real-time rendering guarantee.

293 automated Windows tests passed. Structural export matrices covered 70 source cases and 67 Windows-package cases, including multiple frame rates, 4K smoke cases, CJK, layered visuals, IN/OUT and recovery paths. The original issue's project/media were not supplied, so the reporter should still retry that project. Native macOS/Linux builds and every possible GPU/driver combination have not been verified.

Thank you to Especiel-EA for the report, logs and experimental patches in [issue #5](https://github.com/jaydemks/phrasync/issues/5). Full notes: [docs/RELEASE_v0.5.0.md](docs/RELEASE_v0.5.0.md).

---

# Phrasync v0.4.9

This maintenance release improves in-app Microsoft Store updates. GitHub v0.4.9 is published. The matching 0.4.9.0 Microsoft Store package was submitted for certification on October 22, 2026, with automatic publication after approval. The previous approved Store version remains available until rollout completes.

Individual package results and Store queue states are checked before reporting completion. A failed package no longer produces a misleading success or restart message. Original HRESULT error codes remain visible in Diagnostics.

For the observed Windows Update download fault 0x80244007, refresh the Store query and retry once. Cancellation is never retried automatically, and persistent failures offer the official Store fallback.

Show real Store download and installation progress, with an indeterminate indicator when Microsoft has not supplied a percentage. Check at startup and offer an update notification without installing automatically or covering an existing welcome dialog.

Record update attempts locally and verify the running package after relaunch. Register the packaged executable for Windows-managed restart during patching, without relaunching an old WindowsApps path or registering a source Python interpreter.

Improve spacing around the welcome dialog's optional Buy me a coffee button. Existing editing and export features remain unchanged.

246 automated Windows tests passed. The original Store failure was reproduced and that installation was successfully updated from 0.4.7 to 0.4.8 through Microsoft Store without uninstalling. The new 0.4.9 recovery and restart flow still needs confirmation with a subsequent Store-distributed update. Persistent Microsoft service failures cannot be guaranteed away by app code.

If your older in-app updater cannot install this release, update through Microsoft Store directly. A routine uninstall is not required for this fix. Full notes: [docs/RELEASE_v0.4.9.md](docs/RELEASE_v0.4.9.md).

---

# Phrasync v0.4.8

This maintenance update improves timed lyric imports, custom fonts and CJK exports. GitHub v0.4.8 is published. The matching 0.4.8.0 Microsoft Store package was submitted for certification on October 20, 2026. Store availability follows approval and rollout.

- Import Enhanced LRC word timestamps in angle or inline square brackets, including millisecond precision, repeated line timestamps, offsets, and explicit end boundaries. Standard LRC, SRT, VTT, JSON and plain-text imports remain supported.
- Preserve supplied timing when importing timed lyrics. Auto-align remains available explicitly; plain-text imports still align automatically.
- Preserve word/syllable boundaries for unspaced CJK lyrics in both preview and offline rendering. Enhanced LRC export retains real word timing and final word boundaries, without inventing word tags for untimed lines.
- Validate uploaded fonts, preserve Unicode display filenames, and reuse identical new font uploads instead of storing another copy. Existing assets are not deleted or migrated.
- Load custom TTF/OTF fonts into preview as well as export, restore them with projects, offer saved/local font selection and an explicit return to preset fonts. Unsupported browser font formats produce a visible preview warning.
- Search installed, bundled, local and uploaded fonts for Chinese, Japanese and Korean fallback coverage. Report missing coverage during preflight with required characters and font-check counts instead of a misleading Japanese-only export error.
- Clarify that importing lyrics replaces the current cues, including the English demo. Add an explicit, confirmed Clear all lyrics action.
- The local browser edition now offers a native Choose folder dialog for MP4 exports, with cancellation preserving the previous destination, duplicate-dialog protection, and manual-path fallback. The desktop window retains its existing native bridge. No browser directory-upload trick, intermediate video copy or external service is required.

Particle-dissolve animation and alpha/transparent video export are separate feature requests and are not included here. Credit Crawl is awaiting its author's PR. macOS fixes require confirmation on a real Mac; local runtime tests were performed on Windows.

---

# Phrasync v0.4.7 — Microsoft Store update fixes

GitHub source release. The matching 0.4.7.0 Store package was submitted for certification on October 18, 2026. Availability follows approval and rollout. This maintenance update focuses on the in-app Microsoft Store update flow.

- Replaced browser-native update confirmation (which displayed the localhost origin) with an accessible, branded Phrasync dialog, with English/Italian text and a safe default cancel action.
- Initiate Store update installation on the desktop STA/UI thread and bind StoreContext to the actual Phrasync HWND before requesting Store consent. The asynchronous operation is awaited off the UI thread so the desktop stays responsive.
- Decode numeric WinRT update states correctly; distinguish completion, cancellation, pending deployment, low battery and Wi-Fi requirements.
- Retain original exception details and HRESULT codes in Diagnostics, rather than replacing everything with a generic error.
- Prevent overlapping install requests and provide an explicit Microsoft Store fallback button. Local/GitHub builds still cannot install Store updates over source.

Local tests can verify window ownership, thread dispatch, consent and error/state handling without installing updates. A complete Store installation still requires verification with a real Store-distributed upgrade. Older installed clients do not acquire this fix until updated through Microsoft Store.

---

# Phrasync v0.4.6 — Export reliability and speed

GitHub source release. The matching 0.4.6.0 Microsoft Store package was submitted for certification on October 17, 2026; the previous Store build remains available until approval and rollout.

- Fixed preflight incorrectly rejecting valid image/video base types when background footage tracks are enabled. Unknown types, missing footage and invalid clip ranges still fail validation.
- Export lets Chromium choose hardware graphics with software fallback, rather than forcing SwiftShader for every project.
- The FFmpeg compatibility path streams bounded raw frames over an authenticated loopback bridge instead of PNG/base64 encoding and decoding every frame. Small deterministic batches reduce browser-control overhead; no frames are skipped.
- Flat lyrics are composited before encoding, eliminating a second video encode while preserving the existing font and typography renderer.
- The intermediate video retains frame timestamps before MP4/audio muxing, including B-frames and nonzero IN/OUT ranges.
- Support logs include the selected graphics renderer and encoding throughput.

Measured locally: the same two-second 1080p30 effects export decreased from 36.7 seconds to approximately 9 seconds. A ten-second sample took 22.4 seconds. These are test-project measurements, not a guarantee of real-time rendering for every project or computer.

---

# Phrasync v0.4.5

GitHub source release; the matching 0.4.5.0 Microsoft Store package was submitted for certification on October 6, 2026. Store availability follows Microsoft's certification and rollout; the previous build remains available until then.

- Mark an MP4 export interval on the timeline with I/O, editable seconds or draggable IN/OUT markers. Export only that interval with original audio, footage, 2D/3D lyrics and effect timing; clear it to render the full timeline.
- Timeline duration follows loaded media and footage automatically, or can be set manually and saved with the project.

- Adding cues keeps the lyric list at its current scroll position.
- Pan the timeline with the middle mouse button or its horizontal scrollbar.
- Duplicate a cue with its copy button or Ctrl+D, preserving and shifting word timings.
- Save and load projects through native Windows file dialogs.
- Choose where to save SRT, VTT, ASS and LRC exports; cancelling no longer reports success.
- WebGL 4K exports can use a bounded-memory FFmpeg compatibility encoder when browser H.264 encoding is unavailable.
- Custom video bitrate in Mbps, including 150 Mbps, is honoured across the export engines without the previous 28 Mbps ceiling. Automatic CRF quality remains available.
- An export folder must be explicitly selected before rendering. Each job saves one project-named MP4 there; the result button shows that existing file instead of making a second copy. Repeated exports use readable numbered names without overwriting previous videos.
- Added a background-footage timeline: combine images and MP4/WebM video, move, trim, split and duplicate clips, change source-in and speed, and animate pan/zoom without altering the original media.
- Import footage into a reusable media bin and drag it onto the timeline. Clip actions appear beside the selected track; numeric editing retains precise inputs with quick sliders. Large imports show individual progress and checking status without automatically changing the edit.
- Added adjustable black-and-white, pendulum movement, beat shake/flash, a two-color gradient, particles and an audio-frequency spectrum overlay. Effects are shared between preview and export, with streamed audio analysis for the offline spectrum.
- Existing single backgrounds and 2D/3D lyrics remain available. Footage video sound is muted; the song/source audio remains the master track. Bright flash effects are disabled by default and include a photosensitivity warning.

- Integrated 2D/3D visuals can be added to the media bin as editable clips, then combined with images/video on up to four background tracks. Per-clip opacity, fades, wipe and slide transitions use the same compositor in preview and export.
- Background tracks can be removed, with confirmation for occupied tracks. Remaining clips are reindexed correctly; original media stays in the bin, including when the last track is removed.
- Extremely dense repeated-token transcription loops are retried in isolation, without conditioning on earlier text. Unreliable loops cannot stretch the following lyrics out of time; normal repeated vocals and requested language settings retain their existing decoding path.
- Added Spiral Flight and Word Constellation typography in both flat and spatial modes, with matching offline timing math. Existing timing and styles are unchanged.
- Added beat-drop zoom and light pulses, with a beat-grid or detected-transient trigger alongside the existing shake, pendulum, flash, gradient, particles and spectrum controls.
- The welcome popup includes optional coffee support and an explicit Don't show this again checkbox.

- Timeline zoom buttons center on the playhead. Background clips have a right-click menu with split, duplicate, move, speed, zoom and reset controls.
- New/load/save project commands are under File at the top left, with keyboard shortcuts. Projects retain footage library, clip edits and effects.
- Settings includes the running software version, author contacts and optional external Buy Me a Coffee support.

---

# Phrasync v0.4.4 — GitHub source release

- Manually added lyric cues remain visible during playback and MP4 export even when they overlap transcribed cues. Existing projects with untimed manual cues are also handled.
- New manual cues use the playhead's lyric timing offset correctly, and editing an active cue refreshes its preview immediately.
- The Microsoft Store package is separate from this GitHub source release. Store v0.4.3 is published, and v0.4.4 has been submitted for certification with updated release notes and the demo trailer.

---

# Phrasync v0.4.3 — Microsoft Store submission

This release makes updates and troubleshooting more reliable.

- Fixed a WebView2 cache mismatch that could leave controls unresponsive after an in-place Store update. The desktop document and static resources now use versioned URLs and fresh-cache rules.
- Added Settings → App updates. Store-installed copies can check for future releases and request installation directly from Phrasync, with the user's consent. Portable preview copies explain why Store updates are unavailable.
- Added a Diagnostics panel with recent errors and relevant Windows, CPU, GPU, RAM, app-version, and disk information. Reports can be copied or downloaded for support; users should review them before sharing.
- Kept the 0.4.2 export fixes: choose an output folder before rendering, open selected or default render folders, save MP4 through the native Windows dialog, and render Japanese lyrics with a suitable fallback font.

**One-time transition for existing users:** If an earlier Phrasync version is installed, manually uninstall it and install v0.4.3 from Microsoft Store. This is recommended once to clear any stale WebView2 data from the previous installation. Back up important projects before uninstalling. Future Store updates can be checked and installed from Settings → App updates without manually visiting the Store listing.

The Store's in-app installation path cannot be exercised end-to-end in this portable preview; it must be verified with a Store-installed package when a subsequent release becomes available.

---

# Phrasync v0.4.2

This update fixes Windows desktop video export.

- Choose the output folder before starting an MP4 render. The rendered file is written directly there.
- Open the renders folder from the export window, including the folder containing a completed video.
- Download MP4 now opens a native Save As dialog in the Windows app; the browser version keeps a normal download link.
- Export controls are available in English and Italian.
- The built-in Phrasync renders folder has a dedicated button even when a different export folder is selected.
- Japanese lyrics now use a Japanese-capable font only where the selected font lacks glyphs; a freely licensed fallback font is bundled for PCs without Japanese system fonts.

---

# Phrasync v0.3.0

Released 2026-09-08.

This release makes the Store desktop experience substantially lighter and fixes live model-download reporting.

## Highlights

- Whisper model progress now counts Hugging Face's active `.incomplete` payload, so percentage, transferred size, speed, and ETA advance throughout the first download.
- The Windows WebView2 host explicitly enables GPU compositing and GPU canvas rasterization.
- Expensive preview canvases are capped at 30 FPS during playback and 12 FPS while idle, independently from full-quality video export.
- High-DPI preview and timeline buffers are constrained inside the desktop host, eliminating unnecessary multi-million-pixel redraws.
- The timeline no longer repaints continuously while playback is stopped, and hidden windows pause preview work.
- Costly translucent backdrop blurs are replaced with opaque desktop surfaces while preserving the same visual hierarchy.
- The Phrasync logo is now embedded in the Windows executable for the window, taskbar, and application switcher.

## Verified for this release

- The active Hugging Face cache layout is covered by an automated progress-counting regression test.
- The packaged executable and Microsoft Store MSIX are tested separately from the browser development build.
- The Windows package uses the existing Store identity and version **0.3.0.0**.

---

# Phrasync v0.2.0

Released 2026-09-08.

This release turns the Store build into a native Windows experience and makes first-run AI setup transparent.

## Highlights

- Phrasync now opens in its own Windows WebView2 application window, with no Command Prompt and no browser tab.
- The first-run overlay explains that each Whisper model is downloaded once and stored locally.
- Model downloads now show percentage, transferred size, and estimated time remaining before transcription begins.
- English is the default interface language; users can switch between English and Italian from the onboarding overlay or the main toolbar.
- NVIDIA CUDA acceleration is detected automatically, with an explicit GPU/CPU status shown in the interface.
- CUDA 12 cuBLAS and cuDNN 9 runtime libraries are included in the Windows Store package so compatible NVIDIA systems do not require a separate CUDA Toolkit installation.

## Verified for this release

- The packaged GUI executable opens a native window titled **Phrasync** and does not create a console window.
- The packaged health check reports Phrasync 0.2.0, Faster-Whisper available, CUDA available, and one NVIDIA device on an RTX 3090 test system.
- English and Italian onboarding layouts were visually verified at 1440 × 1000.
- The complete suite reports **56 passing tests**.
- The Microsoft Store MSIX uses the existing product identity and version **0.2.0.0**.

---

# Phrasync v0.1.1

Released 2026-08-27.

This patch removes the final-export limitation for Odyssey and world-space typography.

## Highlights

- Odyssey 3D MP4 export now uses the same Three.js/WebGL scene engine as the live preview instead of being blocked by preflight.
- World-space 3D typography exports as real volumetric WebGL geometry over Odyssey, built-in dynamic visuals, images, and videos.
- Flat kinetic typography over Odyssey keeps the WebGL environment and is composited during the final H.264 pass.
- Chrome or Edge runs headlessly for deterministic frame generation; WebCodecs produces H.264 and FFmpeg muxes the original audio into the final MP4.
- Odyssey Flat retains a deterministic CPU raster export path for systems and projects that do not need the WebGL scene.
- The critic now reports the selected WebGL export path as an informational note instead of raising the former preview-only blocking errors.
- Added an explicit `websockets` runtime dependency for the local Chrome DevTools connection.

## Verified for this release

- Real MP4 smoke renders pass for Odyssey 3D with 3D text, Odyssey 3D with flat text, and Aurora with 3D text.
- Every smoke output decodes successfully through FFmpeg.
- The complete suite reports **52 passing tests**.
- The updated server was verified on Windows 11 with OCR, Faster-Whisper, and CUDA still available after restart.

## Current limits

- WebGL MP4 export requires a local Chrome or Edge installation with WebCodecs support.
- Long high-resolution WebGL exports can use substantial browser memory while the encoded H.264 stream is assembled.
- Odyssey Flat is a CPU raster interpretation; choose Odyssey 3D when preview-faithful lighting and geometry are required.
- Linux and macOS launchers remain source-level supported but were not physically verified for this patch.

---

# Phrasync v0.1.0

This is the first public release: useful today, intentionally honest about what still needs engineering.

## Highlights

- Two first-class project modes: **Lyric Video** for music and **Subtitles** for spoken audio or video.
- A video selected in Subtitles mode becomes the transcription source, preview footage, render background, and final audio source without duplicate setup.
- Hierarchical local Faster-Whisper transcription: ten-second language mapping, confidence and silence filtering, stable span smoothing, quiet-boundary snapping, language-locked span decoding, phrase-level language verification, selective corrective re-reading, adaptive fallback, and persisted gauntlet diagnostics.
- Auto follows language changes across a track; one code locks a language, comma-separated codes restrict the candidate set, and `single` keeps one automatically detected language.
- Language metadata is preserved on cues and returned as a dominant language, ordered language list, editable API-level span map, confidence, and diagnostics.
- Seven kinetic 2D typography presets with browser/Python timing parity.
- Seven separately named and tuned 3D typography personalities with independent world-space X/Y offsets.
- Grounded world-space 3D text: phrases are planted on the scene floor and the camera travels past them like other meshes.
- Odyssey 3D environments for Japan, Italy, China, and the USA.
- Manual rain, snow, fog, storms, falling leaves, dawn, day, sunset, night, and four seasons.
- **Automatic journey** mode crossfades daytime and seasonal colour while selecting deterministic weather from the playback clock.
- Image, video, and dynamic backgrounds; local project save/load; critic preflight; cancellable render jobs; H.264 MP4 download and postflight decoding.

## Verified for this release

- 50 automated tests pass in the current release environment.
- A real short MP4 render passes with one video file used for both picture and audio in Subtitles mode.
- Chrome smoke coverage passes for every 2D/3D text composition state over Odyssey 3D, a 2D dynamic visual, image, and video modes; actual MP4 decoding is covered by the integration render above.
- 3D text remains world-planted and completes its fly-past at scene speeds of 20%, 100%, and 260%.
- Weather, daytime, seasons, automatic state changes, project-mode copy, and the 3D preset catalogue pass in the live browser with zero captured exceptions.
- Repeated 244.9-second `large-v3` Auto runs map Italian, Portuguese, French, Spanish, English, and Japanese; recover the opening lyrics; preserve Japanese writing; follow late line-level switches; and produce no false outro after the final vocal.
- Development and physical testing were performed on Windows 11, Ryzen 9 3900X, 32 GB RAM, and RTX 3090 24 GB. Linux and macOS launchers are included but not physically release-tested yet.

## Known limits

- Odyssey Flat, Odyssey 3D, and 3D typography are preview-only in v0.1.0. MP4 preflight blocks them explicitly because the Python renderer does not yet reproduce WebGL output faithfully.
- Full song-length output has not yet been rendered. Current verification uses short engineering renders; complete music videos will be added after publication.
- Projects reference media in the local Phrasync workspace rather than embedding it into a portable archive.
- Browser video preview is intentionally limited to MP4 and WebM; convert MOV, MKV, AVI, and unusual codecs before import.
- The transcription workflow performs strongly on the tested songs, but expressive singing, unusual pronunciation, effects, and closely related languages can still need human review.
- There is no signed installer, automatic updater, or hosted web version.

## Evaluated next-step technology

- Troika Three Text for SDF-quality, multilingual 3D typography.
- JASSUB/libass for professional ASS subtitle parity in browser preview.
- Three.js Sky for physically based atmosphere when deterministic export parity is ready.
- three.quarks only if future VFX outgrow the lightweight deterministic weather system.

Phrasync is created by jaydemks and distributed under Apache-2.0 with attribution preserved through `NOTICE`. Output belongs to its creator, subject to the rights they hold in the source music, text, footage, images, and fonts.
