from base import *  # noqa: F401,F403

PENS = [INK, "#b80f28", "#0f7a55", "#b06a00"]


class Cosets(Film):
    def film(self):
        o, r = np.array([-2.7, 0.6, 0]), 2.55
        at = lambda n, q=r: o + q * np.array([np.sin(TAU * n / 12), np.cos(TAU * n / 12), 0])  # noqa: E731
        balls = [VGroup(Circle(0.36, color=SOFT, stroke_width=3, fill_color=PAPER, fill_opacity=1), tex(str(n), 42, NAVY)).move_to(at(n)) for n in range(12)]
        self.play(*[FadeIn(b) for b in balls], run_time=0.7)
        name = tex("H = {0, 4, 8}", 52, PENS[0]).move_to([3.3, 3.0, 0])

        def paint(k):
            return [balls[n][0].animate.set_fill(PENS[k], 0.25).set_stroke(PENS[k], 5) for n in range(12) if n % 4 == k]
        tri = Polygon(at(0), at(4), at(8), color=PENS[0], stroke_width=6)
        self.play(*paint(0), Create(tri), FadeIn(name), run_time=1.0)
        c = self.caption("H'nin her elemanına 1 ekle: üçgen bir adım döner.", "Add 1 to every element of H: the triangle turns one step.")
        old = tri
        for k, t in ((1, "1 + H = {1, 5, 9}"), (2, "2 + H = {2, 6, 10}"), (3, "3 + H = {3, 7, 11}")):
            new = old.copy().set_color(PENS[k])
            row = tex(t, 52, PENS[k]).move_to([3.3, 3.0 - 0.95 * k, 0])
            self.play(Rotate(new, -TAU / 12, about_point=o), *paint(k), FadeIn(row), run_time=1.3)
            old = new
        self.wait(0.6)
        c = self.caption("Hepsi 3 elemanlı, hiç kesişmiyor, birlikte 12 eder.", "Each has 3 elements, none overlap, together they make 12.", old=c)
        self.wait(1.4)
        f = tex("12 / 3 = 4", 66, RED_PEN).move_to([3.3, -1.4, 0])
        self.play(Write(f), run_time=0.6)
        c = self.caption("Tam 4 koset var. Eksik ya da fazla olamaz.", "There are exactly 4 cosets, no more and no fewer.", RED_PEN, c)
        self.wait(1.9)
