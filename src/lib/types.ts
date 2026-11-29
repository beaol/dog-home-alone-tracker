export type VocalKind = 'whine' | 'bark' | 'howl';
export type BodyKind =
  | 'pacing'
  | 'panting'
  | 'drooling'
  | 'scratching'
  | 'restless'
  | 'trembling';
export type StressKind = VocalKind | BodyKind;

/** brief = a single short sound/moment, intermittent = on and off, continuous = didn't stop */
export type Intensity = 'brief' | 'intermittent' | 'continuous';

export interface StressEvent {
  id: string;
  kind: StressKind;
  /** Seconds after you left */
  atSec: number;
  intensity: Intensity;
  /** Optional: how long the episode lasted, in seconds */
  lastedSec?: number;
}

/** cold = the absence started without any warm-up absences first; warm = after warm-ups */
export type StartKind = 'cold' | 'warm';

/** A short practice absence done right before the main absence */
export interface WarmUp {
  id: string;
  durationSec: number;
  events: StressEvent[];
}

export interface Attempt {
  id: string;
  /** ISO timestamp of when you left */
  startedAt: string;
  /** Total time the dog was alone, in seconds */
  durationSec: number;
  events: StressEvent[];
  notes?: string;
  /** Missing on logs made before cold/warm tracking existed: those count as 'warm' */
  start?: StartKind;
  /** Warm-ups done (and timed) before this absence, if tracked */
  warmups?: WarmUp[];
}

export function startOf(a: Attempt): StartKind {
  return a.start ?? 'warm';
}

export type LiveKind = 'cold' | 'warmup' | 'main';

export interface LiveSession {
  startedAt: string;
  events: StressEvent[];
  targetSec?: number;
  /** Missing on sessions started before cold/warm tracking: treated as 'main' */
  kind?: LiveKind;
}

/** Warm-ups recorded so far in the current sitting, waiting for the main absence */
export interface Sitting {
  startedAt: string;
  warmups: WarmUp[];
}

export const START_LABEL: Record<StartKind, string> = {
  cold: 'Cold',
  warm: 'After warm-ups',
};

export interface AppData {
  version: 1;
  dogName: string;
  onboarded: boolean;
  attempts: Attempt[];
  live?: LiveSession | null;
  /** Plan 2 rest days a week (DeMartini). Undefined = on. */
  restDays?: boolean;
  /** Plan a short cold absence at the start of each training day. Undefined = on. */
  coldStep?: boolean;
  sitting?: Sitting | null;
}

export const VOCAL_KINDS: VocalKind[] = ['whine', 'bark', 'howl'];
export const BODY_KINDS: BodyKind[] = [
  'pacing',
  'panting',
  'drooling',
  'scratching',
  'restless',
  'trembling',
];

export const KIND_LABEL: Record<StressKind, string> = {
  whine: 'Whined',
  bark: 'Barked',
  howl: 'Howled',
  pacing: 'Pacing',
  panting: 'Panting',
  drooling: 'Drooling',
  scratching: 'Scratching / pawing at door',
  restless: "Restless, couldn't settle",
  trembling: 'Trembling',
};

export const INTENSITY_LABEL: Record<Intensity, string> = {
  brief: 'Brief',
  intermittent: 'On and off',
  continuous: 'Continuous',
};
