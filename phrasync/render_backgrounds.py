from __future__ import annotations

import math
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

from .render_utils import clamp, hex_color


ODYSSEY_THEMES = {
    "japan": {
        "sky": ((18, 10, 30), (58, 17, 64), (125, 31, 77)),
        "ground": (10, 6, 17), "accent": (255, 61, 110), "light": (255, 233, 201),
    },
    "italy": {
        "sky": ((15, 18, 36), (61, 36, 64), (197, 106, 62)),
        "ground": (11, 10, 18), "accent": (255, 183, 101), "light": (255, 234, 203),
    },
    "china": {
        "sky": ((18, 6, 26), (74, 15, 44), (184, 33, 60)),
        "ground": (10, 5, 16), "accent": (255, 45, 79), "light": (255, 240, 212),
    },
    "usa": {
        "sky": ((6, 10, 24), (19, 42, 74), (47, 111, 143)),
        "ground": (7, 9, 16), "accent": (77, 226, 255), "light": (232, 251, 255),
    },
}


class DynamicBackground:
    def __init__(self, width: int, height: int, style: dict[str, Any], visual: str):
        max_side = 640
        ratio = min(1.0, max_side / max(width, height))
        self.low_width = max(240, int(round(width * ratio)))
        self.low_height = max(240, int(round(height * ratio)))
        self.width = width
        self.height = height
        self.style = style
        self.visual = visual
        self.primary = np.array(hex_color(style.get("backgroundColor"), (8, 8, 18)), dtype=np.float32)
        self.accent = np.array(hex_color(style.get("accentColor"), (223, 92, 255)), dtype=np.float32)
        self.secondary = np.array(hex_color(style.get("secondaryColor"), (92, 215, 255)), dtype=np.float32)
        self.accent2 = np.array(hex_color(style.get("accentColor2"), (186, 83, 255)), dtype=np.float32)
        y, x = np.mgrid[0 : self.low_height, 0 : self.low_width]
        self.x = x.astype(np.float32) / max(1, self.low_width - 1)
        self.y = y.astype(np.float32) / max(1, self.low_height - 1)
        seed = int(style.get("sceneSeed") or 1337)
        self.seed_phase = (seed % 97) * .064
        def keyed(index: int) -> float:
            return (math.sin(index * 127.1 + seed) * 43758.5453) % 1
        self.particles = [(keyed(i*5+1), keyed(i*5+2), .5+keyed(i*5+3)*2.2,
                           .15+keyed(i*5+4)*.55, keyed(i*5+5)*math.tau) for i in range(84)]

    @staticmethod
    def _mix_color(a: tuple[int, int, int], b: tuple[int, int, int], amount: float) -> tuple[int, int, int]:
        amount = clamp(amount)
        return tuple(int(a[i] * (1 - amount) + b[i] * amount) for i in range(3))

    def _odyssey_frame(self, t: float, pulse: float) -> Image.Image:
        """CPU export counterpart for the browser's Odyssey scene.

        The browser uses WebGL for its richest preview. Export deliberately uses
        simple deterministic perspective geometry so the same project remains
        renderable on machines where headless WebGL is unavailable.
        """
        theme = ODYSSEY_THEMES.get(str(self.style.get("sceneKit", "japan")), ODYSSEY_THEMES["japan"])
        sky_top, sky_mid, sky_horizon = theme["sky"]
        daytime = str(self.style.get("daytime", "sunset"))
        season = str(self.style.get("season", "summer"))
        if daytime == "night":
            sky_top = self._mix_color(sky_top, (2, 4, 14), 0.58)
            sky_mid = self._mix_color(sky_mid, (8, 12, 30), 0.48)
        elif daytime == "day":
            sky_top = self._mix_color(sky_top, (64, 130, 188), 0.58)
            sky_mid = self._mix_color(sky_mid, (120, 174, 214), 0.42)
        elif daytime == "dawn":
            sky_horizon = self._mix_color(sky_horizon, (255, 151, 128), 0.45)
        if season == "winter":
            sky_mid = self._mix_color(sky_mid, (145, 176, 205), 0.22)
        elif season == "autumn":
            sky_horizon = self._mix_color(sky_horizon, (218, 89, 40), 0.25)

        w, h = self.low_width, self.low_height
        horizon = int(h * 0.50)
        arr = np.empty((h, w, 3), dtype=np.uint8)
        for y in range(horizon):
            p = y / max(1, horizon - 1)
            if p < 0.62:
                q = p / 0.62
                color = self._mix_color(sky_top, sky_mid, q)
            else:
                q = (p - 0.62) / 0.38
                color = self._mix_color(sky_mid, sky_horizon, q)
            arr[y, :, :] = color
        for y in range(horizon, h):
            p = (y - horizon) / max(1, h - horizon - 1)
            arr[y, :, :] = self._mix_color(theme["ground"], theme["accent"], 0.05 + p * 0.22)
        image = Image.fromarray(arr, "RGB")
        draw = ImageDraw.Draw(image, "RGBA")

        accent = theme["accent"]
        light = theme["light"]
        # Stable stars and a celestial body.
        if daytime in {"night", "sunset"}:
            rng = np.random.default_rng(9001)
            for x, y, radius, alpha in zip(rng.random(70), rng.random(70), rng.random(70), rng.random(70)):
                r = 1 + int(radius * 1.4)
                draw.ellipse((x * w, y * horizon * 0.9, x * w + r, y * horizon * 0.9 + r), fill=(*light, int(45 + alpha * 130)))
        body_x = 0.74 if self.style.get("sceneKit", "japan") in {"japan", "usa"} else 0.25
        body_r = max(8, int(h * 0.055))
        body_y = int(horizon * 0.30)
        draw.ellipse((body_x * w - body_r, body_y - body_r, body_x * w + body_r, body_y + body_r), fill=(*light, 225))

        # Moving perspective floor. The quadratic spacing is the same visual
        # cue used by the browser corridor and remains continuous at loop points.
        speed = 9 * float(self.style.get("sceneSpeed", 1) or 1)
        direction = str(self.style.get("sceneDirection", "forward"))
        sway = math.sin(t * 0.24) * (0.06 if direction == "drift" else 0.1 if direction == "bank" else 0)
        vanishing_x = w * (0.5 - sway)
        phase = (t * speed * 0.018) % 1
        for lane in range(-7, 8):
            bottom_x = vanishing_x + lane * w / 7
            draw.line((vanishing_x, horizon, bottom_x, h), fill=(*accent, 75), width=max(1, w // 700))
        for row in range(22):
            z = (row + phase) / 22
            y = horizon + int((z * z) * (h - horizon))
            draw.line((0, y, w, y), fill=(*accent, int(30 + z * 120)), width=max(1, h // 700))

        density = max(0.25, float(self.style.get("sceneDensity", 1) or 1))
        seed = int(self.style.get("sceneSeed", 1337) or 1337)
        travel = t * speed
        # Silhouetted roadside structures, deterministic by world slot.
        first_slot = int(math.floor(travel / 7))
        for slot in range(first_slot + 18, first_slot - 1, -1):
            local_z = slot * 7 - travel + 2
            if local_z <= 1 or local_z > 132:
                continue
            rng = np.random.default_rng((slot * 2654435761 + seed) & 0xFFFFFFFF)
            if rng.random() > min(0.95, 0.42 + density * 0.34):
                continue
            side = -1 if rng.random() < 0.5 else 1
            depth = clamp(1 - local_z / 132)
            scale = (h * 0.72) / local_z * (0.65 + rng.random() * 1.25)
            x = vanishing_x + side * (w * 0.06 + w * 0.46 * depth)
            base_y = horizon + (depth ** 1.8) * (h - horizon)
            prop_w = max(1, scale * (0.9 + rng.random() * 1.4))
            prop_h = max(2, scale * (2.0 + rng.random() * 2.8))
            fog = 0.25 + depth * 0.75
            structure = self._mix_color(sky_mid, accent, 0.18 + 0.45 * depth)
            alpha = int(210 * fog)
            if rng.random() < 0.45:
                draw.rectangle((x - prop_w / 2, base_y - prop_h, x + prop_w / 2, base_y), fill=(*structure, alpha))
                draw.rectangle((x - prop_w * 0.7, base_y - prop_h, x + prop_w * 0.7, base_y - prop_h * 0.88), fill=(*accent, alpha))
            else:
                draw.polygon(((x, base_y - prop_h), (x - prop_w, base_y), (x + prop_w, base_y)), fill=(*structure, alpha))
            if rng.random() < 0.55:
                r = max(1, prop_w * (0.12 + pulse * 0.05))
                draw.ellipse((x - r, base_y - prop_h * 0.65 - r, x + r, base_y - prop_h * 0.65 + r), fill=(*light, alpha))

        weather = str(self.style.get("weather", "clear"))
        rng = np.random.default_rng(int(t * 30) + seed)
        if weather in {"rain", "storm"}:
            for _ in range(100 if weather == "storm" else 65):
                x, y = rng.random() * w, rng.random() * h
                draw.line((x, y, x - w * 0.009, y + h * 0.035), fill=(180, 220, 255, 80), width=1)
        elif weather == "snow":
            for _ in range(75):
                x, y = rng.random() * w, rng.random() * h
                r = 1 + rng.random() * 2
                draw.ellipse((x - r, y - r, x + r, y + r), fill=(245, 250, 255, 135))
        elif weather == "fog":
            fog = Image.new("RGBA", (w, h), (185, 195, 215, 0))
            fog.putalpha(Image.new("L", (w, h), 54))
            image = Image.alpha_composite(image.convert("RGBA"), fog).convert("RGB")

        # Edge vignette for lyric readability.
        vignette = np.ones((h, w), dtype=np.float32)
        yy, xx = np.mgrid[0:h, 0:w]
        radial = ((xx / max(1, w) - 0.5) ** 2 + (yy / max(1, h) - 0.5) ** 2)
        vignette = np.clip(1 - radial * 1.25, 0.48, 1.0)
        pixels = np.asarray(image, dtype=np.float32) * vignette[..., None]
        return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8), "RGB")

    def _aurora_array(self, t: float, intensity: float, pulse: float = 0.0) -> np.ndarray:
        base = np.zeros((self.low_height, self.low_width, 3), dtype=np.float32)
        base[:] = self.primary
        # The beat swells the blobs, which is what makes the field feel scored
        # to the track rather than idly drifting.
        swell = 1.0 + 0.13 * pulse
        centers = [
            (.18+.13*math.sin(t*.31), .24+.17*math.cos(t*.23), self.accent, .95),
            (.79+.12*math.cos(t*.27), .40+.15*math.sin(t*.18), self.secondary, .82),
            (.48+.19*math.sin(t*.16), .84+.09*math.cos(t*.29), self.accent2, .72),
            (.62+.16*math.cos(t*.21), .16+.11*math.sin(t*.25), self.secondary, .58),
        ]
        side=max(self.width,self.height)
        for cx,cy,color,strength in centers:
            distance=np.hypot((self.x-cx)*(self.width/side),(self.y-cy)*(self.height/side))/((.40+intensity*.16)*swell)
            falloff=np.maximum(0,np.maximum(1.-1.2*distance,.34*(1.-distance)/.45))
            alpha=min(.60,(.15+intensity*.26)*strength*(1.+.18*pulse))
            base+=(255-base)*(color/255)*(alpha*falloff[...,None])
        inner=min(self.width,self.height)*.22
        radial=np.hypot((self.x-.5)*self.width,(self.y-.5)*self.height)
        base *= 1.-.46*np.clip((radial-inner)/(side*.78-inner),0,1)[...,None]
        return np.clip(base, 0, 255).astype(np.uint8)

    def _curtains(self, image: Image.Image, t: float) -> None:
        draw = ImageDraw.Draw(image, "RGBA")
        for band, color in enumerate([self.accent, self.secondary, self.accent2]):
            top, bottom = [], []
            for i in range(65):
                x = i / 64
                bend = x*6.4 + self.seed_phase + band*.68 + t*.16
                edge = .235 + .060*band + .105*math.sin(bend) + .031*math.sin(bend*2.7-t*.19)
                length = .055 + .070*(.5+.5*math.cos(bend*1.6+band))
                top.append((x*self.low_width, (edge-length)*self.low_height))
                bottom.append((x*self.low_width, edge*self.low_height))
            rgb = tuple(int(v) for v in color)
            draw.polygon(bottom+top[::-1], fill=(*rgb, 22))
            draw.line(bottom, fill=(*rgb, 84), width=max(1, round(self.low_height*.0025)))

    def render(
        self, t: float, amplitude: float, frame_index: int, pulse: float = 0.0,
        spectrum: list[float] | None = None,
    ) -> Image.Image:
        intensity = float(self.style.get("visualIntensity", 0.9))
        pulse = max(pulse, amplitude * 0.8)
        if self.visual in {"scene", "scene3d"}:
            image = self._odyssey_frame(t, pulse)
        elif self.visual == "particles":
            arr = self._aurora_array(t, intensity, pulse)
            image = Image.fromarray(arr, "RGB")
            draw = ImageDraw.Draw(image, "RGBA")
            for px, py, radius, speed, phase in self.particles:
                x = ((px+t*.041*speed*(.35+intensity)) % 1)*self.low_width
                y = ((py-t*.021*speed+math.sin(t*.38+phase)*.012) % 1)*self.low_height
                r = min(self.low_width,self.low_height)/540*radius*(.65+.35*math.sin(t*1.2+phase))*(1+amplitude+pulse*.5)
                rgb = tuple(int(v) for v in (self.accent if speed>.48 else self.secondary))
                if speed>.48:
                    draw.line((x-r*4,y+r*1.3,x,y),fill=(*rgb,72),width=max(1,round(r*.7)))
                color = (*rgb, round(255*min(.96,.30+amplitude*.55+pulse*.16)))
                draw.ellipse((x - r, y - r, x + r, y + r), fill=color)
        elif self.visual == "grid":
            image = Image.new("RGB",(self.low_width,self.low_height),tuple(int(v) for v in self.primary))
            draw = ImageDraw.Draw(image, "RGBA")
            horizon = int(self.low_height * 0.58)
            for ridge in range(2):
                points = [(0,horizon)]
                for i in range(81):
                    x = i/80
                    theta = x*(9+ridge*3)+self.seed_phase+t*(.030+ridge*.015)
                    peak = .035+.09*abs(math.sin(theta)+.31*math.sin(theta*3.1))
                    points.append((x*self.low_width,horizon-self.low_height*peak*(1-.38*ridge)))
                draw.polygon([*points,(self.low_width,horizon)],fill=(*map(int,self.secondary),26 if ridge else 18))
            color = tuple(int(v) for v in self.accent) + (int(min(255, 110 + pulse * 80)),)
            center = self.low_width / 2
            for i in range(-14, 15):
                bottom_x = center + i * self.low_width / 13
                draw.line((center, horizon, bottom_x, self.low_height), fill=color, width=1)
            phase = (t * 0.6) % 1.0
            for row in range(20):
                z = (row + phase) / 20
                y = horizon + int((z**2) * (self.low_height - horizon))
                alpha = int(color[3]*(.26+z*.62))
                draw.line((0, y, self.low_width, y), fill=(*color[:3], alpha), width=1)
            glow_rows=max(2,round(self.low_height*.18))
            for row in range(glow_rows):
                y=round(horizon-self.low_height*.08)+row
                alpha=round(136*(1-abs(2*row/(glow_rows-1)-1)))
                draw.line((0,y,self.low_width,y),fill=(*color[:3],alpha))
        else:
            arr = self._aurora_array(t, intensity, pulse)
            image = Image.fromarray(arr, "RGB")
            if self.visual == "aurora":
                self._curtains(image,t)
            if self.visual == "equalizer":
                draw = ImageDraw.Draw(image, "RGBA")
                bars = 40
                gap = self.low_width * .004
                bar_width = max(2, (self.low_width*.78 - gap * (bars - 1)) / bars)
                total_width = bars * bar_width + (bars - 1) * gap
                x0 = (self.low_width - total_width) // 2
                base_y = int(self.low_height * 0.91)
                for index in range(bars):
                    freq=spectrum[min(len(spectrum)-1,3+index*2)] if spectrum else .15+.12*abs(math.sin(index*.67+t*3))
                    value=max(.05,freq*(.62+intensity*.95)*(1+pulse*.22))
                    height = int((self.low_height * 0.34) * value)
                    alpha = min(255,int(110 + value * 145))
                    color = tuple(int(v) for v in (self.accent * (0.6 + 0.4 * index / bars))) + (alpha,)
                    x = x0 + index * (bar_width + gap)
                    draw.rounded_rectangle((x, base_y - height, x + bar_width, base_y), radius=bar_width // 2, fill=color)
                    peak_y=base_y-height-self.low_height*.009
                    draw.rectangle((x,peak_y,x+bar_width,peak_y+max(1,self.low_height*.002)),fill=(*map(int,self.accent),172))
                    reflection_y=base_y+self.low_height*.006
                    draw.rectangle((x,reflection_y,x+bar_width,reflection_y+min(self.low_height*.052,height*.20)),fill=(*map(int,self.accent2),33))

        # Low-cost film grain at the generator resolution.
        grain_amount = float(self.style.get("grain", 0.14))
        if grain_amount > 0:
            rng = np.random.default_rng(frame_index + 113)
            noise = rng.normal(128, 26, (self.low_height, self.low_width)).clip(0, 255).astype(np.uint8)
            noise_image = Image.fromarray(noise, "L").convert("RGB")
            image = Image.blend(image, noise_image, clamp(grain_amount * 0.18, 0, 0.12))
        if image.size != (self.width, self.height):
            image = image.resize((self.width, self.height), Image.Resampling.BILINEAR)
        return image
