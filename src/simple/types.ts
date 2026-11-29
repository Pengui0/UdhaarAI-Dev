export type SimpleStepId = 'language' | 'shop' | 'health' | 'offer' | 'repayment';

export const SIMPLE_STEPS: readonly SimpleStepId[] = [
  'language',
  'shop',
  'health',
  'offer',
  'repayment',
] as const;

export type TrafficLightStatus = 'green' | 'amber' | 'red';
