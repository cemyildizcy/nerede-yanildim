from base import *  # noqa: F401,F403


class Minus(Film):
    def film(self):
        u = 0.98
        x0 = -4.9
        cells = lambda n, y, c, start=0: VGroup(*[Square(u, stroke_color=PAPER, stroke_width=4, fill_color=c, fill_opacity=0.75).move_to([x0 + (start + i + 0.5) * u, y, 0]) for i in range(n)])  # noqa: E731
        head = tex("10 - (4 - 1)", 80).move_to([0, 3.5, 0])
        row = cells(10, 1.75, INK)
        self.play(Write(head), FadeIn(row, lag_ratio=0.05), run_time=1.1)
        c = self.caption("10'dan (4 - 1), yani 3 çıkacak.", "We take (4 - 1), which is 3, away from 10.")
        self.wait(1.2)
        c = self.caption("Önce 4 tane al…", "First take 4 away…", old=c)
        gone = VGroup(*row[6:])
        self.play(gone.animate.shift(DOWN * 2.1).set_fill(SOFT, 0.35), run_time=0.9)
        self.wait(0.5)
        c = self.caption("…1 fazla aldın. O 1 geri gelmeli: +1.", "…that was 1 too many. It comes back: +1.", old=c)
        back = gone[0]
        self.play(back.animate.shift(UP * 2.1).set_fill(YELLOW_PEN, 0.95), run_time=0.9)
        good = tex("10 - 4 + 1 = 7", 72).move_to([0, 2.72, 0])
        self.play(Write(good), run_time=0.7)
        self.wait(1.2)
        c = self.caption("10 - 4 - 1 dersen bir tane daha alırsın: 5.", "With 10 - 4 - 1 you take yet another one: 5.", RED_PEN, c)
        bad = tex("10 - 4 - 1 = 5", 66, RED_PEN).move_to([0, -1.75, 0])
        self.play(VGroup(back, row[5]).animate.set_stroke(RED_PEN, 6), Write(bad), run_time=0.9)
        self.play(Create(Line(bad.get_corner(DL) + LEFT * 0.1, bad.get_corner(UR) + RIGHT * 0.1, color=RED_PEN, stroke_width=6)), run_time=0.4)
        self.wait(1.2)
        c = self.caption("Eksi, parantezdeki her işareti değiştirir.", "The minus flips every sign in the bracket.", RED_PEN, c)
        self.wait(1.7)
