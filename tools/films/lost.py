from base import *  # noqa: F401,F403


class Lost(Film):
    def film(self):
        ax = axes([-1.5, 4.5, 1], [-2, 13, 3], 8.6, 6.0).move_to([0.3, 0.55, 0])
        p = ax.plot(lambda x: x * x, x_range=[-1.4, 3.6], color=INK, stroke_width=6)
        q = ax.plot(lambda x: 3 * x, x_range=[-0.6, 4.2], color=NAVY, stroke_width=6)
        eq = tex("x^2 = 3 x", 70).move_to([-3.4, 3.5, 0])
        self.play(FadeIn(ax), Write(eq), run_time=0.8)
        self.play(Create(p), Create(q), run_time=1.3)
        d0, d3 = Dot(ax.c2p(0, 0), 0.15, color=INK), Dot(ax.c2p(3, 9), 0.15, color=INK)
        c = self.caption("Eğriler iki yerde kesişiyor: x = 0 ve x = 3.", "The curves meet twice: x = 0 and x = 3.")
        self.play(FadeIn(d0, scale=2), FadeIn(d3, scale=2), run_time=0.6)
        self.wait(1.3)
        eq2 = tex("x = 3", 70, RED_PEN).move_to(eq)
        p2 = ax.plot(lambda x: x, x_range=[-1.4, 4.4], color=INK, stroke_width=6)
        q2 = ax.plot(lambda x: 3 + 0 * x, x_range=[-1.4, 4.4], color=NAVY, stroke_width=6)
        c = self.caption("İki yanı x ile böl…", "Divide both sides by x…", old=c)
        self.play(Transform(p, p2), Transform(q, q2), FadeOut(d0), d3.animate.move_to(ax.c2p(3, 3)), ReplacementTransform(eq, eq2), run_time=1.8)
        self.wait(0.7)
        ghost = Circle(0.3, color=RED_PEN, stroke_width=6).move_to(ax.c2p(0, 0))
        c = self.caption("…ve x = 0 kesişimi yok oldu.", "…and the meeting point x = 0 is gone.", RED_PEN, c)
        self.play(Create(ghost), run_time=0.7)
        self.wait(1.5)
        c = self.caption("x sıfır olabilir. Bölme, çarpanlarına ayır.", "x can be zero. Don't divide, factor.", RED_PEN, c)
        self.wait(1.7)
