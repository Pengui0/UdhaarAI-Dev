import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Camera,
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RotateCcw,
  Search,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode, UPITransaction } from '../../types';
import { SIMPLE_SHOP_PRESETS, ShopPreset } from '../../data/shopPresets';
import { ApiServiceError, apiService, type ParsedStatementResult } from '../../services/api';
import { buildReportFromParsedStatement } from '../../services/statementReportAdapter';
import testKiranaRaw from '../../../samples/test-kirana-4months.csv?raw';
import { precheckStatementUpload } from '../csvPrecheck';
import {
  buildFlatLedgerRows,
  computeBankingSummaryMetrics,
  computeWindowSlice,
  filterLedgerTransactions,
  getRecordResultBanner,
  maskAccountLast4,
  sanitizeLast4Digits,
  toServerTransactionsWithOverride,
  type LedgerCategory,
  type LedgerFilterChip,
} from '../ledgerController';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import type { SimpleAboutShop, SimpleAccountDetails } from '../types';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { ErrorCard } from '../components/ErrorCard';
import { PictureCard } from '../components/PictureCard';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';

export interface RecordScreenProps {
  lang: LanguageCode;
  about?: SimpleAboutShop;
  initialReport?: CashflowReportData | null;
  accountDetails?: SimpleAccountDetails;
  onAccountDetailsChange?: (next: SimpleAccountDetails) => void;
  selectedShopId: string | null;
  onConsumeConsent?: () => { version: string; timestamp: string } | undefined;
  onShopParsed: (report: CashflowReportData, shopId: string) => void;
  onNext: () => void;
  onBack: () => void;
}

