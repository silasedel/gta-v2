// Blood and wounds for the whole game: game.gore (src/fx/gore.js). Before the ragdoll API (it starts pools) and the
// warm-up (it compiles the blood shaders behind the loading screen).
import { createGore } from './gore.js';

export const order = 44;

export function initV2(game) {
  createGore(game);
}
