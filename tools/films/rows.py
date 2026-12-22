from base import *  # noqa: F401,F403


class Rows(Film):
    def film(self):
        ax = axes([-1, 5, 1], [-1, 5, 1], 6.3, 6.3).move_to([-2.5, 0.6, 0])
        ln = lambda a, b, r, col: Line(*self.ends(ax, a, b, r), color=col, stroke_width=6)  # noqa: E731
        m = lambda rows, col=INK: tex("mat(augment: #2, " + "; ".join(", ".join(map(str, r)) for r in rows) + ")", 60, col)  # noqa: E731
        l1, l2 = ln(1, 1, 4, INK), ln(2, 1, 5, NAVY)
        M = m([[1, 1, 4], [2, 1, 5]]).move_to([3.7, 2.7, 0])
        self.play(FadeIn(ax), Write(M), run_time=0.9)
        self.play(Create(l1), Create(l2), run_time=0.9)
        s = Dot(ax.c2p(1, 3), 0.17, color=INK)
        c = self.caption("Her satır bir doğru. Çözüm kesişimleri.", "Each row is a line. The solution is where they meet.")
        self.play(FadeIn(s, scale=2), run_time=0.5)
        self.wait(1.3)
        good = ln(0, -1, -3, NAVY)
        op = tex("R_2 - 2 R_1", 54, SOFT).move_to([3.7, 1.25, 0])
        G = m([[1, 1, 4], [0, -1, -3]]).move_to([3.7, -0.2, 0])
        c = self.caption("Doğru işlemde satır o noktanın çevresinde döner.", "A correct step turns the line around that point.", old=c)
        self.play(FadeIn(op), Transform(l2, good), Write(G), run_time=1.6)
        self.wait(1.2)
        bad = ln(0, -1, -1, RED_PEN)
        B = m([[1, 1, 4], [0, -1, -1]], RED_PEN).move_to(G)
        c = self.caption("Bir sayı kayarsa doğru noktayı kaçırır.", "One wrong number and the line misses the point.", RED_PEN, c)
        self.play(Transform(l2, bad), ReplacementTransform(G, B), run_time=1.3)
        w = Dot(ax.c2p(3, 1), 0.17, color=RED_PEN)
        self.play(FadeIn(w, scale=2), Create(Circle(0.36, color=RED_PEN, stroke_width=6).move_to(w)), run_time=0.7)
        c = self.caption("Çözüm değişti! Son sütunu da çıkarmayı unutma.", "The solution changed! Subtract the last column too.", RED_PEN, c)
        self.wait(2.0)

    @staticmethod
    def ends(ax, a, b, r):
        pts = []
        for x in (-1, 5):
            if b:
                y = (r - a * x) / b
                if -1 <= y <= 5:
                    pts.append((x, y))
        for y in (-1, 5):
            if a:
                x = (r - b * y) / a
                if -1 < x < 5:
                    pts.append((x, y))
        return ax.c2p(*pts[0]), ax.c2p(*pts[1])
