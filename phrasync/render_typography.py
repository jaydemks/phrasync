from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from . import kinetic
from .font_utils import load_font, load_font_for_text
from .render_utils import clamp, hex_color, scale_for_canvas

if TYPE_CHECKING:
    from .renderer import RenderContext


def _cue_at(cues: list[dict[str, Any]], time_seconds: float) -> dict[str, Any] | None:
    # Cue lists are short in typical lyric videos; linear scan is faster than maintaining extra state here.
    for cue in cues:
        if cue["start"] <= time_seconds < cue["end"]:
            return cue
    return None


LEGACY_MOTION = {"pop": 1.0, "rise": 1.0, "slide": 1.0, "fade": 0.6, "none": 0.0}


def _motion_strength(style: dict[str, Any]) -> float:
    """Motion intensity multiplier, accepting the pre-kinetic string values."""
    value = style.get("animation", 1)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return LEGACY_MOTION.get(value, 1.0)
    try:
        return float(value)
    except (TypeError, ValueError):
        return 1.0


@dataclass(slots=True)
class _GlyphPaint:
    foundation: Image.Image
    coverage: Image.Image
    text_w: int
    text_h: int
    pad: int
    glyph: tuple[int, int, int, int] | None
    base: Image.Image | None = None
    filled: Image.Image | None = None


def _word_image(
    token: str,
    font,
    base_color: tuple[int, int, int],
    accent_top: tuple[int, int, int],
    accent_bottom: tuple[int, int, int],
    stroke_color: tuple[int, int, int],
    stroke: int,
    shadow: int,
    fill: float,
    fill_alpha: float,
    glow: float,
    cache: dict | None = None,
) -> tuple[Image.Image, int, int, tuple[int, int]]:
    """Draw one word: shadow, stroked base text, clipped gradient fill, glow."""
    if glow <= .02:
        # Padding still depends on the blur radius even below the paint threshold.
        glow = 0 if font.size * .51 * glow <= 3 * shadow * 1.05 + shadow else glow
    key = (token, font, base_color, accent_top, accent_bottom, stroke_color, stroke, shadow, glow)
    prepared = cache.get(key) if cache is not None else None
    if prepared is None:
        prepared = _prepare_word(token, font, accent_top, stroke_color, stroke, shadow, glow)
        if cache is not None:
            # Budget the actual raster area, including alpha and coverage.
            size = prepared.foundation.width * prepared.foundation.height * 13
            budget = 32 * 1024 * 1024
            if size <= budget:
                used = cache.get("bytes", 0)
                if used + size > budget or len(cache) > 96:
                    cache.clear()
                    used = 0
                cache[key] = prepared
                cache["bytes"] = used + size
    foundation, core, glyph = prepared.foundation, prepared.coverage, prepared.glyph
    if not glyph or fill <= .002 or fill_alpha <= .004:
        if prepared.base is None:
            prepared.base = _paint_face(foundation, core, glyph, base_color, accent_top, accent_bottom, 0, 0)
        image = prepared.base.copy()
    elif fill_alpha >= 1:
        # The wipe reveals the same vertical gradient at every horizontal
        # position. Copying rendered columns preserves the original edge alpha.
        left, top, right, bottom = glyph
        boundary = left + max(1, round((right - left) * clamp(fill)))
        if prepared.filled is None:
            prepared.filled = _paint_face(foundation, core, glyph, base_color, accent_top, accent_bottom, 1, 1)
        if boundary >= right:
            image = prepared.filled.copy()
        else:
            if prepared.base is None:
                prepared.base = _paint_face(foundation, core, glyph, base_color, accent_top, accent_bottom, 0, 0)
            image = prepared.base.copy()
            image.paste(prepared.filled.crop((left, top, boundary, bottom)), (left, top))
    else:
        image = _paint_face(foundation, core, glyph, base_color, accent_top, accent_bottom, fill, fill_alpha)
    return image, prepared.text_w, prepared.text_h, (prepared.pad, prepared.pad)


def _paint_face(foundation, core, glyph, base_color, accent_top, accent_bottom, fill, fill_alpha):
    layer = foundation.copy()
    face = Image.new("RGB", layer.size, base_color)
    if glyph and fill > 0.002 and fill_alpha > 0.004:
        left, top, right, bottom = glyph
        width = max(1, round((right - left) * clamp(fill)))
        blend = clamp(fill_alpha)
        rows = np.linspace(accent_top, accent_bottom, bottom - top)
        colors = np.rint(np.asarray(base_color) * (1 - blend) + rows * blend).astype(np.uint8)
        gradient = Image.fromarray(colors[:, None, :]).resize((width, bottom - top))
        face.paste(gradient, (left, top))
    face.putalpha(core)
    layer.alpha_composite(face)
    return layer


