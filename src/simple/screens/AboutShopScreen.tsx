import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coffee,
  KeyRound,
  ShoppingBasket,
  Smartphone,
} from 'lucide-react';
import type { LanguageCode } from '../../types';
import type { BusinessYearsBand, SimpleAboutShop, SimpleShopCategory } from '../types';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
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
  titleKey: 'shop.teaStall' | 'shop.vegSeller' | 'shop.mobileRepair';
  subKey: 'shop.teaStallSub' | 'shop.vegSellerSub' | 'shop.mobileRepairSub';
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'tea-stall',
    titleKey: 'shop.teaStall',
    subKey: 'shop.teaStallSub',
    Icon: Coffee,
  },
  {
    id: 'vegetable-vendor',
    titleKey: 'shop.vegSeller',
    subKey: 'shop.vegSellerSub',
    Icon: ShoppingBasket,
  },
  {
    id: 'mobile-repair',
    titleKey: 'shop.mobileRepair',
    subKey: 'shop.mobileRepairSub',
    Icon: Smartphone,
  },
];

const YEARS_BANDS: ReadonlyArray<{
  id: BusinessYearsBand;
  labelKey: 'about.yearsUnder1' | 'about.years1to3' | 'about.yearsOver3';
}> = [
  { id: 'under_1', labelKey: 'about.yearsUnder1' },
  { id: '1_to_3', labelKey: 'about.years1to3' },
  { id: 'over_3', labelKey: 'about.yearsOver3' },
];

export const AboutShopScreen: React.FC<AboutShopScreenProps> = ({
  lang,
  about,
  onChange,
  onNext,
  onBack,
}) => {
  const [demoCodeShown, setDemoCodeShown] = useState(false);
  const [ownerNameError, setOwnerNameError] = useState(false);

  const handleContinue = () => {
    if (!about.ownerName.trim()) {
      setOwnerNameError(true);
      document.getElementById('simple-owner-name')?.focus();
      return;
    }
    setOwnerNameError(false);
    onNext();
  };

  const handleSendDemoCode = () => {
    setDemoCodeShown(true);
    simpleSpeech.unlock();
    void simpleSpeech.speak(t(lang, 'consent.demoCodeReady'), lang);
  };

  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="simple-headline">{t(lang, 'about.title')}</h1>
          <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'about.subtitle')}
          </p>
        </div>

        {/* Owner name */}
        <div className="space-y-1.5">
          <label
            htmlFor="simple-owner-name"
            className="block text-[18px] font-bold text-[var(--simple-ink)]"
          >
            {t(lang, 'about.ownerNameLabel')} <span aria-hidden="true" className="text-[var(--simple-red-ink)]">*</span>
          </label>
          <input
            id="simple-owner-name"
            type="text"
            autoComplete="name"
            required
            aria-invalid={ownerNameError}
            aria-describedby={ownerNameError ? 'simple-owner-name-error' : undefined}
            value={about.ownerName}
            onChange={(e) => {
              onChange({ ...about, ownerName: e.target.value });
              if (e.target.value.trim()) setOwnerNameError(false);
            }}
            placeholder={t(lang, 'about.ownerNamePlaceholder')}
            className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          />
          {ownerNameError && (
            <p id="simple-owner-name-error" role="alert" className="text-[16px] font-bold text-[var(--simple-red-ink)]">
              {t(lang, 'about.ownerNameRequired')}
            </p>
          )}
        </div>

        {/* Shop type picture cards */}
        <div className="space-y-2.5">
          {SHOP_TYPES.map((item) => {
            const Icon = item.Icon;
            const title = t(lang, item.titleKey);
            const subtitle = t(lang, item.subKey);
            return (
              <PictureCard
                key={item.id}
                compact
                picture={<Icon className="h-7 w-7 text-[var(--simple-ink)]" />}
                title={title}
                subtitle={subtitle}
                spokenLabel={title}
                selected={about.shopType === item.id}
                onClick={() => onChange({ ...about, shopType: item.id })}
              />
            );
          })}
        </div>

        {/* Years in business: 3 big buttons */}
        <fieldset className="space-y-2">
          <legend className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'about.yearsLabel')}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {YEARS_BANDS.map((band) => {
              const selected = about.yearsInBusiness === band.id;
              const label = t(lang, band.labelKey);
              return (
                <button
                  key={band.id}
                  type="button"
                  aria-pressed={selected}
                  data-spoken-label={label}
                  onClick={() => {
                    simpleSpeech.unlock();
                    void simpleSpeech.speak(label, lang);
                    onChange({ ...about, yearsInBusiness: band.id });
                  }}
                  className={`simple-tap-target w-full cursor-pointer rounded-[var(--simple-radius-btn)] border-2 px-3 py-3 text-[18px] font-extrabold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                    selected
                      ? 'border-[var(--simple-primary)] bg-[var(--simple-primary)] text-[var(--simple-primary-ink)]'
                      : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional UDYAM number */}
        <div className="space-y-1.5">
          <label
            htmlFor="simple-udyam-number"
            className="block text-[18px] font-bold text-[var(--simple-ink)]"
          >
            {t(lang, 'about.udyamLabel')}
          </label>
          <input
            id="simple-udyam-number"
            type="text"
            value={about.udyamNumber}
            onChange={(e) => onChange({ ...about, udyamNumber: e.target.value })}
            placeholder={t(lang, 'about.udyamPlaceholder')}
            className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          />
        </div>

        {/* Labelled demo code control (never asks for a real phone number) */}
        <div className="space-y-2.5 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3.5">
          <p className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'about.demoCodeNote')}
          </p>
          <BigButton
            icon={<KeyRound className="h-6 w-6" />}
            label={t(lang, 'consent.sendDemoCode')}
            spokenLabel={t(lang, 'consent.sendDemoCode')}
            variant="secondary"
            onClick={handleSendDemoCode}
          />
          {demoCodeShown && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] px-3.5 py-2.5 text-[18px] font-extrabold text-[var(--simple-green-ink)]"
            >
              <span>{t(lang, 'consent.demoCodeReady')}</span>
              <span className="text-[18px] font-bold underline">
                {t(lang, 'about.demoCodeNote')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <BigButton
          icon={<ArrowRight className="h-6 w-6" />}
          label={t(lang, 'common.next')}
          spokenLabel={t(lang, 'common.next')}
          variant="primary"
          onClick={handleContinue}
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
