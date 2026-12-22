from base import *  # noqa: F401,F403


class OneSign(Film):
    def film(self):
        ax = axes([-3, 3, 1], [-0.5, 7, 1], 8.0, 6.0).move_to([1.3, 0.55, 0])
        p = ax.plot(lambda x: x * x, x_range=[-2.6, 2.6], color=INK, stroke_width=6)
        h = ax.plot(lambda x: 4 + 0 * x, x_range=[-3, 3], color=NAVY, stroke_width=5)
        eq = tex("x^2 = 4", 74).move_to([-4.5, 3.5, 0])
        self.play(FadeIn(ax), Write(eq), run_time=0.8)
        self.play(Create(p), Create(h), run_time=1.2)
        r = Dot(ax.c2p(2, 4), 0.17, color=INK)
        lr = tex("2", 60).next_to(ax.c2p(2, 0), DOWN, 0.2)
        c = self.caption("Kök al: x = 2. Bu doğru bir çözüm.", "Take the root: x = 2. That is a solution.")
        self.play(FadeIn(r, scale=2), Create(DashedLine(ax.c2p(2, 4), ax.c2p(2, 0), color=INK)), FadeIn(lr), run_time=0.9)
        self.wait(1.1)
        m = Dot(ax.c2p(2, 4), 0.17, color=RED_PEN)
        c = self.caption("Ama eğri sola doğru da 4'e çıkıyor.", "But the curve climbs to 4 on the left too.", old=c)
        self.play(MoveAlongPath(m, ax.plot(lambda x: x * x, x_range=[2, -2, -0.02])), run_time=2.0, rate_func=smooth)
        ll = tex("-2", 60, RED_PEN).next_to(ax.c2p(-2, 0), DOWN, 0.2)
        self.play(Create(DashedLine(ax.c2p(-2, 4), ax.c2p(-2, 0), color=RED_PEN)), FadeIn(ll), Create(Circle(0.34, color=RED_PEN, stroke_width=6).move_to(ax.c2p(-2, 4))), run_time=0.8)
        c = self.caption("Kaybolan kök: x = -2. Doğrusu x = ±2.", "The lost root: x = -2. So x = ±2.", RED_PEN, c)
        self.wait(2.0)
