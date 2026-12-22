"""Common look of the short films: squared paper, blue ink for what is true, red pen for the slip."""
import os

import numpy as np
from manim import *  # noqa: F401,F403

INK, RED_PEN, NAVY, SOFT, GRID, YELLOW_PEN, PAPER = "#1f3a9e", "#b80f28", "#14204a", "#4c5876", "#dbe6f2", "#f6b92b", "#ffffff"
LANG = os.environ.get("FILM_LANG", "tr")
FONT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.cache/films/PatrickHand.ttf"))

config.pixel_width, config.pixel_height = 960, 720
config.frame_rate = 30
config.frame_height = 9.0
config.frame_width = 12.0
config.background_color = PAPER


def say(tr, en, size=44, color=NAVY):
    with register_font(FONT):
        return Text(tr if LANG == "tr" else en, font="Patrick Hand", font_size=size, color=color)


def tex(src, size=60, color=INK):
    """Formula in Typst syntax."""
    return MathTypst(src, font_size=size, color=color)


class Film(Scene):
    def paper(self):
        lines = VGroup(*[Line([x, -4.5, 0], [x, 4.5, 0]) for x in np.arange(-6, 6.01, 0.5)], *[Line([-6, y, 0], [6, y, 0]) for y in np.arange(-4.5, 4.51, 0.5)])
        self.add(lines.set_stroke(GRID, 1.4))

    def construct(self):
        self.paper()
        self.film()
        self.wait(1.2)

    def caption(self, tr, en, color=NAVY, old=None, run=0.5):
        """One short line at the bottom; replaces the last one."""
        t = say(tr, en, 58, color).to_edge(DOWN, buff=0.34)
        if t.width > 11.2:
            t.scale_to_fit_width(11.2)
        back = BackgroundRectangle(t, color=PAPER, fill_opacity=0.92, buff=0.14)
        g = VGroup(back, t)
        self.play(*([FadeOut(old)] if old else []), FadeIn(g), run_time=run)
        return g

    def ring(self, m, color=RED_PEN, buff=0.18):
        return Ellipse(width=m.width + 2 * buff, height=m.height + 2 * buff, color=color, stroke_width=5).move_to(m)


def axes(x, y, w=7.0, h=5.0, **k):
    return Axes(x_range=x, y_range=y, x_length=w, y_length=h, tips=False, axis_config={"stroke_color": "#8494b3", "stroke_width": 2.5, "include_ticks": True, "tick_size": 0.06}, **k)
