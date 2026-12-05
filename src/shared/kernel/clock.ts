/** Sorgente del tempo, iniettata per rendere deterministici i test. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
