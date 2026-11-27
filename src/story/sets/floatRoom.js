// The indoor look for a mission set that floats in the open sky (the way the prison does it, prison.js): while the player
// stands inside its box the world's sun, sky fill and reflections are turned down after every environment update (the
// set's own lights light it), the clock and the haze are held, the HUD names the place instead of the open water under
// it, and the ground under the set is its floor (the render's near plane and the ground checks follow the floor).
// Used by the story3 sets (the Golden Palm casino floor, the jewelry store).
//
//   const env = floatRoom(game, { site: { x, y, z }, box: { x0, x1, z0, z1 }, name: 'Golden Palm Casino', hour: 22 })
//   env.start();   // every frame from now on: inside -> indoor look, outside -> the world's own
//   env.stop();    // the world's look back, the watcher gone
//   env.inside()   // is the player in the box
export function floatRoom(game, o) {
  const site = o.site;
  const box = o.box;
  const mood = {
    hemi: 0.06,
    envIntensity: 0.22,
    exposure: 1.12,
    ...(o.mood || {}),
  };
  const st = {
    on: false,
    saved: null,
    districtAt: null,
    groundHeightAt: null,
    setIndoor: null,
    update: null,
    wrapper: null,
    tick: null,
  };

  // a world point is inside the set's box (with a little margin), on its floor level
  function contains(x, z, y) {
    const lx = x - site.x;
    const lz = z - site.z;
    const inXZ =
      lx > box.x0 - 1 && lx < box.x1 + 1 && lz > box.z0 - 1 && lz < box.z1 + 1;
    if (!inXZ) return false;
    return y === undefined || Math.abs(y - site.y) < 14;
  }

  function inside() {
    const p = game.player?.position;
    return !!p && contains(p.x, p.z, p.y);
  }

  function enter() {
    st.on = true;
    st.saved = { timeExternal: game.timeExternal, haze: game.lookHaze };
    game.timeExternal = true;
    if (o.hour !== undefined) game.timeOfDay = o.hour;
    game.lookHaze = { day: 0, golden: 0, night: 0 };
    if ((game.weather?.rain ?? 0) > 0)
      game.weather?.set?.('partly', { instant: true });
    const city = game.city;
    if (city?.districtAt && !st.districtAt) {
      const orig = city.districtAt;
      st.districtAt = orig;
      city.districtAt = function districtAtRoom(x, z, ...rest) {
        if (contains(x, z)) return o.name;
        return orig.call(this, x, z, ...rest);
      };
    }
    if (city?.groundHeightAt && !st.groundHeightAt) {
      const origG = city.groundHeightAt;
      st.groundHeightAt = origG;
      city.groundHeightAt = function groundHeightAtRoom(x, z, ...rest) {
        if (contains(x, z)) return site.y;
        return origG.call(this, x, z, ...rest);
      };
    }
    const E = game.env;
    if (E?.setIndoor && !st.setIndoor) {
      st.setIndoor = E.setIndoor;
      E.setIndoor = function setIndoorRoom() {
        return st.setIndoor.call(this, true);
      };
      st.setIndoor.call(E, true);
    }
    if (game.player?.state) game.player.state.indoor = true;
    moodOn();
  }

  function leave() {
    moodOff();
    st.on = false;
    const s = st.saved || {};
    game.timeExternal = s.timeExternal || false;
    if (st.districtAt && game.city) {
      game.city.districtAt = st.districtAt;
      st.districtAt = null;
    }
    if (st.groundHeightAt && game.city) {
      game.city.groundHeightAt = st.groundHeightAt;
      st.groundHeightAt = null;
    }
    if (s.haze) game.lookHaze = s.haze;
    else delete game.lookHaze;
    if (st.setIndoor && game.env) {
      game.env.setIndoor = st.setIndoor;
      st.setIndoor = null;
      game.env.setIndoor(false);
    }
    if (game.player?.state) game.player.state.indoor = false;
    st.saved = null;
  }

  // run the environment's own update, then put the room's mood on top
  function moodOn() {
    const E = game.env;
    if (!E?.update || st.wrapper) return;
    const inner = E.update;
    st.update = inner;
    st.wrapper = function envUpdateRoom(dt) {
      const r = inner.call(this, dt);
      if (st.on) applyMood();
      return r;
    };
    E.update = st.wrapper;
    applyMood();
  }

  function applyMood() {
    const E = game.env;
    if (E.sun) E.sun.intensity = 0;
    if (E.hemi) E.hemi.intensity = mood.hemi;
    if ('environmentIntensity' in game.scene)
      game.scene.environmentIntensity = mood.envIntensity;
    if (game.renderer && E.exposure) {
      E.exposure *= mood.exposure;
      game.renderer.toneMappingExposure = E.exposure;
    }
  }

  // undo the wrap; a wrap stacked on top meanwhile keeps this one as a pass-through (it only acts while inside)
  function moodOff() {
    const E = game.env;
    if (!st.wrapper || !E) return;
    if (E.update === st.wrapper) {
      E.update = st.update;
      st.update = null;
      st.wrapper = null;
    }
  }

  function start() {
    if (st.tick) return;
    st.tick = () => {
      const isIn = inside();
      if (isIn && !st.on) enter();
      if (!isIn && st.on) leave();
      if (st.on && o.hour !== undefined) game.timeOfDay = o.hour;
    };
    game.updaters.push(st.tick);
  }

  function stop() {
    if (st.tick) {
      const i = game.updaters.indexOf(st.tick);
      if (i >= 0) game.updaters.splice(i, 1);
      st.tick = null;
    }
    if (st.on) leave();
  }

  return { start, stop, inside, contains, site };
}
