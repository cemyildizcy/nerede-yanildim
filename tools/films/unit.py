from base import *  # noqa: F401,F403


class Unit(Film):
    def film(self):
        k, o = 0.95, np.array([-2.6, -2.0, 0])
        ring = Circle(radius=k, color=SOFT, stroke_width=4).move_to(o)
        self.play(Create(ring), run_time=0.5)
        v = Arrow(o, o + [3 * k, 4 * k, 0], buff=0, color=INK, stroke_width=9)
        name = tex("r' = (3, 4)", 60).next_to(v.get_end(), RIGHT, 0.25)
        c = self.caption("Bu vektör teğet yönünde ama boyu 5.", "This vector points along the tangent, but its length is 5.")
        self.play(GrowArrow(v), FadeIn(name), run_time=1.0)
        marks = VGroup(*[Dot(o + [3 * k * i / 5, 4 * k * i / 5, 0], 0.09, color=NAVY) for i in range(1, 6)])
        self.play(LaggedStart(*[FadeIn(m, scale=2) for m in marks], lag_ratio=0.2), run_time=1.2)
        self.wait(0.8)
        c = self.caption("T birim vektördür: ucu bu çemberin üstünde olmalı.", "T is a unit vector: its tip belongs on this circle.", old=c)
        t = Arrow(o, o + [0.6 * k, 0.8 * k, 0], buff=0, color=RED_PEN, stroke_width=11, max_tip_length_to_length_ratio=0.4)
        self.play(ring.animate.set_color(RED_PEN).set_stroke(width=7), FadeOut(marks), run_time=0.6)
        self.play(Transform(v, t), run_time=1.4)
        eq = tex("T = r' / (|r'|) = (3/5, 4/5)", 66, RED_PEN).move_to([1.9, -0.4, 0])
        self.play(Write(eq), run_time=0.9)
        c = self.caption("Kendi boyuna böl. Yön aynı kalır, boy 1 olur.", "Divide by its own length. Same direction, length 1.", RED_PEN, c)
        self.wait(2.2)
