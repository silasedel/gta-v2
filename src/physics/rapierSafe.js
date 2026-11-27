// Nov 23 (QA #14, ?physq=0 = old): keeps one bad Rapier call from killing physics for the rest of the session.
//
// Why physics died: Rapier runs in WebAssembly. When a call panics inside Rust (most often a method called on a body or
// collider that was already removed, or a new collider attached to a removed body), the wasm call aborts and the borrow
// it held on the body / collider set is never released. From then on EVERY call on that set throws "recursive use of an
// object detected which would lead to unsafe aliasing in rust" (boats, fx, the step), and the game's step loop marks
// physics dead. The panic itself is often swallowed by a try/catch somewhere, so the logs only show the later errors.
// The same poisoning happens when JS code inside a query callback (intersectionsWithShape, castRay filter, character
// controller filter, wheel filter) throws or makes a structural change while the query still holds the sets.
//
// What this does (patched once on the Rapier prototypes, cheap JS checks only):
// - world.removeRigidBody / removeCollider mark the JS objects dead (a body's colliders too). Any later method call on a
//   dead body or collider is skipped and returns a harmless value (zero vector, identity rotation, false, null) instead
//   of panicking. The first skip per method is logged once as a warning with the caller's stack.
// - createCollider on a dead parent, createImpulseJoint on a dead body, character-controller moves of a dead collider
//   and vehicle-controller updates of a dead chassis are skipped the same way.
// - Vector / rotation setters with NaN or Infinity are skipped (a NaN pose can panic inside the broad phase).
// - While a query with a JS callback (or world.step) runs, removals are queued and run right after it returns, creates
//   are refused, and the callbacks themselves are wrapped so an exception never unwinds through wasm.
// - The first exception any Rapier call throws is logged once with its JS stack, so a future poison has a clear origin.

const ON = !(
  typeof location !== 'undefined' && /[?&]physq=0\b/.test(location.search)
);

const ZERO = () => ({ x: 0, y: 0, z: 0 });
const IDENT = () => ({ x: 0, y: 0, z: 0, w: 1 });

// what a skipped call on a dead object returns
const VEC_RESULT = new Set([
  'translation',
  'nextTranslation',
  'linvel',
  'angvel',
  'localCom',
  'worldCom',
  'userForce',
  'userTorque',
  'principalInertia',
  'invPrincipalInertiaSqrt',
  'effectiveInvMass',
  'halfExtents',
]);
const QUAT_RESULT = new Set([
  'rotation',
  'nextRotation',
  'principalInertiaLocalFrame',
]);
const BOOL_RESULT = /^(is|contains|intersects)/;

function fallbackFor(name) {
  if (VEC_RESULT.has(name)) return ZERO;
  if (QUAT_RESULT.has(name)) return IDENT;
  if (BOOL_RESULT.test(name)) return () => false;
  return () => null;
}

// setters whose first argument is a vector or quaternion
const POSE_SETTERS = new Set([
  'setTranslation',
  'setRotation',
  'setLinvel',
  'setAngvel',
  'setNextKinematicTranslation',
  'setNextKinematicRotation',
  'addForce',
  'addTorque',
  'applyImpulse',
  'applyTorqueImpulse',
  'addForceAtPoint',
  'applyImpulseAtPoint',
  'setTranslationWrtParent',
  'setRotationWrtParent',
]);

function finitePose(v) {
  if (!v || typeof v !== 'object') return true;
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z))
    return false;
  if ('w' in v && !Number.isFinite(v.w)) return false;
  return true;
}

// queries that take a JS callback (or hold the sets while running)
const BUSY_WORLD = [
  'step',
  'castRay',
  'castRayAndGetNormal',
  'intersectionsWithRay',
  'intersectionWithShape',
  'projectPoint',
  'projectPointAndGetFeature',
  'intersectionsWithPoint',
  'castShape',
  'intersectionsWithShape',
  'collidersWithAabbIntersectingAabb',
  'contactPairsWith',
  'intersectionPairsWith',
  'contactPair',
  'intersectionPair',
];
const DEFERRED_REMOVE = [
  'removeRigidBody',
  'removeCollider',
  'removeImpulseJoint',
  'removeMultibodyJoint',
  'removeCharacterController',
  'removeVehicleController',
];
const REFUSED_WHILE_BUSY = [
  'createRigidBody',
  'createCollider',
  'createImpulseJoint',
  'createMultibodyJoint',
  'createCharacterController',
  'createVehicleController',
];

