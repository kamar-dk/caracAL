/** Pixel-space wall segment: [x1, y1, x2, y2, style]. */
export type MinimapLine = [number, number, number, number, string];

/** [x, y, style, label?, hp?] where hp is 0..1. */
export type MinimapMarker = [number, number, string, string?, number?];

export interface Minimap {
  name: string;
  lines: MinimapLine[];
  markers: MinimapMarker[];
  trail?: [number, number][];
  title: string;
  map: string;
  origin: [number, number];
  scale: number;
  width: number;
  height: number;
  vision: [number, number];
}
