from base import *  # noqa: F401,F403


class Clock(Film):
    def film(self):
        o, r = np.array([-2.5, 0.6, 0]), 2.65
        at = lambda n, q=r: o + q * np.array([np.sin(TAU * n / 12), np.cos(TAU * n / 12), 0])  # noqa: E731
        dots = VGroup(*[Dot(at(n), 0.09, color=NAVY) for n in range(12)])
        nums = VGroup(*[tex(str(n), 46, NAVY).move_to(at(n, r + 0.48)) for n in range(12)])
        self.play(Create(Circle(radius=r, color=SOFT, stroke_width=3).move_to(o)), FadeIn(dots), FadeIn(nums), run_time=0.9)
        head = tex("ZZ_12", 72).move_to([3.4, 3.3, 0])
        self.play(FadeIn(head), run_time=0.3)
        c = self.caption("8 adım, 8 adım daha... Ne zaman 0'a döneriz?", "8 steps, then 8 more... When are we back at 0?")
        spots = [0, 8, 4, 0]
        sums = ["8", "8 + 8 = 16 equiv 4", "8 + 8 + 8 = 24 equiv 0"]
        rows = VGroup()
        for i in range(3):
            a = Arrow(at(spots[i]), at(spots[i + 1]), buff=0.14, color=INK if i < 2 else RED_PEN, stroke_width=9)
            t = tex(sums[i], 50, INK if i < 2 else RED_PEN).move_to([3.4, 1.9 - 0.95 * i, 0])
            rows.add(t)
            self.play(GrowArrow(a), FadeIn(t), run_time=1.0)
            self.wait(0.35)
        c = self.caption("Üçüncü adımda döndük: ord(8) = 3.", "Back after the third step: ord(8) = 3.", old=c)
        self.play(Create(Circle(0.42, color=RED_PEN, stroke_width=6).move_to(at(0))), run_time=0.6)
        self.wait(0.9)
        f = tex("12 / (gcd(12, 8)) = 12 / 4 = 3", 50, RED_PEN).move_to([3.4, -1.5, 0])
        self.play(Write(f), run_time=0.9)
        c = self.caption("4 bir ortak bölen, mertebe değil. 12'yi ona böl.", "4 is the common divisor, not the order. Divide 12 by it.", RED_PEN, c)
        self.wait(2.2)