let installed = false;

export function installRapierSafety(RAPIER) {
  // RAPIER is a frozen module namespace: the "installed" mark lives here, the patches go on its (mutable) classes
  if (!ON || !RAPIER || installed) return false;
  installed = true;

  const stats = {
    skippedDead: 0,
    skippedNaN: 0,
    deferred: 0,
    refused: 0,
    callbackErrors: 0,
  };

  const warned = new Set();
  const warnOnce = (key, msg) => {
    if (warned.has(key)) return;
    warned.add(key);
    console.warn('[physq] ' + msg, new Error('physq').stack);
  };
  let firstError = true;
  const noteError = (tag, e) => {
    if (!firstError) return;
    firstError = false;
    // a warning, not an error: callers that expect a throw (and catch it) stay quiet in the error log
    console.warn(
      '[physq] first Rapier error in ' +
        tag +
        ': ' +
        String((e && e.message) || e),
      new Error('physq').stack,
    );
  };

  // ---- busy state and the deferred removal queue ----
  let busy = 0;
  const queue = [];
  const flush = () => {
    while (queue.length && busy === 0) {
      const job = queue.shift();
      try {
        job();
      } catch (e) {
        noteError('deferred removal', e);
      }
    }
  };

  // wrap callback arguments so an exception never unwinds through wasm
  const safeCallback = (fn, name) =>
    function (...args) {
      try {
        return fn.apply(this, args);
      } catch (e) {
        stats.callbackErrors++;
        warnOnce('cb:' + name, 'callback of ' + name + ' threw: ' + String(e));
        // filter predicates: false = skip this collider; intersection callbacks: false = stop the query
        return false;
      }
    };

  const wrapBusy = (proto, name, tag, guard) => {
    const f = proto[name];
    if (typeof f !== 'function') return;
    const label = tag + '.' + name;
    proto[name] = function (a, b, c, d, e, g, h, i, j, k) {
      if (guard && !guard(this, a)) return undefined;
      let args = null;
      if (arguments.length > 10) args = Array.from(arguments);
      else if (
        typeof d === 'function' ||
        typeof g === 'function' ||
        typeof h === 'function' ||
        typeof i === 'function' ||
        typeof j === 'function' ||
        typeof k === 'function' ||
        typeof a === 'function' ||
        typeof b === 'function' ||
        typeof c === 'function' ||
        typeof e === 'function'
      )
        args = [a, b, c, d, e, g, h, i, j, k];
      if (args) {
        for (let n = 0; n < args.length; n++) {
          if (typeof args[n] === 'function')
            args[n] = safeCallback(args[n], label);
        }
      }
      busy++;
      try {
        if (args) return f.apply(this, args);
        return f.call(this, a, b, c, d, e, g, h, i, j, k);
      } catch (err) {
        noteError(label, err);
        throw err;
      } finally {
        busy--;
        if (busy === 0 && queue.length) flush();
      }
    };
  };

  // ---- World ----
  const W = RAPIER.World.prototype;
  for (const name of BUSY_WORLD) wrapBusy(W, name, 'World');

  const markBodyDead = (body) => {
    if (!body || body.__dead) return;
    try {
      const n = body.numColliders();
      for (let i = 0; i < n; i++) {
        const c = body.collider(i);
        if (c) c.__dead = true;
      }
    } catch (e) {
      /* the colliders are still removed with the body; only the marks are missed */
    }
    body.__dead = true;
  };

  for (const name of DEFERRED_REMOVE) {
    const f = W[name];
    if (typeof f !== 'function') continue;
    W[name] = function (obj, b) {
      if (!obj || obj.__dead || obj.__removing) return undefined;
      const run = () => {
        obj.__removing = false;
        if (name === 'removeRigidBody') markBodyDead(obj);
        try {
          f.call(this, obj, b);
        } catch (err) {
          noteError('World.' + name, err);
          throw err;
        }
        obj.__dead = true;
      };
      if (busy > 0) {
        // a removal while the sets are held: mark it now, run it right after the query / step
        stats.deferred++;
        obj.__removing = true;
        if (name === 'removeRigidBody') markBodyDead(obj);
        else if (name === 'removeCollider') obj.__dead = true;
        warnOnce(
          'defer:' + name,
          name + ' during a physics query / step: deferred',
        );
        const self = this;
        queue.push(() => {
          obj.__dead = false;
          run.call(self);
        });
        return undefined;
      }
      return run.call(this);
    };
  }

  for (const name of REFUSED_WHILE_BUSY) {
    const f = W[name];
    if (typeof f !== 'function') continue;
    W[name] = function (a, b, c, d) {
      if (busy > 0) {
        stats.refused++;
        warnOnce(
          'refuse:' + name,
          name + ' during a physics query / step: refused',
        );
        return null;
      }
      if (name === 'createCollider' && b && b.__dead) {
        stats.skippedDead++;
        warnOnce(
          'dead:createCollider',
          'createCollider on a removed body: skipped',
        );
        return null;
      }
      if (
        (name === 'createImpulseJoint' || name === 'createMultibodyJoint') &&
        ((b && b.__dead) || (c && c.__dead))
      ) {
        stats.skippedDead++;
        warnOnce('dead:' + name, name + ' on a removed body: skipped');
        return null;
      }
      try {
        return f.call(this, a, b, c, d);
      } catch (err) {
        noteError('World.' + name, err);
        throw err;
      }
    };
  }

  // ---- RigidBody / Collider methods ----
  const SKIP = new Set([
    'constructor',
    'isValid',
    'finalizeDeserialization',
    'parent',
  ]);
  const wrapObject = (proto, tag) => {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (SKIP.has(name)) continue;
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (!d || typeof d.value !== 'function') continue;
      const f = d.value;
      const fallback = fallbackFor(name);
      const checkPose = POSE_SETTERS.has(name);
      proto[name] = function (a, b, c, e, g, h, i, j) {
        if (this.__dead) {
          stats.skippedDead++;
          warnOnce(
            'dead:' + tag + '.' + name,
            tag + '.' + name + ' on a removed object: skipped',
          );
          return fallback();
        }
        if (checkPose && (!finitePose(a) || !finitePose(b))) {
          stats.skippedNaN++;
          warnOnce(
            'nan:' + tag + '.' + name,
            tag + '.' + name + ' with a NaN / Infinity value: skipped',
          );
          return undefined;
        }
        try {
          return f.call(this, a, b, c, e, g, h, i, j);
        } catch (err) {
          noteError(tag + '.' + name, err);
          throw err;
        }
      };
    }
  };
  wrapObject(RAPIER.RigidBody.prototype, 'RigidBody');
  wrapObject(RAPIER.Collider.prototype, 'Collider');

  // ---- controllers ----
  const KCC = RAPIER.KinematicCharacterController?.prototype;
  if (KCC) {
    wrapBusy(KCC, 'computeColliderMovement', 'KCC', (self, collider) => {
      if (collider && collider.__dead) {
        stats.skippedDead++;
        warnOnce(
          'dead:KCC',
          'character controller move of a removed collider: skipped',
        );
        return false;
      }
      return true;
    });
  }
  const VC = RAPIER.DynamicRayCastVehicleController?.prototype;
  if (VC) {
    wrapBusy(VC, 'updateVehicle', 'VehicleController', (self) => {
      const chassis = self._chassis;
      if (!self.raw || (chassis && chassis.__dead)) {
        stats.skippedDead++;
        warnOnce(
          'dead:VC',
          'vehicle controller update of a removed chassis: skipped',
        );
        return false;
      }
      return true;
    });
  }

  // test hooks
  stats.isBusy = () => busy > 0;
  stats.queued = () => queue.length;
  return stats;
}
