// Every number a designer would change. Metres, kilograms, seconds, newtons.
export const TUNING = {
  mass: 1850,
  wheelRadius: 0.42,
  spring: 46000, // per wheel. Softer rolls more, harder hops over bumps
  damper: 3600,
  antiRoll: 9000,
  travel: 0.5, // length of a free spring, from its upper end to the hub
  pull: 9800, // most force of the engine on all four wheels together
  power: 92000, // watts: above pull / power the force falls with the speed
  brake: 15000,
  steer: 0.56, // radians at walking pace, less when faster
  steerSpeed: 2.6,
  gripFirm: 0.95,
  gripMud: 0.56,
  sink: 0.085, // metres that a wheel sinks into the softest mud under its normal load
  dig: 0.05, // and metres more when it spins
  drag: 0.17, // rolling resistance in the softest mud, as a share of the load
  edge: 7, // metres from the middle of the track. Behind that you are put back
  firstTime: 21,
  gateTime: 9.9,
  dirtSpeed: 0.05,
};
