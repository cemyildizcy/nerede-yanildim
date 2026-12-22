from base import *  # noqa: F401,F403


class Square2(Film):
    def film(self):
        a, b, u = 3.0, 1.6, 1.0
        o = np.array([-5.0, -2.35, 0])
        big = Square(a + b, color=INK, stroke_width=5).move_to(o + np.array([(a + b) / 2, (a + b) / 2, 0]))
        q = lambda w, h, x, y, c: Rectangle(width=w, height=h, stroke_width=0, fill_color=c, fill_opacity=0.32).move_to(o + np.array([x + w / 2, y + h / 2, 0]))  # noqa: E731
        A, B = q(a, a, 0, 0, INK), q(b, b, a, a, INK)
        C, D = q(b, a, a, 0, RED_PEN), q(a, b, 0, a, RED_PEN)
        la = tex("a").next_to(Line(o, o + RIGHT * a), DOWN, 0.15)
        lb = tex("b").next_to(Line(o + RIGHT * a, o + RIGHT * (a + b)), DOWN, 0.15)
        lc = tex("a").next_to(Line(o, o + UP * a), LEFT, 0.15)
        ld = tex("b").next_to(Line(o + UP * a, o + UP * (a + b)), LEFT, 0.15)
        head = tex("(a+b)^2", 78).move_to([3.2, 3.0, 0])
        self.play(Create(big), Write(head), run_time=1.1)
        self.play(*[FadeIn(m) for m in (la, lb, lc, ld)], run_time=0.5)
        c = self.caption("Bu karenin alanı (a+b)² eder.", "The area of this square is (a+b)².")
        self.wait(0.9)
        ta, tb = tex("a^2", 56).move_to(A), tex("b^2", 56).move_to(B)
        wrong = tex("a^2 + b^2", 74).move_to([3.2, 1.7, 0])
        self.play(FadeIn(A), FadeIn(B), Write(ta), Write(tb), Write(wrong), run_time=1.0)
        c = self.caption("a² ile b² karenin tamamını doldurmuyor.", "a² and b² don't fill the whole square.", old=c)
        self.wait(1.4)
        tc, td = tex("a b", 50, RED_PEN).move_to(C), tex("a b", 50, RED_PEN).move_to(D)
        self.play(FadeIn(C), FadeIn(D), run_time=0.6)
        self.play(Write(tc), Write(td), Indicate(C, color=RED_PEN, scale_factor=1.03), Indicate(D, color=RED_PEN, scale_factor=1.03), run_time=1.0)
        right = VGroup(tex("a^2 +", 70), tex("2 a b", 70, RED_PEN), tex("+ b^2", 70)).arrange(RIGHT, buff=0.26).move_to([3.2, 1.7, 0])
        c = self.caption("Unutulan iki dikdörtgen: 2ab.", "Two rectangles were forgotten: 2ab.", RED_PEN, c)
        self.play(ReplacementTransform(wrong, right), run_time=0.9)
        self.play(Create(self.ring(right[1])), run_time=0.6)
        self.wait(1.6)
