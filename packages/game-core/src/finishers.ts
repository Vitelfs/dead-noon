import type { BodyPart, FinisherId } from '@dead-noon/shared-types';

export interface FinisherConfig {
  id: FinisherId;
  name: string;
  durationMs: number;
  /** Shots of the choreography, in milliseconds from its start, and what each one tears off. */
  shots: readonly { atMs: number; part: BodyPart }[];
}

/** Lengths belong to the rules because the server waits for them; the staging is up to the client. */
export const FINISHERS: Record<FinisherId, FinisherConfig> = {
  pointblank: {
    id: 'pointblank',
    name: 'À queima-roupa',
    durationMs: 6_200,
    shots: [{ atMs: 3_900, part: 'head' }],
  },
  butcher: {
    id: 'butcher',
    name: 'Açougueiro',
    durationMs: 5_600,
    shots: [
      { atMs: 900, part: 'offArm' },
      { atMs: 1_550, part: 'gunArm' },
      { atMs: 2_200, part: 'offLeg' },
      { atMs: 3_500, part: 'head' },
    ],
  },
  overshoulder: {
    id: 'overshoulder',
    name: 'Sem olhar para trás',
    durationMs: 5_600,
    shots: [{ atMs: 3_300, part: 'head' }],
  },
};
