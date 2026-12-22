from base import *  # noqa: F401,F403


class Absolute(Film):
    def film(self):
        ax = axes([-4, 4, 1], [-3, 3, 1], 9.6, 6.3).move_to([0, 0.6, 0])
        r = VGroup(ax.plot(lambda x: 1 / x, x_range=[0.34, 4], color=NAVY, stroke_width=5), ax.plot(lambda x: 1 / x, x_range=[-4, -0.34], color=NAVY, stroke_width=5))
        l = ax.plot(np.log, x_range=[0.055, 4, 0.01], color=INK, stroke_width=6)
        self.play(FadeIn(ax), run_time=0.5)
        self.play(Create(r), FadeIn(tex("1/x", 60, NAVY).move_to(ax.c2p(1.25, 2.1))), run_time=1.1)
        c = self.caption("1/x, sıfırın iki yanında da var.", "1/x exists on both sides of zero.")
        self.wait(1.2)
        lab = tex("ln x", 60).move_to(ax.c2p(3.5, 0.72))
        c = self.caption("ln x ise yalnız sağda.", "But ln x lives on the right only.", old=c)
        self.play(Create(l), Write(lab), run_time=1.1)
        hole = Rectangle(width=4.6, height=6.0, stroke_width=0, fill_color=RED_PEN, fill_opacity=0.13).move_to(ax.c2p(-2.05, 0))
        self.play(FadeIn(hole), run_time=0.5)
        word = say("burada ln x yok", "no ln x here", 54, RED_PEN).move_to(ax.c2p(-2.1, 1.7))
        self.play(Write(word), run_time=0.7)
        self.wait(1.3)
        m = ax.plot(lambda x: np.log(-x), x_range=[-4, -0.055, 0.01], color=RED_PEN, stroke_width=6)
        c = self.caption("Mutlak değer eksik yarıyı tamamlar: ln|x| + C", "The absolute value adds the missing half: ln|x| + C", RED_PEN, c)
        self.play(TransformFromCopy(l, m), FadeOut(hole), FadeOut(word), run_time=1.4)
        self.play(Write(tex("ln |x|", 60, RED_PEN).move_to(ax.c2p(-3.2, 2.1))), run_time=0.6)
        self.wait(1.8)
