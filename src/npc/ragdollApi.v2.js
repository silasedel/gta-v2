// game.ragdoll: the one ragdoll entry point for other systems (src/npc/ragdollApi.js). After the player's ragdoll
// (order 46), which it routes player hits to.
import { installRagdollApi } from './ragdollApi.js';

export const order = 47;

export function initV2(game) {
  installRagdollApi(game);
}
