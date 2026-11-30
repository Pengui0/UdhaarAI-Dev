import React, { useCallback, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Calendar,
  CheckCircle2,
  Coffee,
  Download,
  FileSpreadsheet,
  FileUp,
  RotateCcw,
  ShoppingBasket,
  Smartphone,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SIMPLE_SHOP_PRESETS, ShopPreset } from '../../data/shopPresets';
import { ApiServiceError, apiService, type ParsedStatementResult } from '../../services/api';
import { buildReportFromParsedStatement } from '../../services/statementReportAdapter';
import testKiranaRaw from '../../../samples/test-kirana-4months.csv?raw';
import { precheckPaymentCsv } from '../csvPrecheck';
import { getCheckCopyKeys } from '../healthSignal';
import { formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import type { SimpleAboutShop } from '../types';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { ErrorCard } from '../components/ErrorCard';
import { PictureCard } from '../components/PictureCard';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';
import { SkeletonCard, SkeletonList } from '../components/StatePlaceholders';

export interface RecordScreenProps {
  lang: LanguageCode;
  about?: SimpleAboutShop;
  selectedShopId: string | null;
  onConsumeConsent?: () => { version: string; timestamp: string } | undefined;
  onShopParsed: (report: CashflowReportData, shopId: string) => void;
  onNext: () => void;
  onBack: () => void;
}

const PRESET_UI: Record<
  ShopPreset['id'],
  {
    titleKey: 'shop.teaStall' | 'shop.vegSeller' | 'shop.mobileRepair';
    subKey: 'shop.teaStallSub' | 'shop.vegSellerSub' | 'record.tooLittleHistory';
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  'tea-stall': {
    titleKey: 'shop.teaStall',
    subKey: 'shop.teaStallSub',
    Icon: Coffee,
  },
  'vegetable-vendor': {
    titleKey: 'shop.vegSeller',
    subKey: 'shop.vegSellerSub',
    Icon: ShoppingBasket,
  },
  'mobile-repair': {
    titleKey: 'shop.mobileRepair',
    subKey: 'record.tooLittleHistory',
    Icon: Smartphone,
  },
};

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read_error'));
    reader.readAsText(file);
  });
}

async function prepareStatementImage(file: File): Promise<{
  imageBase64: string;
  mimeType: 'image/jpeg';
}> {
  let source: CanvasImageSource;
  let width = 0;
  let height = 0;
  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        // Fall back to the browser image decoder for formats it supports there.
        source = await loadImageElement(file);
        width = (source as HTMLImageElement).naturalWidth;
        height = (source as HTMLImageElement).naturalHeight;
      }
    } else {
      source = await loadImageElement(file);
      width = (source as HTMLImageElement).naturalWidth;
      height = (source as HTMLImageElement).naturalHeight;
    }

    if (!width || !height) throw new Error('image_decode_error');
    const scale = Math.min(1, 2600 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('image_canvas_error');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('image_encode_error')), 'image/jpeg', 0.88);
    });
    if (blob.size > 8 * 1024 * 1024) throw new Error('image_too_large');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('image_read_error'));
      reader.readAsDataURL(blob);
    });
    return { imageBase64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' };
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  async function loadImageElement(input: File): Promise<HTMLImageElement> {
    const image = new Image();
    objectUrl = URL.createObjectURL(input);
    image.src = objectUrl;
    await image.decode();
    return image;
  }
}

