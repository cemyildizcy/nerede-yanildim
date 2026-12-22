from base import *  # noqa: F401,F403


class Constant(Film):
    def film(self):
        ax = axes([-2.6, 2.6, 1], [-3, 5, 1], 7.6, 6.2).move_to([-1.6, 0.6, 0])
        F = lambda c, col=INK, o=1.0: ax.plot(lambda x: x * x + c, x_range=[-min(2.5, np.sqrt(max(4.9 - c, 0.1))), min(2.5, np.sqrt(max(4.9 - c, 0.1)))], color=col, stroke_width=6, stroke_opacity=o)  # noqa: E731
        head = tex("integral 2 x dif x = x^2", 60).move_to([3.75, 3.4, 0])
        self.play(FadeIn(ax), Write(head), run_time=0.8)
        f = F(0)
        self.play(Create(f), run_time=0.9)
        t = lambda c, col: Line(ax.c2p(0.4, c + 1 - 1.2), ax.c2p(1.6, c + 1 + 1.2), color=col, stroke_width=6)  # noqa: E731
        t0 = t(0, RED_PEN)
        c = self.caption("x² fonksiyonunun türevi 2x. Doğru.", "The derivative of x² is 2x. True.")
        self.play(Create(t0), run_time=0.6)
        self.wait(1.0)
        copies = VGroup(*[F(k, INK, 0.75) for k in (-2, -1, 1, 2)])
        tans = VGroup(*[t(k, RED_PEN) for k in (-2, -1, 1, 2)])
        c = self.caption("Yukarı ya da aşağı kaydır: eğim hiç değişmez.", "Slide it up or down: the slope never changes.", old=c)
        self.play(TransformFromCopy(VGroup(f, f.copy(), f.copy(), f.copy()), copies), TransformFromCopy(VGroup(t0, t0.copy(), t0.copy(), t0.copy()), tans), run_time=1.8)
        self.wait(1.4)
        labs = VGroup(*[tex(s, 54) for s in ("x^2 + 2", "x^2 + 1", "x^2 - 1", "x^2 - 2")]).arrange(DOWN, buff=0.28).move_to([3.9, 1.0, 0])
        self.play(FadeIn(labs, lag_ratio=0.2), run_time=0.8)
        c = self.caption("Hepsinin türevi 2x. Cevap bir aile: + C", "All of them have derivative 2x. The answer is a family: + C", RED_PEN, c)
        end = VGroup(tex("x^2", 76), tex("+ C", 76, RED_PEN)).arrange(RIGHT, buff=0.22).move_to([3.9, -1.7, 0])
        self.play(Write(end), run_time=0.7)
        self.play(Create(self.ring(end[1], buff=0.2)), run_time=0.5)
        self.wait(1.8)
