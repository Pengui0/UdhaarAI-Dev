import demoTeaStallRaw from './demo-tea-stall.csv?raw';
import demoVegetableVendorRaw from './demo-vegetable-vendor.csv?raw';
import demoMobileRepairRaw from './demo-mobile-repair.csv?raw';
import testKiranaRaw from '../../samples/test-kirana-4months.csv?raw';

export interface ShopPreset {
  id: 'kirana-4months' | 'tea-stall' | 'vegetable-vendor' | 'mobile-repair';
  shopName: string;
  merchantName: string;
  category: string;
  fileName: string;
  rawCsv: string;
}

export const SIMPLE_SHOP_PRESETS: readonly ShopPreset[] = [
  {
    id: 'kirana-4months',
    shopName: 'Lakshmi Kirana Store',
    merchantName: 'Lakshmi Devi',
    category: 'Kirana Shop',
    fileName: 'test-kirana-4months.csv',
    rawCsv: testKiranaRaw,
  },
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
