// Rural night re-check: the three civic fronts re-framed, downtown and the Everglades clinic by day
import r from './ruralnight.steps.mjs';
const keep =
  /gl_clinic_2200|gl_station_2200|kl_hospital_2200|dt_station_2200|gl_clinic_1300/;
export default [r[0], ...r.slice(1).filter((s) => keep.test(s.name))];
