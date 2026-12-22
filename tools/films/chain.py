from base import *  # noqa: F401,F403


class Chain(Film):
    def film(self):
        ax = axes([0, 2 * PI, PI / 2], [-1.5, 1.5, 1], 10.2, 2.5).move_to([0, 2.45, 0])
        bx = axes([0, 2 * PI, PI / 2], [-1.5, 1.5, 1], 10.2, 2.5).move_to([0, -0.75, 0])
        t = ValueTracker(0)
        f = always_redraw(lambda: ax.plot(np.sin, x_range=[0, max(t.get_value(), 0.01), 0.02], color=INK, stroke_width=6))
        g = always_redraw(lambda: bx.plot(lambda x: np.sin(3 * x), x_range=[0, max(t.get_value(), 0.01), 0.02], color=RED_PEN, stroke_width=6))
        la, lb = tex("sin x", 60).move_to([4.9, 3.75, 0]), tex("sin 3 x", 60, RED_PEN).move_to([4.75, 0.78, 0])
        self.play(FadeIn(ax), FadeIn(bx), Write(la), Write(lb), run_time=0.8)
        self.add(f, g)
        c = self.caption("Aynı sürede sin 3x üç kez dalgalanır.", "In the same time sin 3x makes three waves.")
        self.play(t.animate.set_value(2 * PI), run_time=2.6, rate_func=linear)
        self.wait(0.9)
        o, p = ax.c2p(0, 0), bx.c2p(0, 0)
        u = ax.c2p(1, 1) - o
        s1 = Line(o, o + u * 1.05, color=INK, stroke_width=8)
        v = bx.c2p(1, 3) - bx.c2p(0, 0)
        s3 = Line(p, p + v * 0.5, color=RED_PEN, stroke_width=8)
        c = self.caption("Başlangıçta eğim 1 yerine 3: üç kat dik.", "At the start the slope is 3, not 1: three times as steep.", old=c)
        n1, n3 = tex("1", 56).next_to(s1.get_end(), RIGHT, 0.15), tex("3", 56, RED_PEN).next_to(s3.get_end(), RIGHT, 0.2)
        self.play(Create(s1), Create(s3), FadeIn(n1), FadeIn(n3), run_time=1.0)
        self.wait(1.6)
        r = VGroup(tex("(sin 3 x)' = ", 62), tex("3", 66, RED_PEN), tex("cos 3 x", 62)).arrange(RIGHT, buff=0.18).move_to([0.3, 0.8, 0])
        back = BackgroundRectangle(r, color=PAPER, fill_opacity=0.94, buff=0.14)
        c = self.caption("Bu 3, içerideki 3x ifadesinin türevi.", "That 3 is the derivative of the 3x inside.", RED_PEN, c)
        self.play(FadeIn(back), Write(r), run_time=0.9)
        self.play(Create(self.ring(r[1], buff=0.16)), run_time=0.5)
        self.wait(1.8)
