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

export type TrafficLightStatus = 'green' | 'amber' | 'red' | 'grey';

export type SimpleShopCategory =
  | 'tea-stall'
  | 'vegetable-vendor'
  | 'mobile-repair';

export type BusinessYearsBand = 'under_1' | '1_to_3' | 'over_3';

export interface SimpleAboutShop {
  ownerName: string;
  shopType: SimpleShopCategory;
  shopName: string;
  yearsInBusiness: BusinessYearsBand;
  udyamNumber: string;
}

export interface SimpleAccountDetails {
  accountType: 'current' | 'savings';
  bankLabel: string;
  accountHolderName: string;
  last4Digits: string;
}
