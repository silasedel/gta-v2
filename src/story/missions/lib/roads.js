// Road routes for mission cars (the courier, the Sawgrass truck, race checkpoints). The road A* lives on the
// gameplay city adapter (game.gameplay.G.city, src/gameplay/cityApi.js findPath), not on the world's game.city:
// asking game.city returned nothing, and the cars drove a straight line at the goal across lots and buildings.

// the city object that can find a road path
export function roadCity(game) {
  return game.gameplay?.G?.city || game.city;
}

// Road path from a to b as [{ x, z }, ...], or null when there is none
export function findRoadPath(game, a, b) {
  const C = roadCity(game);
  try {
    const path = C?.findPath?.(a.x, a.z, b.x, b.z) || null;
    return path && path.length >= 2 ? path : null;
  } catch (e) {
    return null;
  }
}
