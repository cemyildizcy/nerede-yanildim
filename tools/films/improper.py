from base import *  # noqa: F401,F403


class Improper(Film):
    def film(self):
        ax = axes([-1.6, 1.6, 0.5], [-1, 9, 2], 9.4, 6.2).move_to([0, 0.6, 0])
        f = lambda x: 1 / x ** 2  # noqa: E731
        cur = VGroup(ax.plot(f, x_range=[0.335, 1.6, 0.005], color=INK, stroke_width=6), ax.plot(f, x_range=[-1.6, -0.335, 0.005], color=INK, stroke_width=6))
        head = tex("integral_(-1)^1 1/x^2 dif x", 60).move_to([-4.0, 3.2, 0])
        self.play(FadeIn(ax), Write(head), run_time=0.8)
        self.play(Create(cur), run_time=1.0)
        bad = tex("[-1/x]_(-1)^1 = -2", 58, RED_PEN).move_to([3.9, 3.2, 0])
        c = self.caption("Formül -2 veriyor. Ama eğri hep yukarıda!", "The formula says -2. But the curve is always above!")
        self.play(Write(bad), run_time=0.8)
        self.wait(1.5)
        e = ValueTracker(0.75)

        def fill():
            a = e.get_value()
            return VGroup(*[ax.get_area(ax.plot(lambda x: min(f(x), 9), x_range=[*r, 0.01]), x_range=r, color=YELLOW_PEN, opacity=0.65) for r in ([a, 1], [-1, -a])])
        area = always_redraw(fill)
        num = always_redraw(lambda: tex(f"{2 / e.get_value() - 2:.1f}".replace(".", "," if LANG == "tr" else "."), 78, NAVY).move_to([4.2, 1.6, 0]))
        c = self.caption("Alanı 0'a doğru büyütelim…", "Let the area grow towards 0…", old=c)
        self.play(FadeIn(area), FadeIn(num), run_time=0.4)
        self.play(e.animate.set_value(0.02), run_time=3.2, rate_func=rate_functions.ease_out_cubic)
        self.wait(0.3)
        c = self.caption("Sonu yok: integral ıraksak.", "It never ends: the integral diverges.", RED_PEN, c)
        self.play(Create(Line(bad.get_corner(DL), bad.get_corner(UR), color=RED_PEN, stroke_width=6)), Create(DashedLine(ax.c2p(0, 0), ax.c2p(0, 9), color=RED_PEN, stroke_width=5)), run_time=0.8)
        self.wait(2.0)
