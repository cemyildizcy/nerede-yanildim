from base import *  # noqa: F401,F403


class Product(Film):
    def film(self):
        o = np.array([-4.6, -2.0, 0])
        f, g, df, dg = 4.3, 3.2, 0.95, 0.85
        q = lambda w, h, x, y, c, a=0.32: Rectangle(width=w, height=h, stroke_color=c, stroke_width=3, fill_color=c, fill_opacity=a).move_to(o + np.array([x + w / 2, y + h / 2, 0]))  # noqa: E731
        base = q(f, g, 0, 0, INK)
        lf, lg = tex("f", 66).next_to(base, DOWN, 0.15), tex("g", 66).next_to(base, LEFT, 0.18)
        self.play(Create(base), FadeIn(lf), FadeIn(lg), FadeIn(tex("f g", 74).move_to(base)), run_time=1.0)
        c = self.caption("Çarpım f·g bir dikdörtgenin alanıdır.", "The product f·g is the area of a rectangle.")
        self.wait(1.2)
        r, t = q(0.01, g, f, 0, YELLOW_PEN, 0.75), q(f, 0.01, 0, g, YELLOW_PEN, 0.75)
        c = self.caption("İkisi de biraz büyürse iki şerit eklenir.", "If both grow a little, two strips are added.", old=c)
        self.play(Transform(r, q(df, g, f, 0, YELLOW_PEN, 0.75)), Transform(t, q(f, dg, 0, g, YELLOW_PEN, 0.75)), run_time=1.5)
        a = tex("f' g", 60, NAVY).next_to(r, RIGHT, 0.25)
        b = tex("f g'", 60, NAVY).next_to(t, UP, 0.2)
        self.play(Write(a), Write(b), run_time=0.7)
        self.wait(1.2)
        corner = q(df, dg, f, g, RED_PEN, 0.8)
        lab = tex("f' g'", 60, RED_PEN).next_to(corner, UR, 0.05)
        c = self.caption("f'·g' yalnız şu küçücük köşe!", "f'·g' is only this tiny corner!", RED_PEN, c)
        self.play(FadeIn(corner, scale=0.4), Write(lab), run_time=0.8)
        self.wait(1.4)
        ans = VGroup(tex("(f g)'", 66), tex("= f' g + f g'", 66)).arrange(DOWN, aligned_edge=LEFT, buff=0.3).move_to([3.9, -1.0, 0])
        c = self.caption("Türev, iki şeridin toplamıdır.", "The derivative is the two strips together.", old=c)
        self.play(Write(ans), Indicate(r, color=YELLOW_PEN, scale_factor=1.04), Indicate(t, color=YELLOW_PEN, scale_factor=1.04), run_time=1.1)
        self.wait(1.7)
