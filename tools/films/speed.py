from base import *  # noqa: F401,F403


class Speed(Film):
    def film(self):
        # a helix seen from the side, unrolled into a right triangle
        def at(t):
            return np.array([-3.4 + 1.6 * np.cos(t), -2.0 + 0.36 * t + 0.95 * np.sin(t), 0])
        eq = tex("r'(t) = (-sin t, cos t, 1)", 58).move_to([0.9, 3.75, 0])
        curve = ParametricFunction(at, t_range=[0, 12.2], color=INK, stroke_width=6)
        self.play(Write(eq), Create(curve), run_time=1.6)
        c = self.caption("Çember üzerinde hız 1. Yalnız bu mu?", "On the circle the speed is 1. Is that all?")
        a = np.array([1.0, -2.0, 0])
        across = Arrow(a, a + [3.6, 0, 0], buff=0, color=INK, stroke_width=9)
        one = tex("1", 62).next_to(across, DOWN, 0.18)
        self.play(GrowArrow(across), FadeIn(one), run_time=0.9)
        self.wait(1.1)
        c = self.caption("Eğri aynı anda yukarı da çıkıyor: bir 1 daha.", "The curve climbs at the same time: another 1.", old=c)
        up = Arrow(a + [3.6, 0, 0], a + [3.6, 3.6, 0], buff=0, color=RED_PEN, stroke_width=9)
        two = tex("1", 62, RED_PEN).next_to(up, RIGHT, 0.18)
        p = Dot(at(0), 0.15, color=RED_PEN)
        self.play(GrowArrow(up), FadeIn(two), MoveAlongPath(p, curve), run_time=1.8, rate_func=linear)
        real = Arrow(a, a + [3.6, 3.6, 0], buff=0, color=NAVY, stroke_width=11)
        root = tex("sqrt(1^2 + 1^2) = sqrt(2)", 52, NAVY).rotate(PI / 4).next_to(real.get_center(), UP + LEFT, 0.1)
        self.play(GrowArrow(real), FadeIn(root), run_time=1.0)
        c = self.caption("Bütün bileşenler sayılır: |r'(t)| = kök 2.", "Every component counts: |r'(t)| = root 2.", RED_PEN, c)
        self.wait(2.2)
