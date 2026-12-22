from base import *  # noqa: F401,F403


class Compose(Film):
    def film(self):
        eq = tex("(1 space 2 space 3)(2 space 4)", 78).move_to([0, 3.6, 0])
        self.play(Write(eq), run_time=0.7)
        c = self.caption("Önce sağdaki döngü çalışır, sonra soldaki.", "The right-hand cycle works first, then the left one.")
        cols = [4.2, 0.0, -4.2]
        ys = [1.9, 0.7, -0.5, -1.7]
        dots = [[VGroup(Circle(0.37, color=NAVY, stroke_width=4, fill_color=PAPER, fill_opacity=1), tex(str(i + 1), 44, NAVY)).move_to([x, y, 0]) for i, y in enumerate(ys)] for x in cols]
        self.play(*[FadeIn(d) for col in dots for d in col], run_time=0.6)
        right, left = [0, 3, 2, 1], [1, 2, 0, 3]
        link = lambda k, i, j, color, w: Arrow([cols[k], ys[i], 0], [cols[k + 1], ys[j], 0], buff=0.42, color=color, stroke_width=w, max_tip_length_to_length_ratio=0.08)  # noqa: E731
        a = VGroup(*[link(0, i, j, "#8494b3", 5) for i, j in enumerate(right)])
        b = VGroup(*[link(1, i, j, "#8494b3", 5) for i, j in enumerate(left)])
        ta, tb = tex("(2 space 4)", 52).move_to([2.1, 2.75, 0]), tex("(1 space 2 space 3)", 52).move_to([-2.1, 2.75, 0])
        self.play(FadeIn(ta), LaggedStart(*[GrowArrow(q) for q in a], lag_ratio=0.15), run_time=1.0)
        self.play(FadeIn(tb), LaggedStart(*[GrowArrow(q) for q in b], lag_ratio=0.15), run_time=1.0)
        c = self.caption("1'i izle: 1'de kalır, sonra 2'ye gider.", "Follow 1: it stays at 1, then goes to 2.", old=c)
        self.play(GrowArrow(link(0, 0, 0, RED_PEN, 10)), run_time=0.8)
        self.play(GrowArrow(link(1, 0, 1, RED_PEN, 10)), run_time=0.8)
        self.wait(0.9)
        c = self.caption("Sonra 2: önce 4'e, orada kalır.", "Then 2: it goes to 4 and stays there.", old=c)
        self.play(GrowArrow(link(0, 1, 3, INK, 10)), run_time=0.8)
        self.play(GrowArrow(link(1, 3, 3, INK, 10)), run_time=0.8)
        self.wait(0.5)
        c = self.caption("1, 2, 4, 3 ve yine 1: sonuç (1 2 4 3).", "1, 2, 4, 3 and back to 1: the result is (1 2 4 3).", RED_PEN, c)
        self.wait(2.3)
