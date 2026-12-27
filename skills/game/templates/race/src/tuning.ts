// Every number a designer would change. Metres, seconds, and speeds in metres per second.
export const TUNING = {
  rivals: 5,
  pull: 11, // the most the engine gives, in m/s²
  power: 330, // and above power / pull it falls with the speed: watts per kilogram
  brake: 15,
  grip: 11.5, // m/s² to all sides on wet asphalt
  wings: 0.0028, // and more with the square of the speed
  gravel: 0.45, // share of the grip beside the asphalt
  drag: 0.00128,
  slip: 0.6, // share of the grip that is lost by a tyre that slides
  scrub: 9, // m/s² lost while the tyres are asked for more than they can give
  rail: 0.4, // share of the speed that a rail takes for each m/s into it
  dead: 2, // seconds without engine after a hard hit, or the rail would be the quickest way round a bend
  steer: 0.5, // radians of the front wheels at walking pace
  bite: 1.25, // full lock asks for this many times the grip
  steerSpeed: 4.5, // full lock in 1 / steerSpeed seconds
  help: 0.45, // share of the bend that the wheel follows by itself when you drive with keys or thumbs. 0 is for a real wheel
  key: 0.45, // how much of full lock a held key adds to that
  most: 0.8, // and no key asks the tyres for more than they have, 1 / bite
  draftLong: 34, // metres behind a car in which its hole in the air pulls you along
  draft: 0.42, // share of the drag it takes away, right behind the car
  skillLow: 0.7, // how much of the grip a rival dares to use, the slowest and the fastest
  skillHigh: 0.8,
  ease: 0.12, // share of it that one leaves away who is 160 m ahead of the player
  lights: 5, // red lamps, one after the other, then they go out
  lightEvery: 0.6,
};