def _prepare_word(token, font, accent_top, stroke_color, stroke, shadow, glow):
    measure = ImageDraw.Draw(Image.new("L", (8, 8)))
    bbox = measure.textbbox((0, 0), token, font=font, stroke_width=stroke)
    text_w = max(1, bbox[2] - bbox[0])
    text_h = max(1, bbox[3] - bbox[1])
    glow_blur = font.size * 0.17 * glow
    shadow_blur = shadow * 1.05
    pad = stroke + int(max(3 * glow_blur, 3 * shadow_blur + shadow)) + 6

    layer = Image.new("RGBA", (text_w + pad * 2, text_h + pad * 2), (0, 0, 0, 0))
    origin = (pad - bbox[0], pad - bbox[1])

    silhouette = Image.new("L", layer.size)
    ImageDraw.Draw(silhouette).text(origin, token, font=font, fill=255, stroke_width=stroke)
    core = Image.new("L", layer.size)
    ImageDraw.Draw(core).text(origin, token, font=font, fill=255)

    def composite_color(color, mask):
        painted = Image.new("RGBA", layer.size, color)
        painted.putalpha(mask)
        layer.alpha_composite(painted)

    if shadow > 0:
        shifted = Image.new("L", layer.size)
        shifted.paste(silhouette, (0, round(shadow * .75)))
        composite_color((0, 0, 0), shifted.filter(ImageFilter.GaussianBlur(shadow_blur)).point(lambda a: round(a * .72)))
    if glow > 0.02:
        composite_color(accent_top, silhouette.filter(ImageFilter.GaussianBlur(glow_blur)).point(lambda a: round(a * clamp(glow))))
    if stroke:
        composite_color(stroke_color, silhouette)
    return _GlyphPaint(layer, core, text_w, text_h, pad, core.getbbox())


@lru_cache(maxsize=4096)
def _token_width(token: str, font) -> float:
    # FreeType shaping is independent of animation and expensive at UHD.
    return font.getlength(token) if hasattr(font, "getlength") else ImageDraw.Draw(
        Image.new("L", (1, 1))).textlength(token, font=font)


def _render_kinetic(
    ctx: RenderContext,
    cue: dict[str, Any],
    t: float,
    style: dict[str, Any],
    spec: kinetic.Preset,
    fonts: dict[str, Any],
    max_width: int,
    center_y: int,
    beat: float,
) -> tuple[Image.Image, tuple[int, int]] | None:
    sprites = []
    words = kinetic.cue_words(cue)
    if not words:
        return None

    uppercase = bool(style.get("uppercase", True))
    strength = _motion_strength(style)
    base_color = hex_color(style.get("textColor"), (244, 221, 255))
    accent = hex_color(style.get("accentColor"), (225, 97, 255))
    accent2 = hex_color(style.get("accentColor2"), (186, 83, 255))
    stroke_color = hex_color(style.get("strokeColor"), (9, 8, 17))

    body_font = fonts["body"]
    lead_font = fonts["lead"]
    line_gap = int(scale_for_canvas(float(style.get("lineGap", 0) or 0), ctx.height, ctx.width))
    stroke = max(0, int(scale_for_canvas(float(style.get("strokeWidth", 3)), ctx.height, ctx.width)))
    shadow = max(0, int(scale_for_canvas(float(style.get("shadow", 7)), ctx.height, ctx.width)))

    # Same character budget as the browser, so both engines break lines alike.
    lines = kinetic.layout_lines(
        words, spec, kinetic.char_budget(style, ctx.project.get("canvas") or {}, spec)
    )

    focus_fonts: dict[int, Any] = {}

    def font_for(line_index: int):
        if spec.layout == "focus":
            word = lines[line_index][0]
            size = max(18, int(body_font.size * kinetic.focus_scale(word["text"])))
            if size not in focus_fonts:
                focus_fonts[size] = load_font(size, fonts["preset"], fonts["path"])
            return focus_fonts[size]
        if spec.layout == "stack" and line_index == 0 and len(lines) > 1:
            return lead_font
        return body_font

    def token_of(word: dict[str, Any]) -> str:
        return word["text"].upper() if uppercase else word["text"]

    def font_for_token(line_index: int, word: dict[str, Any]):
        base_font = font_for(line_index)
        return load_font_for_text(base_font.size, fonts["preset"], token_of(word), fonts["path"])

    # ---- layout pass: static geometry, so words never jitter horizontally ----
    placed: list[tuple[dict[str, Any], Any, int, int, bool]] = []
    line_boxes: list[tuple[float, int]] = []
    for line_index, line in enumerate(lines):
        font = font_for(line_index)
        gap = int(font.size * spec.word_gap)
        widths = [_token_width(token_of(word), font_for_token(line_index, word)) for word in line]
        total = sum(widths) + gap * max(0, len(line) - 1)
        line_boxes.append((total, int(font.size * spec.line_height)))

    if spec.layout == "focus":
        total_height = line_boxes[0][1] if line_boxes else 0
    else:
        total_height = sum(height for _, height in line_boxes) + line_gap * (len(line_boxes) - 1)
    y = center_y - total_height // 2

    for line_index, line in enumerate(lines):
        font = font_for(line_index)
        gap = int(font.size * spec.word_gap)
        total, line_height = line_boxes[line_index]
        line_y = center_y - line_height // 2 if spec.layout == "focus" else y
        x = (ctx.width - total) / 2
        for word in line:
            token = token_of(word)
            font = font_for_token(line_index, word)
            width = _token_width(token, font)
            lead = spec.layout == "stack" and line_index == 0 and len(lines) > 1
            placed.append((word, font, int(x), int(line_y + line_height * 0.5), lead))
            x += width + gap
        if spec.layout != "focus":
            y += line_height + line_gap

    # ---- draw pass ---------------------------------------------------------
    for word, font, word_x, word_center_y, lead in placed:
        state = kinetic.word_state(word, cue, t, spec, beat)
        fill = max(state.fill, 1.0) if lead else state.fill
        if not state.visible or state.opacity <= 0.004:
            continue

        scale = 1 + (state.scale - 1) * strength
        blur = state.blur * strength
        dx = state.dx * strength * font.size
        dy = state.dy * strength * font.size
        rotate = state.rotate * strength

        token = word["text"].upper() if uppercase else word["text"]
        image, text_w, text_h, pad = _word_image(
            token, font, base_color, accent, accent2, stroke_color,
            stroke, shadow, fill, state.fill_alpha, state.glow, ctx.glyph_cache,
        )

        if blur > 0.05:
            image = image.filter(ImageFilter.GaussianBlur(blur * ctx.height / 1080))
        if abs(rotate) > 0.05:
            image = image.rotate(rotate, resample=Image.Resampling.BICUBIC, expand=True)
        if abs(scale - 1) > 0.002:
            image = image.resize(
                (max(1, int(image.width * scale)), max(1, int(image.height * scale))),
                Image.Resampling.LANCZOS,
            )
        if state.opacity < 0.998:
            alpha = image.getchannel("A").point(lambda value: int(value * state.opacity))
            image.putalpha(alpha)

        # Anchor on the word's static centre so scaling grows outward evenly.
        anchor_x = word_x + text_w / 2
        dest_x = int(anchor_x - image.width / 2 + dx)
        dest_y = int(word_center_y - image.height / 2 + dy)
        sprites.append((image, (dest_x, dest_y)))
    return _composite_tiles(sprites, ctx.width, ctx.height)


