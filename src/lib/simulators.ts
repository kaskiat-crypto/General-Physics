/** Índice de simuladores por bloque temático. */
import type { SimDef } from "./types";
import { SIMS_1 } from "./sims1";
import { SIMS_2 } from "./sims2";

export const SIMS: Record<string, SimDef[]> = { ...SIMS_1, ...SIMS_2 };

export const defaultsOf = (s: SimDef): Record<string, number> => Object.fromEntries(s.params.map((p) => [p.key, p.value]));

export { tiro, encuentro, circular, relativa, plano, atwood, colision, conico, trabajo, resorte, rodadura, puerta, patinadora } from "./sims1";
export { orbita, escape_, mas, pendulo, onda, interferencia, tuberia, gas, carnot, lorentz, coulomb, corriente, faraday } from "./sims2";
