// The shape of the road. No imports, so the rules and the bot can read it in plain Node as well as the view.

/** Metres of road, and half its width. */
export const LENGTH = 3000, HALF = 3.6;
/** Middle of the road after s metres. The road runs along -Z. */
export const roadX = (s: number) => 34 * Math.sin(s * 0.0085) + 10 * Math.sin(s * 0.023);
export const roadY = (s: number) => 205 - s * 0.06 + 2.5 * Math.sin(s * 0.012);
