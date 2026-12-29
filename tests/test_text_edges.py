import numpy as np
from PIL import Image
from phrasync.font_utils import load_font
from phrasync.render_typography import _word_image
from phrasync.render_typography import _composite_tiles


def test_tight_lyric_tiles_match_full_canvas_with_cropped_and_overlapping_words():
    sprites = [
        (Image.new("RGBA", (40, 25), (33, 161, 197, 181)), (-8, 3)),
        (Image.new("RGBA", (32, 24), (141, 54, 72, 152)), (17, -4)),
        (Image.new("RGBA", (3, 5), (21, 33, 77, 255)), (55, 60)),
    ]
    full = Image.new("RGBA", (45, 28))
    for image, position in sprites:
        full.alpha_composite(image, position)
    tight, position = _composite_tiles(sprites, *full.size)
    rebuilt = Image.new("RGBA", full.size)
    rebuilt.alpha_composite(tight, position)
    assert rebuilt.tobytes() == full.tobytes()


def test_repainting_a_cached_word_keeps_shadow_and_stroke_independent():
    font = load_font(75, "impact")
    cache = {}
    def paint(fill, alpha, glow, cache):
        return _word_image("TEST", font, (235, 239, 250), (255, 91, 23), (86, 20, 200),
                           (9, 3, 18), 3, 5, fill, alpha, glow, cache)[0]
    for fill, alpha, glow in [(0, 0, 0), (1, 1, 0), (.35, 1, 0), (.84, .33, .4), (.35, 1, 0)]:
        image = paint(fill, alpha, glow, cache)
        assert image.tobytes() == paint(fill, alpha, glow, None).tobytes()
        image.putalpha(0)  # Feedback from one frame must not change the cached painting.


def test_saturated_fill_and_wipe_use_the_same_antialiased_glyph_coverage():
    font = load_font(62, "impact")

    def render(fill, alpha):
        image, *_ = _word_image(
            "YOU", font, (245, 245, 245), (255, 0, 94), (30, 0, 230),
            (0, 0, 0), 0, 0, fill, alpha, 0,
        )
        return np.asarray(image)

    base = render(0, 0)
    full = render(1, 1)
    wipe = render(.45, .8)
    edge = (base[:, :, 3] > 0) & (base[:, :, 3] < 255)
    assert edge.sum() > 25
    assert np.array_equal(base[:, :, 3], full[:, :, 3])
    assert np.array_equal(base[:, :, 3], wipe[:, :, 3])
    # A fully painted edge carries the accent, with no residual white rim.
    assert (full[edge, 1] == 0).all()
    assert (full[edge, 2] >= 94).all()