type StageStatus = 'pending' | 'active' | 'done';
interface ReadingStages {
  read: StageStatus;
  understand: StageStatus;
  history: StageStatus;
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

const CATEGORY_LABEL_KEYS: Record<LedgerCategory, SimpleStringKey> = {
  CUSTOMER_QR_INFLOW: 'record.catQrSales',
  SUPPLIER_OUTFLOW: 'record.catSupplier',
  RENT: 'record.catRent',
  UTILITY_EXPENSE: 'record.catBills',
  PERSONAL_TRANSFER: 'record.catPersonal',
};

const FILTER_OPTIONS: Array<{ id: LedgerFilterChip; labelKey: SimpleStringKey }> = [
  { id: 'ALL', labelKey: 'record.filterAll' },
  { id: 'INFLOW', labelKey: 'record.filterIn' },
  { id: 'OUTFLOW', labelKey: 'record.filterOut' },
  { id: 'SUPPLIER_OUTFLOW', labelKey: 'record.filterSupplier' },
  { id: 'RENT', labelKey: 'record.filterRent' },
  { id: 'UTILITY_EXPENSE', labelKey: 'record.filterBills' },
  { id: 'PERSONAL_TRANSFER', labelKey: 'record.filterPersonal' },
];

const LEDGER_ROW_HEIGHT = 68;
const LEDGER_VIEWPORT_HEIGHT = 340;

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
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error('image_encode_error'))),
        'image/jpeg',
        0.88
      );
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
  initialReport = null,
  accountDetails,
  onAccountDetailsChange,
  selectedShopId,
  onConsumeConsent,
  onShopParsed,
  onNext,
  onBack,
}) => {
  const [checkedReport, setCheckedReport] = useState<CashflowReportData | null>(initialReport);
  const [activeShopId, setActiveShopId] = useState<string>(selectedShopId || 'uploaded');
  const [isLoading, setIsLoading] = useState(false);
  const [stages, setStages] = useState<ReadingStages>({
    read: 'pending',
    understand: 'pending',
    history: 'pending',
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [imageTransactions, setImageTransactions] =
    useState<NonNullable<ParsedStatementResult['transactions']> | null>(null);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [photoReviewed, setPhotoReviewed] = useState(false);

  // Ledger state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<LedgerFilterChip>('ALL');
  const [scrollTop, setScrollTop] = useState(0);
  const [selectedTxn, setSelectedTxn] = useState<UPITransaction | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [showRejectedModal, setShowRejectedModal] = useState(false);

  const localAccount: SimpleAccountDetails = accountDetails ?? {
    accountType: 'current',
    bankLabel: '',
    accountHolderName: about?.ownerName || '',
    last4Digits: '',
  };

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

  const runStagedParse = useCallback(
    async (
      id: string,
      execute: (markStage: (stage: keyof ReadingStages, state: StageStatus) => void) => Promise<CashflowReportData>
    ) => {
      setErrorMessage(null);
      setIsLoading(true);
      setCheckedReport(null);
      setSelectedTxn(null);
      setSearchQuery('');
      setActiveFilter('ALL');
      setScrollTop(0);
      setStages({ read: 'active', understand: 'pending', history: 'pending' });
      if (id !== 'uploaded-image') {
        setImageTransactions(null);
        setPhotoReviewed(false);
      }
      speakIfUnlocked(t(lang, 'record.readingTitle'));

      const markStage = (stage: keyof ReadingStages, state: StageStatus) => {
        setStages((prev) => ({ ...prev, [stage]: state }));
      };

      try {
        const report = await execute(markStage);
        setStages({ read: 'done', understand: 'done', history: 'done' });
        setActiveShopId(id);
        setCheckedReport(report);
        onShopParsed(report, id);
      } catch (err: unknown) {
        const apiErr = err instanceof ApiServiceError ? err : null;
        const msg =
          apiErr?.code === 'INSUFFICIENT_TRANSACTIONS'
            ? t(lang, 'error.statementTooShort')
            : apiErr?.code === 'IMAGE_READER_NOT_CONFIGURED' ||
                apiErr?.code?.startsWith('IMAGE_') ||
                apiErr?.code === 'INSUFFICIENT_IMAGE_TRANSACTIONS'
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
        void runStagedParse(preset.id, async (markStage) => {
          markStage('read', 'done');
          markStage('understand', 'active');
          const parsed = await apiService.parseStatement(
            preset.rawCsv,
            preset.fileName,
            'text/csv',
            onConsumeConsent?.()
          );
          markStage('understand', 'done');
          markStage('history', 'active');
          const report = buildReportFromParsedStatement(
            parsed,
            customName || preset.shopName,
            about?.ownerName?.trim() || preset.merchantName,
            lang
          );
          markStage('history', 'done');
          return report;
        });
      lastRetryRef.current = action;
      action();
    },
    [about?.ownerName, about?.shopName, lang, onConsumeConsent, runStagedParse]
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
      const task = async (markStage: (s: keyof ReadingStages, v: StageStatus) => void) => {
        const image = await prepareStatementImage(file);
        markStage('read', 'done');
        markStage('understand', 'active');
        const parsed = await apiService.parseStatementImage(
          image.imageBase64,
          image.mimeType,
          file.name,
          onConsumeConsent?.()
        );
        markStage('understand', 'done');
        markStage('history', 'active');
        setImageTransactions(parsed.transactions || []);
        setPhotoReviewed(false);
        const customName = about?.shopName?.trim() || about?.ownerName?.trim();
        const report = buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
        markStage('history', 'done');
        return report;
      };
      lastRetryRef.current = () => void runStagedParse('uploaded-image', task);
      await runStagedParse('uploaded-image', task);
      return;
    }

    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText =
      /\.(csv|txt)$/i.test(file.name) || file.type === 'text/csv' || file.type === 'text/plain';
    if ((!isText && !isPdf) || file.size > 10 * 1024 * 1024) {
      const msg = t(lang, 'record.errFileType');
      setErrorMessage(msg);
      speakIfUnlocked(msg);
      return;
    }

    if (isPdf) {
      const customName = about?.shopName?.trim() || about?.ownerName?.trim();
      const task = async (markStage: (s: keyof ReadingStages, v: StageStatus) => void) => {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read_error'));
          reader.readAsDataURL(file);
        });
        markStage('read', 'done');
        markStage('understand', 'active');
        const parsed = await apiService.parsePdfStatement(
          dataUrl.slice(dataUrl.indexOf(',') + 1),
          file.name,
          file.type || 'application/pdf',
          onConsumeConsent?.()
        );
        markStage('understand', 'done');
        markStage('history', 'active');
        const report = buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
        markStage('history', 'done');
        return report;
      };
      lastRetryRef.current = () => void runStagedParse('uploaded-pdf', task);
      await runStagedParse('uploaded-pdf', task);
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

    const precheck = precheckStatementUpload(rawText);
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
      void runStagedParse('uploaded', async (markStage) => {
        markStage('read', 'done');
        markStage('understand', 'active');
        const parsed = await apiService.parseStatement(
          rawText,
          file.name,
          file.type || 'text/csv',
          onConsumeConsent?.()
        );
        markStage('understand', 'done');
        markStage('history', 'active');
        const report = buildReportFromParsedStatement(
          parsed,
          customName || file.name.replace(/\.[^.]+$/, ''),
          about?.ownerName?.trim() || t(lang, 'about.defaultShopName'),
          lang
        );
        markStage('history', 'done');
        return report;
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

  const handleChangeCategory = async (txn: UPITransaction, newCategory: LedgerCategory) => {
    if (!checkedReport || isRecalculating || txn.category === newCategory) {
      setSelectedTxn(null);
      return;
    }
    setIsRecalculating(true);
    try {
      const payloadTxns = toServerTransactionsWithOverride(
        checkedReport.persona.transactions,
        txn.id,
        newCategory
      );
      const rawStats = checkedReport.parseReport
        ? {
            totalRows: checkedReport.parseReport.totalRows,
            duplicatesRemoved: checkedReport.parseReport.duplicatesRemoved,
            rejectedRows: checkedReport.parseReport.rejectedRows,
          }
        : undefined;
      const updated = await apiService.recalculateStatement(payloadTxns, rawStats);
      const rebuilt = buildReportFromParsedStatement(
        updated,
        checkedReport.persona.shopName,
        checkedReport.persona.name,
        lang
      );
      setCheckedReport(rebuilt);
      onShopParsed(rebuilt, activeShopId);
      setSelectedTxn(null);
    } catch {
      setErrorMessage(t(lang, 'error.generic'));
    } finally {
      setIsRecalculating(false);
    }
  };

  const filteredTxns = useMemo(
    () =>
      checkedReport
        ? filterLedgerTransactions(checkedReport.persona.transactions, activeFilter, searchQuery)
        : [],
    [activeFilter, checkedReport, searchQuery]
  );

  const flatRows = useMemo(() => buildFlatLedgerRows(filteredTxns), [filteredTxns]);
  const windowSlice = useMemo(
    () =>
      computeWindowSlice(
        flatRows.length,
        scrollTop,
        LEDGER_VIEWPORT_HEIGHT,
        LEDGER_ROW_HEIGHT,
        6
      ),
    [flatRows.length, scrollTop]
  );
  const visibleFlatRows = useMemo(
    () => flatRows.slice(windowSlice.startIndex, windowSlice.endIndex),
    [flatRows, windowSlice.endIndex, windowSlice.startIndex]
  );

  // State 2: Real-stage Reading progress card (no fake timers)
  if (isLoading) {
    const stageRows: Array<{ key: keyof ReadingStages; label: string; status: StageStatus }> = [
      { key: 'read', label: t(lang, 'record.stageRead'), status: stages.read },
      { key: 'understand', label: t(lang, 'record.stageUnderstand'), status: stages.understand },
      { key: 'history', label: t(lang, 'record.stageHistory'), status: stages.history },
    ];

    return (
      <section aria-busy="true" className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={t(lang, 'record.readingTitle')}
          subtitle={t(lang, 'shop.subtitle')}
          icon={<FileSpreadsheet className="h-6 w-6" strokeWidth={2} />}
        />

        <div className="simple-card relative z-10 -mt-6 space-y-3">
          {stageRows.map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-3 text-[17px] font-bold text-[var(--simple-ink)]"
            >
              <span className="flex items-center gap-2.5">
                {row.status === 'done' ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-[var(--simple-success)]"
                    strokeWidth={2}
                  />
                ) : row.status === 'active' ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 animate-spin text-[var(--simple-brand)]"
                    strokeWidth={2}
                  />
                ) : (
                  <Clock
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-[var(--simple-ink-muted)]"
                    strokeWidth={2}
                  />
                )}
                <span>{row.label}</span>
              </span>
              <span className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">
                {row.status === 'done'
                  ? t(lang, 'record.stageDone')
                  : row.status === 'active'
                    ? t(lang, 'record.stageWorking')
                    : ''}
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // State 3: Banking Summary + Data Quality + Windowed Ledger + Result Strip
  if (checkedReport && !errorMessage) {
    const summary = computeBankingSummaryMetrics(checkedReport);
    const resultBanner = getRecordResultBanner(checkedReport);
    const maskedDigits = maskAccountLast4(localAccount.last4Digits);
    const periodHeading =
      summary.periodStartLabel && summary.periodEndLabel
        ? summary.periodStartLabel === summary.periodEndLabel
          ? summary.periodStartLabel
          : t(lang, 'record.summaryPeriod', {
              start: summary.periodStartLabel,
              end: summary.periodEndLabel,
            })
        : t(lang, 'record.monthsFound', { count: summary.monthsCovered });
    const rejectedList = checkedReport.parseReport?.rejectedRows ?? [];
    const spokenCheckSummary = `${periodHeading}. ${t(lang, 'record.summaryPayments', {
      count: summary.paymentCount,
    })}. ${t(lang, 'record.summaryAvgIn')} ${formatSimpleRupees(summary.avgMonthlyIn)}.`;

    return (
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={periodHeading}
          subtitle={t(lang, 'record.summaryPayments', { count: summary.paymentCount })}
          icon={<FileSpreadsheet className="h-6 w-6" strokeWidth={2} />}
        />

        {imageTransactions && (
          <div className="simple-card relative z-10 -mt-6 space-y-3">
            <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
              {t(lang, 'record.photoReviewTitle')}
            </h2>
            <p className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'record.photoReviewHint')}
            </p>
            <div className="max-h-60 space-y-2 overflow-auto">
              {imageTransactions.map((txn, index) => (
                <div
                  key={`${txn.id}-${index}`}
                  className="grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl bg-[var(--simple-surface-alt)] p-2.5 text-[14px]"
                >
                  <span className="font-semibold">{txn.date}</span>
                  <span className="min-w-0 break-words">{txn.memo}</span>
                  <span className="simple-amount">
                    {txn.direction === 'CREDIT' ? '+' : '-'}
                    {formatSimpleRupees(txn.amount)}
                  </span>
                </div>
              ))}
            </div>
            <label className="simple-tap-target flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--simple-border)] p-3 text-[17px] font-bold text-[var(--simple-ink)]">
              <input
                type="checkbox"
                checked={photoReviewed}
                onChange={(event) => setPhotoReviewed(event.target.checked)}
                className="h-6 w-6 shrink-0 accent-[var(--simple-brand)]"
              />
              <span>{t(lang, 'record.photoReviewConfirm')}</span>
            </label>
          </div>
        )}

        {/* Banking Summary Card */}
        <div
          className={`simple-card space-y-3 ${imageTransactions ? '' : 'relative z-10 -mt-6'}`}
        >
          {(localAccount.bankLabel.trim() || maskedDigits) && (
            <div className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-[var(--simple-ink-muted)]">
              <Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--simple-brand)]" />
              <span>
                {[
                  localAccount.bankLabel.trim(),
                  localAccount.accountType === 'current'
                    ? t(lang, 'record.accountCurrent')
                    : t(lang, 'record.accountSavings'),
                  maskedDigits,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--simple-border)] bg-[var(--simple-green-bg)] p-3">
              <p className="text-[13px] font-bold text-[var(--simple-success)]">
                {t(lang, 'record.summaryTotalIn')}
              </p>
              <p className="simple-amount mt-0.5 text-[20px] font-extrabold text-[var(--simple-ink)]">
                {formatSimpleRupees(summary.totalIn)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3">
              <p className="text-[13px] font-bold text-[var(--simple-ink-muted)]">
                {t(lang, 'record.summaryTotalOut')}
              </p>
              <p className="simple-amount mt-0.5 text-[20px] font-extrabold text-[var(--simple-ink)]">
                {formatSimpleRupees(summary.totalOut)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-2.5">
            <span className="text-[15px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'record.summaryAvgIn')}
            </span>
            <span className="simple-amount text-[20px] font-extrabold text-[var(--simple-ink)]">
              {formatSimpleRupees(summary.avgMonthlyIn)}
            </span>
          </div>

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

        {/* Data Quality Card backed by ParseReport */}
        <div className="simple-card space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-extrabold text-[var(--simple-ink)]">
              {t(lang, 'record.qualityTitle')}
            </h2>
            {summary.skippedCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRejectedModal(true)}
                className="min-h-[48px] min-w-[48px] cursor-pointer rounded-xl border border-[var(--simple-warn)] px-3.5 py-2 text-[14px] font-bold text-[var(--simple-warn)] hover:bg-[var(--simple-amber-bg)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
              >
                {t(lang, 'record.seeWhy')}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-[14px] font-bold">
            <span className="rounded-lg border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-2.5 py-1 text-[var(--simple-ink)]">
              {t(lang, 'record.qualityMonths', { count: summary.monthsCovered })}
            </span>
            <span className="rounded-lg border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-2.5 py-1 text-[var(--simple-ink)]">
              {t(lang, 'record.qualityGaps', { count: summary.gapCount })}
            </span>
            <span
              className={`rounded-lg border px-2.5 py-1 ${
                summary.skippedCount > 0
                  ? 'border-[var(--simple-warn)] bg-[var(--simple-amber-bg)] text-[var(--simple-warn)]'
                  : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
              }`}
            >
              {t(lang, 'record.qualitySkipped', { count: summary.skippedCount })}
            </span>
            <span className="rounded-lg border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-2.5 py-1 text-[var(--simple-ink)]">
              {t(lang, 'record.qualityDuplicates', { count: summary.duplicatesRemoved })}
            </span>
            <span className="rounded-lg border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-2.5 py-1 text-[var(--simple-ink)]">
              {t(lang, 'record.qualitySelf', { count: summary.selfTransfersExcluded })}
            </span>
          </div>
        </div>

        {/* Payments Ledger Card (search + filters + windowed sticky list) */}
        <div className="simple-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-extrabold text-[var(--simple-ink)]">
              {t(lang, 'record.ledgerTitle')}
            </h2>
            <span className="text-[14px] font-bold text-[var(--simple-ink-muted)]">
              {filteredTxns.length}
            </span>
          </div>

          <label className="relative block">
            <span className="sr-only">{t(lang, 'record.ledgerSearch')}</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--simple-ink-muted)]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setScrollTop(0);
              }}
              placeholder={t(lang, 'record.ledgerSearch')}
              className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] py-2.5 pr-4 pl-10 text-[16px] font-semibold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            />
          </label>

          <div className="flex flex-wrap gap-2 pb-1">
            {FILTER_OPTIONS.map((opt) => {
              const selected = activeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setActiveFilter(opt.id);
                    setScrollTop(0);
                  }}
                  className={`min-h-[48px] min-w-[60px] shrink-0 cursor-pointer rounded-full border px-4 py-2 text-[14px] font-bold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                    selected
                      ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                      : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
                  }`}
                >
                  {t(lang, opt.labelKey)}
                </button>
              );
            })}
          </div>

          {flatRows.length === 0 ? (
            <p className="py-6 text-center text-[16px] font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'record.ledgerEmpty')}
            </p>
          ) : (
            <div
              style={{ height: LEDGER_VIEWPORT_HEIGHT }}
              onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
              className="overflow-y-auto rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)]"
            >
              <div style={{ height: windowSlice.topSpacerPx }} aria-hidden="true" />
              {visibleFlatRows.map((row) =>
                row.kind === 'header' ? (
                  <div
                    key={row.key}
                    style={{ height: LEDGER_ROW_HEIGHT }}
                    className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--simple-border)] bg-[var(--simple-surface)] px-3 text-[14px] font-extrabold text-[var(--simple-ink)]"
                  >
                    <span className="flex items-center gap-1.5">
                      <Calendar aria-hidden="true" className="h-4 w-4 text-[var(--simple-brand)]" />
                      <span>{row.date}</span>
                    </span>
                    <span className="text-[13px] font-semibold text-[var(--simple-ink-muted)]">
                      {row.count}
                    </span>
                  </div>
                ) : (
                  <button
                    key={row.key}
                    type="button"
                    style={{ height: LEDGER_ROW_HEIGHT }}
                    onClick={() => setSelectedTxn(row.txn)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 text-left hover:bg-[var(--simple-surface)] focus-visible:outline-4 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--simple-ink)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px] font-bold text-[var(--simple-ink)]">
                        {row.txn.counterparty}
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-[var(--simple-surface)] px-2 py-0.5 text-[12px] font-bold text-[var(--simple-ink-muted)]">
                        <Tag aria-hidden="true" className="h-3 w-3" />
                        <span>{t(lang, CATEGORY_LABEL_KEYS[row.txn.category])}</span>
                      </div>
                    </div>
                    <span
                      className={`simple-amount shrink-0 text-[16px] font-extrabold ${
                        row.txn.direction === 'INFLOW'
                          ? 'text-[var(--simple-success)]'
                          : 'text-[var(--simple-ink)]'
                      }`}
                    >
                      {row.txn.direction === 'INFLOW' ? '+' : '-'}
                      {formatSimpleRupees(row.txn.amount)}
                    </span>
                  </button>
                )
              )}
              <div style={{ height: windowSlice.bottomSpacerPx }} aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Result Strip */}
        <div
          role="status"
          className={`simple-card space-y-1 border-2 ${
            resultBanner.tone === 'green'
              ? 'border-[var(--simple-success)] bg-[var(--simple-green-bg)] text-[var(--simple-success)]'
              : resultBanner.tone === 'amber'
                ? 'border-[var(--simple-warn)] bg-[var(--simple-amber-bg)] text-[var(--simple-warn)]'
                : 'border-[var(--simple-danger)] bg-[var(--simple-red-bg)] text-[var(--simple-danger)]'
          }`}
        >
          <div className="flex items-center gap-2.5 text-[18px] font-extrabold">
            {resultBanner.tone === 'green' ? (
              <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            ) : resultBanner.tone === 'amber' ? (
              <Clock aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            ) : (
              <XCircle aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            )}
            <span>
              {resultBanner.status === 'COMPLETE'
                ? t(lang, 'record.statusComplete')
                : resultBanner.status === 'ADD_MONTHS'
                  ? t(lang, 'record.statusAddMonths')
                  : t(lang, 'record.statusFixRows')}
            </span>
          </div>
          {resultBanner.missingMonths > 0 && (
            <p className="text-[15px] font-bold text-[var(--simple-ink)]">
              {t(lang, 'record.missingMonthsNeed', { count: resultBanner.missingMonths })}
            </p>
          )}
          {resultBanner.missingCredits > 0 && (
            <p className="text-[15px] font-bold text-[var(--simple-ink)]">
              {t(lang, 'record.missingCreditsNeed', { count: resultBanner.missingCredits })}
            </p>
          )}
          {resultBanner.status === 'FIX_ROWS' && resultBanner.rejectedCount > 0 && (
            <p className="text-[15px] font-bold text-[var(--simple-ink)]">
              {t(lang, 'record.fixSkippedHint', { count: resultBanner.rejectedCount })}
            </p>
          )}
        </div>

        {/* Rejected Rows Modal ("See why") */}
        {showRejectedModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="simple-rejected-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--simple-ink)]/50 p-3 sm:items-center"
          >
            <div className="max-h-[80vh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-[var(--simple-border)] bg-[var(--simple-surface)] p-5 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <h3 id="simple-rejected-title" className="text-[20px] font-extrabold text-[var(--simple-ink)]">
                  {t(lang, 'record.rejectedTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRejectedModal(false)}
                  aria-label={t(lang, 'common.close')}
                  className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--simple-border)] text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ul className="space-y-2">
                {rejectedList.map((item) => (
                  <li
                    key={`${item.line}-${item.reason}`}
                    className="rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3 text-[14px]"
                  >
                    <p className="font-bold text-[var(--simple-danger)]">
                      {t(lang, 'record.rejectedRowLine', { line: item.line, reason: item.reason })}
                    </p>
                    <p className="mt-1 truncate font-mono text-[12px] text-[var(--simple-ink-muted)]">
                      {item.rawLine}
                    </p>
                  </li>
                ))}
              </ul>
              <BigButton
                icon={<X className="h-5 w-5" />}
                label={t(lang, 'common.close')}
                spokenLabel={t(lang, 'common.close')}
                variant="secondary"
                onClick={() => setShowRejectedModal(false)}
              />
            </div>
          </div>
        )}

        {/* Transaction Detail & Change Category Modal */}
        {selectedTxn && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="simple-txn-detail-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--simple-ink)]/50 p-3 sm:items-center"
          >
            <div className="max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-[var(--simple-border)] bg-[var(--simple-surface)] p-5 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <h3 id="simple-txn-detail-title" className="text-[20px] font-extrabold text-[var(--simple-ink)]">
                  {t(lang, 'record.txnDetailTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedTxn(null)}
                  aria-label={t(lang, 'common.close')}
                  className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--simple-border)] text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[17px] font-extrabold text-[var(--simple-ink)]">
                    {selectedTxn.counterparty}
                  </span>
                  <span
                    className={`simple-amount text-[18px] font-extrabold ${
                      selectedTxn.direction === 'INFLOW'
                        ? 'text-[var(--simple-success)]'
                        : 'text-[var(--simple-ink)]'
                    }`}
                  >
                    {selectedTxn.direction === 'INFLOW' ? '+' : '-'}
                    {formatSimpleRupees(selectedTxn.amount)}
                  </span>
                </div>
                <p className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">
                  {selectedTxn.timestamp}
                </p>
                <p className="pt-1 text-[13px] font-bold text-[var(--simple-ink-muted)]">
                  {t(lang, 'record.txnOriginalNote')}
                </p>
                <p className="break-words font-mono text-[13px] text-[var(--simple-ink)]">
                  {selectedTxn.memo || selectedTxn.counterparty}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[16px] font-extrabold text-[var(--simple-ink)]">
                  {isRecalculating ? t(lang, 'record.recalculating') : t(lang, 'record.changeCategory')}
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {(Object.keys(CATEGORY_LABEL_KEYS) as LedgerCategory[]).map((cat) => {
                    const active = selectedTxn.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        disabled={isRecalculating}
                        aria-pressed={active}
                        onClick={() => void handleChangeCategory(selectedTxn, cat)}
                        className={`simple-tap-target flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-[16px] font-bold ${
                          active
                            ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                            : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
                        }`}
                      >
                        <span>{t(lang, CATEGORY_LABEL_KEYS[cat])}</span>
                        {active && <CheckCircle2 className="h-5 w-5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        <BottomActionBar
          primary={
            resultBanner.status === 'COMPLETE'
              ? {
                  icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
                  label: t(lang, 'common.next'),
                  spokenLabel: t(lang, 'common.next'),
                  disabled: Boolean(imageTransactions) && !photoReviewed,
                  onClick: onNext,
                }
              : resultBanner.status === 'FIX_ROWS'
                ? {
                    icon: <AlertCircle className="h-6 w-6" strokeWidth={2} />,
                    label: t(lang, 'record.statusFixRows'),
                    spokenLabel: t(lang, 'record.statusFixRows'),
                    onClick: () =>
                      rejectedList.length > 0 ? setShowRejectedModal(true) : setCheckedReport(null),
                  }
                : {
                    icon: <RotateCcw className="h-6 w-6" strokeWidth={2} />,
                    label: t(lang, 'record.addMoreMonths'),
                    spokenLabel: t(lang, 'record.addMoreMonths'),
                    onClick: () => setCheckedReport(null),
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

  // State 1: Source Intake + Optional Session Account Details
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

      {/* Tile 1: Upload Statement + Format Example Table */}
      <div className={`simple-card space-y-3 ${errorMessage ? '' : 'relative z-10 -mt-6'}`}>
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

        <PictureCard
          picture={<FileUp className="h-6 w-6 text-[var(--simple-brand-dark)]" strokeWidth={2} />}
          title={t(lang, 'record.uploadStatement')}
          subtitle={t(lang, 'record.uploadSub')}
          spokenLabel={`${t(lang, 'record.uploadStatement')}. ${t(lang, 'record.uploadSub')}`}
          selected={selectedShopId === 'uploaded'}
          onClick={() => fileInputRef.current?.click()}
        />

        {/* Compact accepted format example table */}
        <div className="space-y-2 rounded-2xl border border-dashed border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] p-3">
          <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--simple-ink)]">
            <FileSpreadsheet aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--simple-brand)]" />
            <span>{t(lang, 'record.formatTitle')}</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface)]">
            <table className="w-full table-fixed text-left text-[11px] text-[var(--simple-ink)] sm:text-[13px]">
              <thead className="border-b border-[var(--simple-border)] bg-[var(--simple-surface-alt)] font-bold">
                <tr>
                  <th className="w-[30%] px-1.5 py-1.5">{t(lang, 'record.exampleColDate')}</th>
                  <th className="w-[26%] px-1.5 py-1.5">{t(lang, 'record.exampleColInOut')}</th>
                  <th className="w-[22%] px-1.5 py-1.5">{t(lang, 'record.exampleColAmount')}</th>
                  <th className="w-[22%] px-1.5 py-1.5">{t(lang, 'record.exampleColNote')}</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                <tr className="border-b border-[var(--simple-border)]">
                  <td className="px-1.5 py-1.5">2026-04-01</td>
                  <td className="px-1.5 py-1.5 text-[var(--simple-success)]">{t(lang, 'record.exampleIn')}</td>
                  <td className="simple-amount px-1.5 py-1.5">450</td>
                  <td className="px-1.5 py-1.5">Chai</td>
                </tr>
                <tr>
                  <td className="px-1.5 py-1.5">2026-04-02</td>
                  <td className="px-1.5 py-1.5">{t(lang, 'record.exampleOut')}</td>
                  <td className="simple-amount px-1.5 py-1.5">180</td>
                  <td className="px-1.5 py-1.5">Milk</td>
                </tr>
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 px-1 text-[15px] font-bold text-[var(--simple-brand)] underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            <span>{t(lang, 'record.downloadSample')}</span>
          </button>
        </div>
      </div>

      {/* Tile 2: Use a sample shop */}
      <div className="simple-card space-y-3">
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
                compact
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

      {/* Optional Account Details (session only, masked last 4 digits) */}
      <div className="simple-card space-y-3">
        <div>
          <h2 className="text-[18px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'record.accountDetailsTitle')}
          </h2>
          <p className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">
            {t(lang, 'record.accountSessionHint')}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="simple-label text-[var(--simple-ink)]">
            {t(lang, 'record.accountTypeLabel')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(['current', 'savings'] as const).map((type) => {
              const active = localAccount.accountType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onAccountDetailsChange?.({ ...localAccount, accountType: type })
                  }
                  className={`simple-tap-target cursor-pointer rounded-[var(--simple-radius-btn)] border px-3 py-2.5 text-[16px] font-bold ${
                    active
                      ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                      : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
                  }`}
                >
                  {t(lang, type === 'current' ? 'record.accountCurrent' : 'record.accountSavings')}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="simple-label text-[var(--simple-ink)]">{t(lang, 'record.bankLabel')}</span>
          <input
            type="text"
            value={localAccount.bankLabel}
            onChange={(e) =>
              onAccountDetailsChange?.({ ...localAccount, bankLabel: e.target.value })
            }
            placeholder={t(lang, 'record.bankPlaceholder')}
            className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-2.5 text-[16px] font-semibold text-[var(--simple-ink)]"
          />
        </label>

        <label className="block space-y-1">
          <span className="simple-label text-[var(--simple-ink)]">
            {t(lang, 'record.accountHolderLabel')}
          </span>
          <input
            type="text"
            value={localAccount.accountHolderName}
            onChange={(e) =>
              onAccountDetailsChange?.({ ...localAccount, accountHolderName: e.target.value })
            }
            placeholder={t(lang, 'record.accountHolderPlaceholder')}
            className="simple-tap-target w-full rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-2.5 text-[16px] font-semibold text-[var(--simple-ink)]"
          />
        </label>

        <label className="block space-y-1">
          <span className="simple-label text-[var(--simple-ink)]">
            {t(lang, 'record.last4Label')}
          </span>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[18px] font-bold text-[var(--simple-ink-muted)]">
              ****
            </span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={localAccount.last4Digits}
              onChange={(e) =>
                onAccountDetailsChange?.({
                  ...localAccount,
                  last4Digits: sanitizeLast4Digits(e.target.value),
                })
              }
              placeholder={t(lang, 'record.last4Placeholder')}
              className="simple-tap-target w-32 rounded-[var(--simple-radius-btn)] border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-2.5 font-mono text-[18px] font-bold tracking-widest text-[var(--simple-ink)]"
            />
          </div>
          <p className="text-[13px] font-semibold text-[var(--simple-ink-muted)]">
            {t(lang, 'record.last4NeverFull')}
          </p>
        </label>
      </div>

      {/* Optional Statement Photo */}
      <div className="simple-card space-y-3">
        <p className="text-[14px] font-medium leading-snug text-[var(--simple-ink-muted)]">
          {t(lang, 'record.photoPrivacy')}
        </p>
        <label className="simple-tap-target flex cursor-pointer items-center gap-2.5 text-[16px] font-semibold text-[var(--simple-ink)]">
          <input
            type="checkbox"
            checked={photoConsent}
            onChange={(event) => setPhotoConsent(event.target.checked)}
            className="h-5 w-5 shrink-0 accent-[var(--simple-brand)]"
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
