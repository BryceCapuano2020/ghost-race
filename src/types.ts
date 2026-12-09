export type Point = {
  t: number;
  d: number;
  lat: number;
  lon: number;
  ele: number;
  hr?: number;
};

export type Run = {
  year: number;
  points: Point[];
};

export type Gap = {
  d: number;
  s: number;
};

export type Race = {
  now: Run;
  past: Run;
  gaps: Gap[];
};
