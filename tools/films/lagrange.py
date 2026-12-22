from base import *  # noqa: F401,F403


class Lagrange(Film):
    def film(self):
        k, o = 1.0, np.array([-1.7, 0.6, 0])
        put = lambda x, y: o + np.array([k * x, k * y, 0])  # noqa: E731
        eq = VGroup(tex("f = x y", 58), tex("x^2 + y^2 = 8", 58, NAVY)).arrange(DOWN, 0.3).move_to([4.2, 2.9, 0])
        ring = Circle(radius=k * np.sqrt(8), color=NAVY, stroke_width=6).move_to(o)
        self.play(FadeIn(eq), Create(ring), run_time=1.0)

        def level(c, color=INK, width=4):
            g = VGroup()
            for s in (1, -1):
                lo, hi = abs(c) / 3.4, 3.4
                g.add(ParametricFunction(lambda x, s=s: put(s * x, s * c / x), t_range=[lo, hi], color=color, stroke_width=width))
            return g
        v = ValueTracker(0.8)
        now = always_redraw(lambda: level(v.get_value()))
        num = always_redraw(lambda: tex(f"x y = {v.get_value():.1f}", 54).move_to([4.2, 0.9, 0]))
        self.add(now, num)
        c = self.caption("Değeri büyüt: eğri çembere değene kadar kayar.", "Raise the value: the curve slides until it touches the circle.")
        self.play(v.animate.set_value(4), run_time=2.6)
        two = VGroup(*[Dot(put(s * 2, s * 2), 0.17, color=INK) for s in (1, -1)])
        self.play(FadeIn(two, scale=2), run_time=0.5)
        self.wait(0.6)
        c = self.caption("x = y dersen yalnız bu ikisini bulursun.", "With x = y you only find these two.", old=c)
        self.wait(1.2)
        other = level(-4, RED_PEN, 5)
        for q in other:
            pass
        neg = VGroup(*[ParametricFunction(lambda x, s=s: put(s * x, -s * 4 / x), t_range=[4 / 3.4, 3.4], color=RED_PEN, stroke_width=5) for s in (1, -1)])
        lost = VGroup(*[Dot(put(s * 2, -s * 2), 0.17, color=RED_PEN) for s in (1, -1)])
        self.play(Create(neg), run_time=1.0)
        self.play(FadeIn(lost, scale=2), *[Create(Circle(0.36, color=RED_PEN, stroke_width=6).move_to(d)) for d in lost], run_time=0.8)
        c = self.caption("y² = x² iki durum demek: y = x ve y = -x.", "y² = x² means two cases: y = x and y = -x.", RED_PEN, c)
        self.wait(2.3)
