from base import *  # noqa: F401,F403


class Cancel(Film):
    def film(self):
        eq = tex("4 x equiv 8 quad (mod 12)", 72).move_to([0, 3.7, 0])
        self.play(Write(eq), run_time=0.7)
        xs = VGroup(*[tex(str(n), 50, NAVY).move_to([-5.0 + 0.9 * n, 2.1, 0]) for n in range(12)])
        ys = VGroup(*[tex(str(4 * n % 12), 50, SOFT).move_to([-5.0 + 0.9 * n, 0.2, 0]) for n in range(12)])
        names = VGroup(tex("x", 50), tex("4x", 50)).set_opacity(0)
        self.play(FadeIn(xs), FadeIn(names), run_time=0.6)
        c = self.caption("4 ile sadeleştir: x = 2. Doğru, ama tek çözüm mü?", "Cancel the 4: x = 2. True, but is it the only one?")
        ar = VGroup(*[Arrow([-5.0 + 0.9 * n, 1.75, 0], [-5.0 + 0.9 * n, 0.55, 0], buff=0, color=SOFT, stroke_width=4) for n in range(12)])
        self.play(GrowArrow(ar[2]), FadeIn(ys[2]), run_time=0.6)
        self.play(ys[2].animate.set_color(INK), Create(self.ring(xs[2], INK, 0.14)), run_time=0.5)
        self.wait(0.7)
        c = self.caption("Bütün x'leri dene: 4x, mod 12'de.", "Try every x: 4x, modulo 12.", old=c)
        rest = [n for n in range(12) if n != 2]
        self.play(LaggedStart(*[AnimationGroup(GrowArrow(ar[n]), FadeIn(ys[n])) for n in rest], lag_ratio=0.18), run_time=2.6)
        lost = [5, 8, 11]
        self.play(*[ys[n].animate.set_color(RED_PEN) for n in lost], *[ar[n].animate.set_color(RED_PEN) for n in lost], *[Create(self.ring(xs[n], RED_PEN, 0.14)) for n in lost], run_time=0.9)
        why = tex("gcd(4, 12) = 4 quad arrow.r.double quad x equiv 2 quad (mod 3)", 56, RED_PEN).move_to([0, -1.5, 0])
        self.play(Write(why), run_time=0.9)
        c = self.caption("Sadeleştirince mod da bölünür. Dört çözüm var.", "When you cancel, divide the modulus too. Four solutions.", RED_PEN, c)
        self.wait(2.2)
