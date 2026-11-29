export type SimpleStepId =
  | 'language'
  | 'consent'
  | 'about'
  | 'record'
  | 'health'
  | 'offer'
  | 'review'
  | 'repayment';

export const SIMPLE_STEPS: readonly SimpleStepId[] = [
  'language',
  'consent',
  'about',
  'record',
  'health',
  'offer',
  'review',
  'repayment',
] as const;

export type TrafficLightStatus = 'green' | 'amber' | 'red';

export type SimpleShopCategory =
  | 'kirana'
  | 'tea-stall'
  | 'vegetable-vendor'
  | 'mobile-repair';

export interface SimpleAboutShop {
  shopType: SimpleShopCategory;
  shopName: string;
}
