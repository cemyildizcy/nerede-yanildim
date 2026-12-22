from base import *  # noqa: F401,F403


class Bounds(Film):
    def film(self):
        L = 2.05
        X = NumberLine([0, 4.6, 1], length=4.6 * L, color=INK, stroke_width=4, include_numbers=False).move_to([0, 1.7, 0])
        U = NumberLine([0, 4.6, 1], length=4.6 * L, color=NAVY, stroke_width=4, include_numbers=False).move_to([0, -1.35, 0])
        lx, lu = tex("x", 66).next_to(X, LEFT, 0.2).shift(UP * 0.05), tex("u", 66, NAVY).next_to(U, LEFT, 0.2)
        nums = VGroup(*[tex(str(i), 50).next_to(X.n2p(i), UP, 0.2) for i in range(5)], *[tex(str(i), 50, NAVY).next_to(U.n2p(i), DOWN, 0.2) for i in range(5)])
        head = tex("integral_0^2 2 x e^(x^2) dif x, quad u = x^2", 58).move_to([0, 3.45, 0])
        self.play(Write(head), FadeIn(X), FadeIn(U), FadeIn(lx), FadeIn(lu), FadeIn(nums), run_time=1.1)
        seg = Line(X.n2p(0), X.n2p(2), color=INK, stroke_width=16)
        c = self.caption("x, 0'dan 2'ye gidiyor.", "x runs from 0 to 2.")
        self.play(Create(seg), run_time=0.7)
        self.wait(0.6)
        t = ValueTracker(0)
        a = always_redraw(lambda: Dot(X.n2p(t.get_value()), 0.15, color=INK))
        b = always_redraw(lambda: Dot(U.n2p(t.get_value() ** 2), 0.15, color=RED_PEN))
        ln = always_redraw(lambda: Line(X.n2p(t.get_value()), U.n2p(t.get_value() ** 2), color=SOFT, stroke_width=3))
        tr = always_redraw(lambda: Line(U.n2p(0), U.n2p(max(t.get_value() ** 2, 0.001)), color=YELLOW_PEN, stroke_width=16))
        c = self.caption("Bu sırada u = x² nereye kadar gidiyor?", "How far does u = x² go meanwhile?", old=c)
        self.add(tr, ln, a, b)
        self.play(t.animate.set_value(2), run_time=3.0, rate_func=smooth)
        self.play(Create(Circle(0.42, color=RED_PEN, stroke_width=6).move_to(nums[9])), run_time=0.6)
        c = self.caption("4'e kadar! 2'de duran sınır eski sınır.", "All the way to 4! Stopping at 2 is the old bound.", RED_PEN, c)
        self.wait(1.7)
        res = VGroup(tex("integral_0^2 e^u dif u", 62, RED_PEN).move_to([-3.1, 0.12, 0]), tex("integral_0^4 e^u dif u", 62).move_to([4.3, 0.25, 0]))
        self.play(Write(res), run_time=0.9)
        self.play(Create(Line(res[0].get_corner(DL), res[0].get_corner(UR), color=RED_PEN, stroke_width=6)), run_time=0.4)
        self.wait(1.8)
