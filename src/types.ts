export type Point = {
  t: number;
  d: number;
  lat: number;
  lon: number;
  ele: number;
};

export type Run = {
  label: string;
  date: string;
  points: Point[];
};

export type MomentKind =
  | "start"
  | "lead_change"
  | "gap_grows"
  | "gap_shrinks"
  | "climb"
  | "split"
  | "finish";

export type Moment = {
  t: number;
  kind: MomentKind;
  gapS: number;
  gapM: number;
  facts: Record<string, number | string>;
};

export type Line = {
  t: number;
  text: string;
};

export type Race = {
  now: Run;
  past: Run;
  moments: Moment[];
  lines: Line[];
};
