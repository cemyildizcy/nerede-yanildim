// Mistakes that have an animated explanation in public/films.
export const FILMS: Record<string, string> = {
  square_of_sum: "square", lost_root: "lost", divided_by_zero: "lost", one_sign: "onesign", false_root: "false", chain_rule: "chain", product_rule: "product",
  minus_bracket: "minus", bounds_kept: "bounds", lhopital: "lhopital", row_slip: "rows", row_other: "rows", absolute_value: "absolute", constant: "constant", improper: "improper",
  norm_component: "speed", norm_no_root: "speed", norm_sum: "speed", not_unit: "unit", direction_unit: "unit", partial_constant: "hold", partial_other: "hold", lost_point: "lagrange", off_constraint: "lagrange",
  order_gcd: "clock", order_itself: "clock", order_least: "clock", coset: "cosets", list_cosets: "cosets", cancelled_mod: "cancel", composition: "compose",
};
export const filmOf = (kind: string | undefined): string | null => (kind ? FILMS[kind] ?? null : null);
