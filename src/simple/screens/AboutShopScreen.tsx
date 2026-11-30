import React, { useState } from 'react';
import {
  ArrowRight,
  Coffee,
  KeyRound,
  ShoppingBasket,
  Smartphone,
  Store,
} from 'lucide-react';
import type { LanguageCode } from '../../types';
import type { BusinessYearsBand, SimpleAboutShop, SimpleShopCategory } from '../types';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { PictureCard } from '../components/PictureCard';
import { ScreenHeroBand } from '../components/ScreenHeroBand';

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
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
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
  const [previewCodeShown, setPreviewCodeShown] = useState(false);
  const [nameError, setNameError] = useState(false);

  const handleShowPreviewCode = () => {
    setPreviewCodeShown(true);
    simpleSpeech.unlock();
    void simpleSpeech.speak(t(lang, 'about.previewCodeReady'), lang);
  };

  const handleContinue = () => {
    if (!about.ownerName.trim()) {
      setNameError(true);
      simpleSpeech.unlock();
      void simpleSpeech.speak(t(lang, 'about.ownerNameRequired'), lang);
      return;
    }
    setNameError(false);
    onNext();
  };

  return (
    <section className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3.5">
      <ScreenHeroBand
        title={t(lang, 'about.title')}
        subtitle={t(lang, 'about.subtitle')}
        icon={<Store className="h-6 w-6" strokeWidth={2} />}
      />

      {/* Keep each input card in normal document flow so labels stay in reading order. */}
      <div className="simple-card space-y-2">
        <label
          htmlFor="simple-owner-name"
          className="simple-label block text-[var(--simple-ink)]"
        >
          {t(lang, 'about.ownerNameLabel')}
        </label>
        <input
          id="simple-owner-name"
          type="text"
          value={about.ownerName}
          onChange={(e) => {
            if (nameError && e.target.value.trim()) setNameError(false);
            onChange({ ...about, ownerName: e.target.value });
          }}
          placeholder={t(lang, 'about.ownerNamePlaceholder')}
          aria-invalid={nameError}
          className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-3 text-[17px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        />
        {nameError && (
          <p role="alert" className="text-[14px] font-bold text-[var(--simple-danger)]">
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
              picture={<Icon className="h-6 w-6 text-[var(--simple-brand-dark)]" strokeWidth={2} />}
              title={title}
              subtitle={subtitle}
              spokenLabel={title}
              selected={about.shopType === item.id}
              onClick={() => onChange({ ...about, shopType: item.id })}
            />
          );
        })}
      </div>

      {/* Years in business */}
      <div className="simple-card space-y-2.5">
        <p id="simple-years-label" className="simple-label text-[var(--simple-ink)]">
          {t(lang, 'about.yearsLabel')}
        </p>
        <div role="group" aria-labelledby="simple-years-label" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                className={`simple-tap-target simple-btn-press w-full cursor-pointer rounded-[var(--simple-radius-btn)] border px-3 py-3 text-[17px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                  selected
                    ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                    : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)] hover:border-[var(--simple-brand)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional UDYAM number */}
      <div className="simple-card space-y-2">
        <label
          htmlFor="simple-udyam-number"
          className="simple-label block text-[var(--simple-ink)]"
        >
          {t(lang, 'about.udyamLabel')}
        </label>
        <input
          id="simple-udyam-number"
          type="text"
          value={about.udyamNumber}
          onChange={(e) => onChange({ ...about, udyamNumber: e.target.value })}
          placeholder={t(lang, 'about.udyamPlaceholder')}
          className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-3 text-[17px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        />
      </div>

      {/* Labelled preview code control (never asks for a real phone number) */}
      <div className="simple-card space-y-2.5">
        <p className="simple-label text-[var(--simple-ink)]">
          {t(lang, 'about.previewCodeNote')}
        </p>
        <BigButton
          icon={<KeyRound className="h-6 w-6" strokeWidth={2} />}
          label={t(lang, 'about.showPreviewCode')}
          spokenLabel={t(lang, 'about.showPreviewCode')}
          variant="secondary"
          onClick={handleShowPreviewCode}
        />
        {previewCodeShown && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--simple-success)] bg-[var(--simple-green-bg)] px-3.5 py-2.5 text-[17px] font-bold text-[var(--simple-success)]"
          >
            <span>{t(lang, 'about.previewCodeReady')}</span>
            <span className="text-[14px] font-semibold underline">
              {t(lang, 'about.previewCodeNote')}
            </span>
          </div>
        )}
      </div>

      <BottomActionBar
        compact
        primary={{
          icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'common.next'),
          spokenLabel: t(lang, 'common.next'),
          onClick: handleContinue,
        }}
        secondary={{
          label: t(lang, 'common.back'),
          spokenLabel: t(lang, 'common.back'),
          onClick: onBack,
        }}
      />
    </section>
  );
};
