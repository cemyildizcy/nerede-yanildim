// The tree a line is parsed into. This is the only thing the engine ever sees:
// the student's raw text never leaves the parser.

export type Node =
  | { t: "num"; v: string }
  | { t: "sym"; n: string }
  | { t: "const"; n: "pi" | "e" | "inf" | "i" }
  | { t: "add"; a: Node[] }
  | { t: "mul"; a: Node[]; dot?: true }
  | { t: "neg"; a: Node }
  | { t: "div"; a: Node; b: Node }
  | { t: "pow"; a: Node; b: Node }
  | { t: "fn"; n: FnName; a: Node[] }
  | { t: "pm"; a: Node | null; b: Node; s: 1 | -1 }
  | { t: "diff"; a: Node; x: string | null; k: number }
  | { t: "prime"; n: string; k: number; x: string | null; at: Node | null }
  | { t: "call"; n: string; at: Node }
  | { t: "dvar"; n: string }
  | { t: "int"; a: Node; x: string; lo: Node | null; hi: Node | null }
  | { t: "bar"; a: Node; x: string | null; lo: Node; hi: Node }
  | { t: "lim"; a: Node; x: string; to: Node; dir: 1 | -1 | 0 }
  | { t: "mat"; r: Node[][]; aug: number | null }
  | { t: "set"; a: Node[] }
  | { t: "sum"; a: Node; x: string; lo: Node; hi: Node }
  | { t: "vec"; a: Node[] }
  | { t: "cross"; a: Node; b: Node }
  | { t: "partial"; n: string | null; a: Node | null; xs: string[]; at: Node | null }
  | { t: "grad"; a: Node; at: Node | null }
  | { t: "ddir"; u: Node; a: Node; at: Node | null }
  | { t: "lim2"; a: Node; xs: string[]; to: Node[] }
  | { t: "g"; k: GroupKind; a: Node[]; v?: string }
  | { t: "conv" }
  | { t: "dne" };

/** Everything that only lines about groups contain. */
export type GroupKind = "group" | "units" | "gen" | "set" | "paren" | "round" | "tworow" | "ord" | "phi" | "gcd" | "lcm" | "sgn" | "ker" | "im" | "size" | "index" | "times" | "mod" | "map" | "none" | "claim";

export const FUNCTIONS = [
  "sin", "cos", "tan", "cot", "sec", "csc",
  "arcsin", "arccos", "arctan", "arccot",
  "sinh", "cosh", "tanh",
  "ln", "log", "exp", "sqrt", "root", "abs", "det", "transpose", "fact",
] as const;
export type FnName = (typeof FUNCTIONS)[number];

export type RelOp = "=" | "!=" | "<" | ">" | "<=" | ">=";

/** a = b = c is { e: [a, b, c], o: ["=", "="] }; a bare expression has one e and no o. */
export type Rel = { e: Node[]; o: RelOp[] };

export type RowOp =
  | { k: "swap"; i: number; j: number }
  | { k: "set"; i: number; e: Node };

export type Statement = {
  /** what the line starts with: "=" continues a chain, "~" is row equivalence */
  lead: "=" | "~" | null;
  /** alternatives (veya), each a list of relations that hold together */
  or: Rel[][];
  empty: boolean;
  ops: RowOp[];
  /** what the line says it is: "tangent plane: ..." */
  label?: Label;
  /** one label for every alternative: "(1,1) local minimum, (0,0) saddle point" */
  labels?: Label[];
  /** what the problem asks for, when it says so */
  ask?: Label;
  /** everything that is asked for, when there is more than one thing */
  asks?: Label[];
  /** this reading only differs in how several ± signs go together */
  pm?: boolean;
};

export const LABELS = ["tangent_line", "normal_line", "tangent_plane", "normal_plane", "osculating_plane", "extrema", "critical", "length", "intersection", "saddle", "local_min", "local_max"] as const;
export type Label = (typeof LABELS)[number];
/** Which checker reads the lines: the usual one, Analysis III, or groups. */
export type Course = "space" | "group";

export type ParseErrorCode =
  | "empty" | "too_long" | "too_deep" | "too_big" | "bad_number"
  | "unknown_symbol" | "unknown_word" | "unexpected" | "unclosed"
  | "missing_dx" | "missing_operand" | "bad_matrix" | "unsupported";

export class ParseError extends Error {
  code: ParseErrorCode;
  pos: number;
  detail: string;
  constructor(code: ParseErrorCode, pos: number, detail = "") {
    super(code);
    this.code = code;
    this.pos = pos;
    this.detail = detail;
  }
}

export type ParsedLine =
  | { ok: true; stmt: Statement; alts: Statement[]; latex: string; course?: Course }
  | { ok: false; code: ParseErrorCode; pos: number; detail: string };

export const LIMITS = {
  lineLength: 400,
  lines: 30,
  tokens: 320,
  depth: 28,
  nodes: 420,
  digits: 15,
  exponent: 100,
  degree: 120,
  matrix: 6,
} as const;
