// Engine nozzle exits of the fighters, in the GLB frame (y = 0 on the wheels, nose to +Z), measured from the models'
// rear geometry (Nov 27). The exhaust leaves along -Z. Used for the flames (afterburner.js), exhaust smoke and the
// ground blast dust (air.v2.js).
export const NOZZLES = {
  jet_f22: [
    { p: [1.15, 2.05, -7.95], r: 0.5 },
    { p: [-1.15, 2.05, -7.95], r: 0.5 },
  ],
  jet_f16: [{ p: [0, 2.05, -7.0], r: 0.55 }],
  jet_f35: [{ p: [0, 2.6, -6.3], r: 0.6 }],
};
