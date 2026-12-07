// pricing.js — the estimated price of a built piece. Pure (no DOM), so it runs in Node too.
import { MATS, PRICING } from './models.js';

/**
 * @param {{mass:number, secs:number}} G from build()
 * @param {{mat:number}} S app state
 * @returns {{setup:number, material:number, robot:number, total:number, currency:string}}
 */
export function estimate(G, S) {
  const material = G.mass * MATS[S.mat][3];
  const robot = (G.secs / 3600) * PRICING.robotPerHour;
  const raw = PRICING.setup + material + robot;
  const total = Math.ceil(raw / PRICING.roundTo) * PRICING.roundTo;
  return { setup: PRICING.setup, material, robot, total, currency: PRICING.currency };
}
