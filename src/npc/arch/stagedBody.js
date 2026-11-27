// Solid staged people (user, Nov 21: "I literally could walk through the security guard"). Every staged person
// (game.npc.spawnPosed: mission actors, prison guards and inmates, metro guards, camp people) gets the same kinematic
// capsule the street crowd has (src/npc/peds.js), so the player's character controller stops against them and slides
// around them instead of walking through.
//
// The capsule is only solid while the person stands in the scene: seated / lying / kneeling poses, people parented to a
// vehicle, boat or train, and hidden people have it off. It is a query-only body: its collision groups give no contact
// with dynamic bodies (cars, ragdolls, props are not stopped by an invisible wall), while the player's controller, which
// queries without groups, still sees it. It never switches on while it would close around the player (a person staged
// on top of him), only once he is clear. `?solidnpc=0` = off (A/B).

const HALF = 0.6; // the crowd capsule: half segment 0.6 + radius 0.28 = 1.76 m tall
const RADIUS = 0.28;
const CENTER = HALF + RADIUS;
// membership: a group nobody filters for; filter: nothing, so no contact pairs at all (queries without groups still hit)
const QUERY_ONLY_GROUPS = (0x0400 << 16) | 0x0000;
// poses a standing capsule would not fit (the root is at the seat / the floor under a lying body)
const NOT_STANDING =
  /sit|lie|lying|kneel|crouch|drive|ride|swim|seat|sleep|bunk|bench|ground/i;
// the player must be this far (horizontally) from a capsule before it may switch on
const CLEAR = RADIUS + 0.45;

const off =
  typeof location !== 'undefined' && /[?&]solidnpc=0/.test(location.search);

/** Make a staged handle solid: adds h.body / h.collider. Safe to call when physics is missing (does nothing). */
export function addStagedBody(game, h, pose) {
  const R = game.RAPIER;
  const world = game.world;
  if (off || !R || !world || !h?.root) return;
  try {
    const p = h.root.position;
    h.body = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(
        p.x,
        p.y + CENTER,
        p.z,
      ),
    );
    h.collider = world.createCollider(
      R.ColliderDesc.capsule(HALF, RADIUS)
        .setFriction(0.5)
        .setCollisionGroups(QUERY_ONLY_GROUPS),
      h.body,
    );
    h.collider.setEnabled(false);
    h.solidPose = pose || 'idle';
    h.solid = false;
  } catch (e) {
    console.warn('[npc] staged body', e);
    h.body = null;
    h.collider = null;
  }
}

/** Should this staged person block the player right now? */
function wantsSolid(game, h) {
  if (h.solidOff) return false; // a caller turned it off for this person
  const r = h.root;
  if (!r.visible || r.parent !== game.scene) return false;
  const pose = h.character?.pose ?? h.solidPose;
  if (pose && NOT_STANDING.test(pose)) return false;
  // a scripted runner moves its root straight through anything; an invisible wall sweeping into the player
  // would trap his controller, so runners brush past (walkers stop for him, see intro2Prison.js walker)
  if ((h.speed || 0) > 2.5) return false;
  return true;
}

const _t = { x: 0, y: 0, z: 0 };

/** Per frame: follow the root (walkers move it) and switch the capsule on / off. */
export function syncStagedBody(game, h) {
  if (!h.collider) return;
  const r = h.root;
  let want = wantsSolid(game, h);
  if (want && !h.solid) {
    // never close around the player: wait until he has stepped clear
    const pp = game.player?.position;
    if (
      pp &&
      Math.hypot(pp.x - r.position.x, pp.z - r.position.z) < CLEAR &&
      Math.abs(pp.y - r.position.y) < 2
    )
      want = false;
  }
  if (!want) {
    if (h.solid) {
      h.solid = false;
      h.collider.setEnabled(false);
    }
    return;
  }
  _t.x = r.position.x;
  _t.y = r.position.y + CENTER;
  _t.z = r.position.z;
  if (!h.solid) {
    // jump straight to where the person stands now (it may have moved while the capsule was off)
    h.solid = true;
    h.body.setTranslation(_t, true);
    h.collider.setEnabled(true);
    return;
  }
  h.body.setNextKinematicTranslation(_t);
}

/** Free the body (handle removed). */
export function removeStagedBody(game, h) {
  if (!h.body) return;
  try {
    game.world.removeRigidBody(h.body);
  } catch (e) {
    /* world already gone */
  }
  h.body = null;
  h.collider = null;
}
