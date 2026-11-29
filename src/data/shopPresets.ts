import demoTeaStallRaw from './demo-tea-stall.csv?raw';
import demoVegetableVendorRaw from './demo-vegetable-vendor.csv?raw';
import demoMobileRepairRaw from './demo-mobile-repair.csv?raw';

export interface ShopPreset {
  id: 'tea-stall' | 'vegetable-vendor' | 'mobile-repair';
  shopName: string;
  merchantName: string;
  category: string;
  fileName: string;
  rawCsv: string;
}

export const SIMPLE_SHOP_PRESETS: readonly ShopPreset[] = [
  {
    id: 'tea-stall',
    shopName: 'Ramesh Chai & Bun Maska',
    merchantName: 'Ramesh Patel',
    category: 'Tea Stall',
    fileName: 'demo-tea-stall.csv',
    rawCsv: demoTeaStallRaw,
  },
  {
    id: 'vegetable-vendor',
    shopName: 'Sita Sabzi Mandi',
    merchantName: 'Sita Devi',
    category: 'Vegetable Vendor',
    fileName: 'demo-vegetable-vendor.csv',
    rawCsv: demoVegetableVendorRaw,
  },
  {
    id: 'mobile-repair',
    shopName: 'Vikram Mobile Care',
    merchantName: 'Vikram Singh',
    category: 'Mobile Repair Shop',
    fileName: 'demo-mobile-repair.csv',
    rawCsv: demoMobileRepairRaw,
  },
] as const;
