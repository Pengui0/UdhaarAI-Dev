import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coffee,
  ShoppingBasket,
  Smartphone,
  Store,
} from 'lucide-react';
import type { LanguageCode } from '../../types';
import type { SimpleAboutShop, SimpleShopCategory } from '../types';
import { t } from '../i18n';
import { BigButton } from '../components/BigButton';
import { PictureCard } from '../components/PictureCard';

export interface AboutShopScreenProps {
  lang: LanguageCode;
  about: SimpleAboutShop;
  onChange: (next: SimpleAboutShop) => void;
  onNext: () => void;
  onBack: () => void;
}

const SHOP_TYPES: ReadonlyArray<{
  id: SimpleShopCategory;
  titleKey: 'about.kirana' | 'shop.teaStall' | 'shop.vegSeller' | 'shop.mobileRepair';
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'kirana', titleKey: 'about.kirana', Icon: Store },
  { id: 'tea-stall', titleKey: 'shop.teaStall', Icon: Coffee },
  { id: 'vegetable-vendor', titleKey: 'shop.vegSeller', Icon: ShoppingBasket },
  { id: 'mobile-repair', titleKey: 'shop.mobileRepair', Icon: Smartphone },
];

export const AboutShopScreen: React.FC<AboutShopScreenProps> = ({
  lang,
  about,
  onChange,
  onNext,
  onBack,
}) => {
  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-3">
        <div className="space-y-1">
          <h1 className="simple-headline">{t(lang, 'about.title')}</h1>
          <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'about.subtitle')}
          </p>
        </div>

        <div className="space-y-2.5">
          {SHOP_TYPES.map((item) => {
            const Icon = item.Icon;
            const title = t(lang, item.titleKey);
            return (
              <PictureCard
                key={item.id}
                compact
                picture={<Icon className="h-6 w-6 text-[var(--simple-ink)]" />}
                title={title}
                spokenLabel={title}
                selected={about.shopType === item.id}
                onClick={() => onChange({ ...about, shopType: item.id })}
              />
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="simple-shop-name"
            className="block text-[18px] font-bold text-[var(--simple-ink)]"
          >
            {t(lang, 'about.shopNameLabel')}
          </label>
          <input
            id="simple-shop-name"
            type="text"
            value={about.shopName}
            onChange={(e) => onChange({ ...about, shopName: e.target.value })}
            placeholder={t(lang, 'about.defaultShopName')}
            className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <BigButton
          icon={<ArrowRight className="h-6 w-6" />}
          label={t(lang, 'common.next')}
          spokenLabel={t(lang, 'common.next')}
          variant="primary"
          onClick={onNext}
        />
        <BigButton
          icon={<ArrowLeft className="h-6 w-6" />}
          label={t(lang, 'common.back')}
          spokenLabel={t(lang, 'common.back')}
          variant="secondary"
          onClick={onBack}
        />
      </div>
    </section>
  );
};
