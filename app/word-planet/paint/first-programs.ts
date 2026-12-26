import { DIE_F, DIE_V } from "../die.ts";
import { ARROW_F, ARROW_V } from "./arrow.ts";
import { BALL_F, BALL_V, COVER_F, COVER_V } from "./cover-shaders.ts";
import { AIR, FLAT, MOON_F, MOON_V, SHAPE_F, SHAPE_V, WORD_F, WORD_V, WORLD } from "./shaders.ts";
import { SOFT_F, SOFT_V } from "./soft-shader.ts";
import { BIRDS_F, BIRDS_V, PLATE_F, PLATE_V, SHEET_F, SHEET_V } from "./veil/bird-shaders.ts";
import { NOISE_F, NOISE_V } from "./veil/shaders.ts";

/** What the first pictures are drawn with. They are built while everything else is on its way, or a slow phone stands still for each. */
export const FIRST_PROGRAMS = [
  [FLAT, AIR], [FLAT, WORLD], [WORD_V, WORD_F], [COVER_V, COVER_F], [BALL_V, BALL_F], [SHAPE_V, SHAPE_F], [MOON_V, MOON_F],
  [DIE_V, DIE_F], [ARROW_V, ARROW_F], [PLATE_V, PLATE_F], [BIRDS_V, BIRDS_F], [NOISE_V, NOISE_F], [SHEET_V, SHEET_F], [SOFT_V, SOFT_F],
] as const;
