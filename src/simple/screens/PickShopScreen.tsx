import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coffee,
  FileUp,
  ShoppingBasket,
  Smartphone,
  Store,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SIMPLE_SHOP_PRESETS, ShopPreset } from '../../data/shopPresets';
import { ApiServiceError, apiService } from '../../services/api';
import { buildReportFromParsedStatement } from '../../services/statementReportAdapter';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import type { SimpleAboutShop } from '../types';
import { BigButton } from '../components/BigButton';
import { ErrorCard } from '../components/ErrorCard';
import { PictureCard } from '../components/PictureCard';

export interface PickShopScreenProps {
  lang: LanguageCode;
  about?: SimpleAboutShop;
  selectedShopId: string | null;
  voiceShopRequest?: 'tea' | 'vegetable' | 'mobile' | null;
  onClearVoiceShopRequest?: () => void;
  onShopParsed: (report: CashflowReportData, shopId: string) => void;
  onBack: () => void;
}

const SHOP_COPY: Record<
  ShopPreset['id'],
  {
    titleKey: 'about.kirana' | 'shop.teaStall' | 'shop.vegSeller' | 'shop.mobileRepair';
    subKey: 'about.kiranaSub' | 'shop.teaStallSub' | 'shop.vegSellerSub' | 'shop.mobileRepairSub';
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  'kirana-4months': { titleKey: 'about.kirana', subKey: 'about.kiranaSub', Icon: Store },
  'tea-stall': { titleKey: 'shop.teaStall', subKey: 'shop.teaStallSub', Icon: Coffee },
  'vegetable-vendor': { titleKey: 'shop.vegSeller', subKey: 'shop.vegSellerSub', Icon: ShoppingBasket },
  'mobile-repair': { titleKey: 'shop.mobileRepair', subKey: 'shop.mobileRepairSub', Icon: Smartphone },
};

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read_error'));
    reader.readAsText(file);
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.onerror = () => reject(new Error('read_error'));
    reader.readAsDataURL(file);
  });
}

export const PickShopScreen: React.FC<PickShopScreenProps> = ({
  lang,
  about,
  selectedShopId,
  voiceShopRequest,
  onClearVoiceShopRequest,
  onShopParsed,
  onBack,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const lastRetryRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runParse = useCallback(
    async (id: string, task: () => Promise<CashflowReportData>) => {
      setErrorMessage(null);
      setIsLoading(true);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(t(lang, 'common.pleaseWait'), lang);
      }
      try {
        const report = await task();
        onShopParsed(report, id);
      } catch (err: unknown) {
        const apiErr = err instanceof ApiServiceError ? err : null;
        const msg =
          apiErr?.code === 'INSUFFICIENT_TRANSACTIONS'
            ? t(lang, 'error.statementTooShort')
            : t(lang, 'error.statementRead');
        setErrorMessage(msg);
        if (simpleSpeech.audioUnlocked) {
          void simpleSpeech.speak(msg, lang);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [lang, onShopParsed]
  );

  const handleSelectPreset = useCallback(
    (preset: ShopPreset) => {
      const customName = about?.shopName?.trim();
      const action = () =>
        void runParse(preset.id, async () => {
          const parsed = await apiService.parseStatement(
            preset.rawCsv,
            preset.fileName,
            'text/csv'
          );
          return buildReportFromParsedStatement(
            parsed,
            customName || preset.shopName,
            preset.merchantName,
            lang
          );
        });
      lastRetryRef.current = action;
      action();
    },
    [about?.shopName, lang, runParse]
  );

  useEffect(() => {
    if (!voiceShopRequest) return;
    const map: Record<'tea' | 'vegetable' | 'mobile', ShopPreset['id']> = {
      tea: 'tea-stall',
      vegetable: 'vegetable-vendor',
      mobile: 'mobile-repair',
    };
    const preset = SIMPLE_SHOP_PRESETS.find((p) => p.id === map[voiceShopRequest]);
    onClearVoiceShopRequest?.();
    if (preset && !isLoading) {
      handleSelectPreset(preset);
    }
  }, [handleSelectPreset, isLoading, onClearVoiceShopRequest, voiceShopRequest]);

  const handleUploadFile = (file: File) => {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText = /\.(csv|txt)$/i.test(file.name);
    if ((!isPdf && !isText) || file.size > 10 * 1024 * 1024) {
      const msg = t(lang, 'error.statementRead');
      setErrorMessage(msg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
      return;
    }

    const customName = about?.shopName?.trim();
    const action = () =>
      void runParse('uploaded', async () => {
        const parsed = isPdf
          ? await apiService.parsePdfStatement(
              await readFileAsBase64(file),
              file.name,
              file.type || 'application/pdf'
            )
          : await apiService.parseStatement(
              await readFileAsText(file),
              file.name,
              file.type || 'text/csv'
            );
        return buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          'My Shop',
          lang
        );
      });
    lastRetryRef.current = action;
    action();
  };

  if (isLoading) {
    return (
      <section aria-busy="true" className="space-y-4 py-2">
        <div className="rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-5 text-center shadow-sm">
          <h1 className="simple-headline">{t(lang, 'common.pleaseWait')}</h1>
          <p className="mt-2 text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'shop.subtitle')}
          </p>
        </div>

        <div className="space-y-3" aria-hidden="true">
          <div className="h-24 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface-alt)] simple-gentle-pulse" />
          <div className="h-24 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface-alt)] simple-gentle-pulse" />
          <div className="h-24 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface-alt)] simple-gentle-pulse" />
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-1.5">
        <h1 className="simple-headline">{t(lang, 'shop.title')}</h1>
        <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
          {t(lang, 'shop.subtitle')}
        </p>
      </div>

      {errorMessage && (
        <ErrorCard
          message={errorMessage}
          retryLabel={t(lang, 'common.tryAgain')}
          retrySpokenLabel={t(lang, 'common.tryAgain')}
          backLabel={t(lang, 'common.back')}
          backSpokenLabel={t(lang, 'common.back')}
          onRetry={() => {
            if (lastRetryRef.current) lastRetryRef.current();
            else setErrorMessage(null);
          }}
          onBack={onBack}
        />
      )}

      <div className="space-y-3">
        {SIMPLE_SHOP_PRESETS.map((preset) => {
          const meta = SHOP_COPY[preset.id];
          const Icon = meta.Icon;
          const title = t(lang, meta.titleKey);
          const subtitle = t(lang, meta.subKey);

          return (
            <PictureCard
              key={preset.id}
              picture={<Icon className="h-8 w-8 text-[var(--simple-ink)]" />}
              title={title}
              subtitle={subtitle}
              spokenLabel={`${title}. ${subtitle}`}
              selected={selectedShopId === preset.id}
              onClick={() => handleSelectPreset(preset)}
            />
          );
        })}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.csv,.txt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) handleUploadFile(file);
          }}
        />

        <PictureCard
          picture={<FileUp className="h-6 w-6 text-[var(--simple-ink)]" />}
          title={t(lang, 'shop.ownStatement')}
          subtitle={t(lang, 'shop.ownStatementSub')}
          spokenLabel={t(lang, 'shop.ownStatement')}
          selected={selectedShopId === 'uploaded'}
          compact
          onClick={() => fileInputRef.current?.click()}
        />
      </div>

      <BigButton
        icon={<ArrowLeft className="h-6 w-6" />}
        label={t(lang, 'common.back')}
        spokenLabel={t(lang, 'common.back')}
        variant="secondary"
        onClick={onBack}
      />
    </section>
  );
};