export const RecordScreen: React.FC<RecordScreenProps> = ({
  lang,
  about,
  selectedShopId,
  onConsumeConsent,
  onShopParsed,
  onNext,
  onBack,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkedReport, setCheckedReport] = useState<CashflowReportData | null>(null);
  const [imageTransactions, setImageTransactions] = useState<NonNullable<ParsedStatementResult['transactions']> | null>(null);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [photoReviewed, setPhotoReviewed] = useState(false);
  const lastRetryRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const speakIfUnlocked = useCallback(
    (text: string) => {
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(text, lang);
      }
    },
    [lang]
  );

  const runParse = useCallback(
    async (id: string, task: () => Promise<CashflowReportData>) => {
      setErrorMessage(null);
      setIsLoading(true);
      setCheckedReport(null);
      if (id !== 'uploaded-image') {
        setImageTransactions(null);
        setPhotoReviewed(false);
      }
      speakIfUnlocked(t(lang, 'common.pleaseWait'));
      try {
        const report = await task();
        setCheckedReport(report);
        onShopParsed(report, id);
      } catch (err: unknown) {
        const apiErr = err instanceof ApiServiceError ? err : null;
        const msg =
          apiErr?.code === 'INSUFFICIENT_TRANSACTIONS'
            ? t(lang, 'error.statementTooShort')
            : apiErr?.code === 'IMAGE_READER_NOT_CONFIGURED' || apiErr?.code?.startsWith('IMAGE_') || apiErr?.code === 'INSUFFICIENT_IMAGE_TRANSACTIONS'
              ? apiErr.message
            : t(lang, 'error.statementRead');
        setErrorMessage(msg);
        speakIfUnlocked(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [lang, onShopParsed, speakIfUnlocked]
  );

  const handleSelectPreset = useCallback(
    (preset: ShopPreset) => {
      const customName = about?.shopName?.trim() || about?.ownerName?.trim();
      const action = () =>
        void runParse(preset.id, async () => {
          const parsed = await apiService.parseStatement(
            preset.rawCsv,
            preset.fileName,
            'text/csv',
            onConsumeConsent?.()
          );
          return buildReportFromParsedStatement(
            parsed,
            customName || preset.shopName,
            about?.ownerName?.trim() || preset.merchantName,
            lang
          );
        });
      lastRetryRef.current = action;
      action();
    },
    [about?.ownerName, about?.shopName, lang, onConsumeConsent, runParse]
  );

  const handleUploadFile = async (file: File, forceImage = false) => {
    const isImage = forceImage || file.type.startsWith('image/');
    if (isImage) {
      if (!photoConsent) {
        setErrorMessage(t(lang, 'record.photoConsentRequired'));
        return;
      }
      if ((!forceImage && !file.type.startsWith('image/')) || file.size > 20 * 1024 * 1024) {
        setErrorMessage(t(lang, 'record.photoFormatError'));
        return;
      }
      const task = async () => {
        const image = await prepareStatementImage(file);
        const parsed = await apiService.parseStatementImage(
          image.imageBase64,
          image.mimeType,
          file.name,
          onConsumeConsent?.()
        );
        setImageTransactions(parsed.transactions || []);
        setPhotoReviewed(false);
        const customName = about?.shopName?.trim() || about?.ownerName?.trim();
        return buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
      };
      lastRetryRef.current = () => void runParse('uploaded-image', task);
      await runParse('uploaded-image', task);
      return;
    }

    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText = /\.(csv|txt)$/i.test(file.name) || file.type === 'text/csv' || file.type === 'text/plain';
    if ((!isText && !isPdf) || file.size > 10 * 1024 * 1024) {
      const msg = t(lang, 'record.errFileType');
      setErrorMessage(msg);
      speakIfUnlocked(msg);
      return;
    }

    if (isPdf) {
      const customName = about?.shopName?.trim() || about?.ownerName?.trim();
      const task = async () => {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read_error'));
          reader.readAsDataURL(file);
        });
        const parsed = await apiService.parsePdfStatement(
          dataUrl.slice(dataUrl.indexOf(',') + 1),
          file.name,
          file.type || 'application/pdf',
          onConsumeConsent?.()
        );
        return buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
      };
      lastRetryRef.current = () => void runParse('uploaded-pdf', task);
      await runParse('uploaded-pdf', task);
      return;
    }

    let rawText = '';
    try {
      rawText = await readFileAsText(file);
    } catch {
      const msg = t(lang, 'error.statementRead');
      setErrorMessage(msg);
      speakIfUnlocked(msg);
      return;
    }

    const precheck = precheckPaymentCsv(rawText);
    if ('line' in precheck) {
      const msg = t(lang, 'record.lineError', {
        line: precheck.line,
        message: t(lang, precheck.messageKey),
        fix: t(lang, precheck.fixKey),
      });
      setErrorMessage(msg);
      lastRetryRef.current = () => {
        setErrorMessage(null);
        fileInputRef.current?.click();
      };
      speakIfUnlocked(msg);
      return;
    }

    const customName = about?.shopName?.trim() || about?.ownerName?.trim();
    const action = () =>
      void runParse('uploaded', async () => {
        const parsed = await apiService.parseStatement(
          rawText,
          file.name,
          file.type || 'text/csv',
          onConsumeConsent?.()
        );
        return buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
      });
    lastRetryRef.current = action;
    action();
  };

  const handleDownloadSample = () => {
    try {
      const blob = new Blob([testKiranaRaw], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'sample-payment-record.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      const msg = t(lang, 'error.generic');
      setErrorMessage(msg);
      speakIfUnlocked(msg);
    }
  };

  if (isLoading) {
    return (
      <section aria-busy="true" className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={t(lang, 'common.pleaseWait')}
          subtitle={t(lang, 'shop.subtitle')}
          icon={<FileSpreadsheet className="h-6 w-6" strokeWidth={2} />}
        />
        <div className="relative z-10 -mt-6 space-y-3">
          <SkeletonCard />
          <SkeletonList count={2} />
        </div>
      </section>
    );
  }

  if (checkedReport && !errorMessage) {
    const needsMoreData = checkedReport.decision === 'NEEDS_MORE_DATA';
    const monthsText = t(lang, 'record.monthsFound', {
      count: checkedReport.monthsCovered,
    });
    const creditsText = t(lang, 'record.creditsFound', {
      count: checkedReport.creditCount ?? 0,
    });
    const debitsText = t(lang, 'record.debitsFound', {
      count: checkedReport.debitCount ?? 0,
    });
    const spokenCheckSummary = `${t(lang, 'record.dataCheckTitle')}. ${monthsText}. ${creditsText}. ${debitsText}.`;

    return (
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={t(lang, 'record.dataCheckTitle')}
          subtitle={monthsText}
          icon={<FileSpreadsheet className="h-6 w-6" strokeWidth={2} />}
        />

        {imageTransactions && (
          <div className="simple-card relative z-10 -mt-6 space-y-3">
            <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">{t(lang, 'record.photoReviewTitle')}</h2>
            <p className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">{t(lang, 'record.photoReviewHint')}</p>
            <div className="max-h-64 space-y-2 overflow-auto">
              {imageTransactions.map((txn, index) => (
                <div key={`${txn.id}-${index}`} className="grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl bg-[var(--simple-surface-alt)] p-2.5 text-[14px]">
                  <span className="font-semibold">{txn.date}</span>
                  <span className="min-w-0 break-words">{txn.memo}</span>
                  <span className="simple-amount">{txn.direction === 'CREDIT' ? '+' : '-'}{formatSimpleRupees(txn.amount)}</span>
                </div>
              ))}
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--simple-border)] p-3 text-[17px] font-bold text-[var(--simple-ink)]">
              <input type="checkbox" checked={photoReviewed} onChange={(event) => setPhotoReviewed(event.target.checked)} className="mt-1 h-5 w-5 accent-[var(--simple-brand)]" />
              <span>{t(lang, 'record.photoReviewConfirm')}</span>
            </label>
          </div>
        )}

        {/* Counts card */}
        <div className={`simple-card space-y-3 ${imageTransactions ? '' : 'relative z-10 -mt-6'}`}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 py-2.5 text-[17px] font-bold text-[var(--simple-ink)]">
              <Calendar aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
              <span>{monthsText}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 py-2.5 text-[17px] font-bold text-[var(--simple-ink)]">
              <TrendingUp aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-success)]" strokeWidth={2} />
              <span>{creditsText}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 py-2.5 text-[17px] font-bold text-[var(--simple-ink)]">
              <TrendingDown aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-warn)]" strokeWidth={2} />
              <span>{debitsText}</span>
            </div>
          </div>

          {Array.isArray(checkedReport.checks) && checkedReport.checks.length > 0 && (
            <ul className="space-y-2 pt-1">
              {checkedReport.checks.map((chk) => {
                const copy = getCheckCopyKeys(chk.code);
                const label = copy ? t(lang, copy.labelKey) : chk.code;
                return (
                  <li key={chk.code}>
                    <button
                      type="button"
                      onClick={() => {
                        simpleSpeech.unlock();
                        void simpleSpeech.speak(label, lang);
                      }}
                      data-spoken-label={label}
                      className={`simple-tap-target simple-btn-press flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[17px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                        chk.passed
                          ? 'border-[var(--simple-success)]/35 bg-[var(--simple-green-bg)] text-[var(--simple-success)]'
                          : 'border-[var(--simple-warn)]/40 bg-[var(--simple-amber-bg)] text-[var(--simple-warn)]'
                      }`}
                    >
                      {chk.passed ? (
                        <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
                      ) : (
                        <XCircle aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
                      )}
                      <span className="min-w-0 flex-1 break-words text-[var(--simple-ink)]">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <SpeakButton
            label={t(lang, 'header.listenAgain')}
            spokenLabel={spokenCheckSummary}
            onClick={() => {
              simpleSpeech.unlock();
              void simpleSpeech.speak(spokenCheckSummary, lang);
            }}
            className="w-full"
          />
        </div>

        <BottomActionBar
          primary={
            needsMoreData
              ? {
                  icon: <RotateCcw className="h-6 w-6" strokeWidth={2} />,
                  label: t(lang, 'record.addMoreMonths'),
                  spokenLabel: t(lang, 'record.addMoreMonths'),
                  onClick: () => setCheckedReport(null),
                }
              : {
                  icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
                  label: t(lang, 'common.next'),
                  spokenLabel: t(lang, 'common.next'),
                  disabled: Boolean(imageTransactions) && !photoReviewed,
                  onClick: onNext,
                }
          }
          secondary={{
            label: t(lang, 'common.back'),
            spokenLabel: t(lang, 'common.back'),
            onClick: () => setCheckedReport(null),
          }}
        />
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'shop.title')}
        subtitle={t(lang, 'shop.subtitle')}
        icon={<FileUp className="h-6 w-6" strokeWidth={2} />}
      />

      {errorMessage && (
        <div className="relative z-10 -mt-6 space-y-2.5">
          <ErrorCard
            message={errorMessage}
            onRetry={() => {
              setErrorMessage(null);
              lastRetryRef.current?.();
            }}
            retryLabel={t(lang, 'common.tryAgain')}
            retrySpokenLabel={t(lang, 'common.tryAgain')}
            onBack={() => setErrorMessage(null)}
            backLabel={t(lang, 'common.back')}
            backSpokenLabel={t(lang, 'common.back')}
          />
          <SpeakButton
            label={t(lang, 'header.listenAgain')}
            spokenLabel={errorMessage}
            onClick={() => {
              simpleSpeech.unlock();
              void simpleSpeech.speak(errorMessage, lang);
            }}
            className="w-full"
          />
        </div>
      )}

      {/* Option 1: Use a sample shop (overlaps hero edge) */}
      <div className={`simple-card space-y-3 ${errorMessage ? '' : 'relative z-10 -mt-6'}`}>
        <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
          {t(lang, 'record.useSample')}
        </h2>
        <div className="space-y-2.5">
          {SIMPLE_SHOP_PRESETS.map((preset) => {
            const ui = PRESET_UI[preset.id];
            const Icon = ui.Icon;
            const title = t(lang, ui.titleKey);
            const subtitle = t(lang, ui.subKey);
            return (
              <PictureCard
                key={preset.id}
                picture={<Icon className="h-6 w-6 text-[var(--simple-brand-dark)]" strokeWidth={2} />}
                title={title}
                subtitle={subtitle}
                spokenLabel={`${title}. ${subtitle}`}
                selected={selectedShopId === preset.id}
                onClick={() => handleSelectPreset(preset)}
              />
            );
          })}
        </div>
      </div>

      {/* Upload text records or photo */}
      <div className="simple-card space-y-3">
        <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
          {t(lang, 'record.uploadOwn')}
        </h2>

        <div className="space-y-2 rounded-2xl border border-dashed border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] p-3.5">
          <div className="flex items-center gap-2 text-[17px] font-bold text-[var(--simple-ink)]">
            <FileSpreadsheet aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
            <span>{t(lang, 'record.formatTitle')}</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface)] p-2.5 font-mono text-[14px] text-[var(--simple-ink)]">
            <div className="font-bold">date,direction,amount,memo</div>
            <div className="text-[var(--simple-ink-muted)]">2026-04-01,CREDIT,450,Chai</div>
            <div className="text-[var(--simple-ink-muted)]">2026-04-02,DEBIT,180,Milk</div>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt,.pdf,text/csv,text/plain,application/pdf"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUploadFile(file);
            e.target.value = '';
          }}
        />

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleUploadFile(file, true);
            event.target.value = '';
          }}
        />

        <div className="space-y-3 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3.5">
          <p className="text-[14px] font-medium leading-snug text-[var(--simple-ink-muted)]">
            {t(lang, 'record.photoPrivacy')}
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 text-[17px] font-semibold text-[var(--simple-ink)]">
            <input
              type="checkbox"
              checked={photoConsent}
              onChange={(event) => setPhotoConsent(event.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-[var(--simple-brand)]"
            />
            <span>{t(lang, 'record.photoConsent')}</span>
          </label>
          <PictureCard
            compact
            picture={<Camera className="h-6 w-6 text-[var(--simple-brand-dark)]" strokeWidth={2} />}
            title={t(lang, 'record.photoUpload')}
            subtitle={t(lang, 'record.photoUploadHint')}
            spokenLabel={`${t(lang, 'record.photoUpload')}. ${t(lang, 'record.photoUploadHint')}`}
            disabled={!photoConsent}
            onClick={() => imageInputRef.current?.click()}
          />
        </div>

        <PictureCard
          compact
          picture={<FileUp className="h-6 w-6 text-[var(--simple-brand-dark)]" strokeWidth={2} />}
          title={t(lang, 'record.uploadOwn')}
          subtitle={t(lang, 'record.uploadSub')}
          spokenLabel={`${t(lang, 'record.uploadOwn')}. ${t(lang, 'record.uploadSub')}`}
          selected={selectedShopId === 'uploaded'}
          onClick={() => fileInputRef.current?.click()}
        />

        <BigButton
          icon={<Download className="h-6 w-6" strokeWidth={2} />}
          label={t(lang, 'record.downloadSample')}
          spokenLabel={t(lang, 'record.downloadSample')}
          variant="secondary"
          onClick={handleDownloadSample}
        />
      </div>

      <BottomActionBar
        secondary={{
          label: t(lang, 'common.back'),
          spokenLabel: t(lang, 'common.back'),
          onClick: onBack,
        }}
      />
    </section>
  );
};
