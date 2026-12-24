import { HALF } from "./motion.ts";

export type Point = readonly [x: number, y: number, z: number];

export interface View {
  lat: number;
  lon: number;
  /** Above the ground, in radii of the planet. */
  high: number;
}

/** Where the planet and everything on it is on the screen. The middle of the planet is 0, and its ground is at 1. */
export class Camera {
  view: View = { lat: 0, lon: 0, high: 2 };
  /** How far the planet hangs from the middle of the screen, in shares of its height and width. */
  down = 0;
  aside = 0;
  width = 1;
  height = 1;
  /** Of the planet that is there now. The whole one has 1, and that of what was found is smaller. */
  radius = 1;
  readonly matrix = new Float32Array(16);

  get eye(): Point {
    const { lat, lon, high } = this.view;
    const far = 1 + high;
    return [Math.cos(lat) * Math.sin(lon) * far, Math.sin(lat) * far, Math.cos(lat) * Math.cos(lon) * far];
  }

  /** Pixels for one radius, at the ground right below. */
  get scale(): number {
    return this.height / 2 / HALF / this.view.high;
  }

  /** The same at so many radii of the whole planet from its middle, right in front of us. */
  scaleAt(out: number): number {
    return this.height / 2 / HALF / Math.max(0.05, 1 + this.view.high - out);
  }

  /** Radius of the planet's edge on the screen, in pixels. It lies a little nearer than the middle. */
  get edge(): number {
    const far = 1 + this.view.high;
    const own = 1.004 * this.radius;
    return (this.height / 2 / HALF) * (own / Math.sqrt(far * far - own * own));
  }

  look(): void {
    const { lat, lon, high } = this.view;
    const [sa, ca, so, co] = [Math.sin(lat), Math.cos(lat), Math.sin(lon), Math.cos(lon)];
    const [right, up, back] = [[co, 0, -so], [-sa * so, ca, -sa * co], [ca * so, sa, ca * co]] as const;
    const [near, end] = [Math.max(0.02, high * 0.4), high + 3.5];
    const [a, b] = [-(end + near) / (end - near), (-2 * end * near) / (end - near)];
    const m = this.matrix;
    for (let c = 0; c < 3; c += 1) {
      m[c * 4] = (right[c]! / HALF) * (this.height / this.width) - this.aside * 2 * back[c]!;
      m[c * 4 + 1] = up[c]! / HALF + this.down * 2 * back[c]!;
      m[c * 4 + 2] = back[c]! * a;
      m[c * 4 + 3] = -back[c]!;
    }
    const far = 1 + high;
    m.set([this.aside * 2 * far, -this.down * 2 * far, -far * a + b, far], 12);
  }

  /** Where a place on the ground is, in pixels, and how much it faces us: 1 right below, 0 at the edge. */
  screen(place: Point, high = 0): { x: number; y: number; facing: number } {
    return this.spot(place, this.radius * (1 + high));
  }

  /** The same for something that is `r` away from the middle of the planet. */
  spot([x, y, z]: Point, r: number): { x: number; y: number; facing: number } {
    const m = this.matrix;
    const w = m[3]! * x * r + m[7]! * y * r + m[11]! * z * r + m[15]!;
    const [e0, e1, e2] = this.eye;
    const [d0, d1, d2] = [e0 - x * r, e1 - y * r, e2 - z * r];
    return {
      x: ((m[0]! * x * r + m[4]! * y * r + m[8]! * z * r + m[12]!) / w / 2 + 0.5) * this.width,
      y: (0.5 - (m[1]! * x * r + m[5]! * y * r + m[9]! * z * r + m[13]!) / w / 2) * this.height,
      facing: (x * d0 + y * d1 + z * d2) / Math.hypot(d0, d1, d2),
    };
  }

  /** The place on the ground below a pixel, or null for the sky. */
  ground(px: number, py: number): Point | null {
    const { lat, lon } = this.view;
    const [sa, ca, so, co] = [Math.sin(lat), Math.cos(lat), Math.sin(lon), Math.cos(lon)];
    const sx = ((px / this.width) * 2 - 1 - this.aside * 2) * HALF * (this.width / this.height);
    const sy = (1 - (py / this.height) * 2 + this.down * 2) * HALF;
    const d = [co * sx - sa * so * sy - ca * so, ca * sy - sa, -so * sx - sa * co * sy - ca * co] as const;
    const long = Math.hypot(...d);
    const [e0, e1, e2] = this.eye;
    const [d0, d1, d2] = [d[0] / long, d[1] / long, d[2] / long];
    const b = e0 * d0 + e1 * d1 + e2 * d2;
    const under = b * b - (e0 * e0 + e1 * e1 + e2 * e2 - 1.004 * this.radius ** 2);
    if (under < 0) return null;
    const s = -b - Math.sqrt(under);
    const [x, y, z] = [e0 + d0 * s, e1 + d1 * s, e2 + d2 * s];
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  }
}
