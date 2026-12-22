from base import *  # noqa: F401,F403


class Partial(Film):
    def film(self):
        eq = tex("f(x, y) = x^2 y + y^3", 66).move_to([-1.6, 3.7, 0])
        ax = axes([0, 3, 1], [0, 14, 2], 6.2, 5.0).move_to([-2.2, 0.35, 0])
        self.play(Write(eq), FadeIn(ax), run_time=0.9)
        y = ValueTracker(1)
        curve = always_redraw(lambda: ax.plot(lambda x: x * x * y.get_value() + y.get_value() ** 3, x_range=[0, 2.4], color=INK, stroke_width=6))
        tag = always_redraw(lambda: tex(f"y = {y.get_value():.1f}", 54, SOFT).move_to([3.6, 2.4, 0]))
        self.add(curve, tag)
        c = self.caption("y'yi değiştirince bütün eğri yer değiştirir.", "Change y and the whole curve moves.")
        self.play(y.animate.set_value(1.6), run_time=1.3)
        self.play(y.animate.set_value(1.0), run_time=1.0)
        c = self.caption("x'e göre türevde y durur: artık bir sayıdır.", "For the derivative by x, y stands still: it is a number.", old=c)
        self.play(Circumscribe(tag, color=RED_PEN, stroke_width=6), run_time=1.0)
        p = Dot(ax.c2p(0.6, 1.36), 0.15, color=RED_PEN)
        self.play(FadeIn(p), run_time=0.3)
        self.play(MoveAlongPath(p, ax.plot(lambda x: x * x + 1, x_range=[0.6, 2.2])), run_time=1.6)
        a = tex("x^2 y arrow.r 2 x y", 60).move_to([3.5, 0.9, 0])
        b = tex("y^3 arrow.r 0", 60, RED_PEN).move_to([3.5, -0.3, 0])
        self.play(FadeIn(a), run_time=0.6)
        self.play(FadeIn(b), Create(self.ring(b)), run_time=0.8)
        c = self.caption("İçinde x olmayan terim sabittir: f_x = 2xy.", "A term without x is constant: f_x = 2xy.", RED_PEN, c)
        self.wait(2.2)
