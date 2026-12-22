from base import *  # noqa: F401,F403


class FalseRoot(Film):
    def film(self):
        ax = axes([-3, 5, 1], [-3, 4, 1], 8.4, 6.3).move_to([0.2, 0.55, 0])
        up = ax.plot(lambda x: np.sqrt(max(x + 2, 0)), x_range=[-2, 4.8, 0.01], color=INK, stroke_width=6)
        low = ax.plot(lambda x: -np.sqrt(max(x + 2, 0)), x_range=[-2, 4.8, 0.01], color=RED_PEN, stroke_width=6)
        li = ax.plot(lambda x: x, x_range=[-2.8, 3.8], color=NAVY, stroke_width=5)
        eq = tex("sqrt(x+2) = x", 66).move_to([-3.2, 3.7, 0])
        self.play(FadeIn(ax), Write(eq), run_time=0.8)
        self.play(Create(up), Create(li), run_time=1.2)
        c = self.caption("Kök eğrisi doğruyu tek yerde keser: x = 2.", "The root curve meets the line once: x = 2.")
        self.play(FadeIn(Dot(ax.c2p(2, 2), 0.17, color=INK), scale=2), run_time=0.6)
        self.wait(1.4)
        eq2 = tex("x + 2 = x^2", 66).move_to(eq)
        c = self.caption("Kare alınca eğrinin alt yarısı da gelir.", "Squaring brings in the lower half as well.", old=c)
        self.play(ReplacementTransform(eq, eq2), Create(low), run_time=1.6)
        self.wait(0.8)
        bad = Dot(ax.c2p(-1, -1), 0.17, color=RED_PEN)
        self.play(FadeIn(bad, scale=2), Create(Circle(0.36, color=RED_PEN, stroke_width=6).move_to(bad)), run_time=0.8)
        c = self.caption("x = -1 o yarıya ait. Sorunun çözümü değil!", "x = -1 lies on that half. Not a solution!", RED_PEN, c)
        self.wait(1.8)
        chk = tex("sqrt(-1+2) = 1 != -1", 56, RED_PEN).move_to([-2.6, 2.65, 0])
        self.play(Write(chk), run_time=0.9)
        self.wait(1.4)