def _composite_tiles(sprites, width, height):
    visible = []
    for image, (x, y) in sprites:
        left, top = max(x, 0), max(y, 0)
        right, bottom = min(x + image.width, width), min(y + image.height, height)
        if right > left and bottom > top:
            if (left, top, right, bottom) != (x, y, x + image.width, y + image.height):
                image = image.crop((left - x, top - y, right - x, bottom - y))
            visible.append((image, (left, top)))
    if not visible:
        return None
    if len(visible) == 1:
        return visible[0]
    left = min(x for _, (x, _) in visible)
    top = min(y for _, (_, y) in visible)
    right = max(x + image.width for image, (x, _) in visible)
    bottom = max(y + image.height for image, (_, y) in visible)
    tile = Image.new("RGBA", (right - left, bottom - top))
    for image, (x, y) in visible:
        tile.alpha_composite(image, (x - left, y - top))
    return tile, (left, top)


def render_text_tile(ctx: RenderContext, t: float) -> tuple[Image.Image, tuple[int, int]] | None:
    style = ctx.project.get("style") or {}
    timing = ctx.project.get("timing") or {}
    lyric_t = t - float(timing.get("offset", 0.0) or 0.0)

    spec = kinetic.resolved_preset(style)
    cues = kinetic.active_cues(ctx.cues, lyric_t, spec)
    if not cues:
        return None

    font_preset = style.get("fontPreset", "impact")
    font_path = Path(ctx.font_asset.path) if ctx.font_asset else None
    base_size = max(18, int(scale_for_canvas(float(style.get("fontSize", 160)), ctx.height, ctx.width)))
    if spec.layout == "focus":
        base_size = int(base_size * 1.34)
    if spec.id == "minimal":
        base_size = int(base_size * 0.5)
        font_preset = style.get("fontPreset", "modern")
    lead_size = max(16, int(base_size * float(style.get("topScale", 0.58))))

    fonts = {
        "body": load_font(base_size, font_preset, font_path),
        "lead": load_font(lead_size, font_preset, font_path),
        "preset": font_preset,
        "path": font_path,
    }
    max_width = int(ctx.width * float(style.get("maxWidth", 88)) / 100.0)
    center_y = int(ctx.height * float(style.get("positionY", 52)) / 100.0)

    beat = 0.0
    if style.get("beatReact", True):
        beat = kinetic.beat_pulse(
            lyric_t,
            float(timing.get("bpm", 0) or 0),
            float(timing.get("beatOffset", 0) or 0),
        )

    layers = []
    for cue in cues:
        rendered = _render_kinetic(
            ctx, cue, lyric_t, style, spec, fonts, max_width, center_y, beat
        )
        if rendered is None:
            continue
        layers.append(rendered)
    return _composite_tiles(layers, ctx.width, ctx.height)


def render_text_layer(ctx: RenderContext, t: float) -> Image.Image | None:
    rendered = render_text_tile(ctx, t)
    if rendered is None:
        return None
    image, position = rendered
    layer = Image.new("RGBA", (ctx.width, ctx.height))
    layer.alpha_composite(image, position)
    return layer
