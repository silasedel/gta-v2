// Everglades water look A/B: the spring-run turquoise (default, the user's airboat target) vs the tea-colored glades
// water (?springs=0); run with --suffix spring and --q "&springs=0" --suffix tea
import gl from './glwater.steps.mjs';
export default gl
  .filter((s) => !/shelf|beach/.test(s.name))
  .map((s) =>
    s.shot ? { ...s, shot: s.shot.replace('glwater_', 'gltea_') } : s,
  );
