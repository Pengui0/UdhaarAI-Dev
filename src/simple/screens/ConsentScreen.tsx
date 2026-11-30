import React, { useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Info,
  KeyRound,
  Share2,
  SlidersHorizontal,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { LanguageCode } from '../../types';
import { apiService } from '../../services/api';
import { canAcceptConsent, runDeleteMyRecord } from '../consentController';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';

export interface ConsentScreenProps {
  lang: LanguageCode;
  initialConsented?: boolean;
  onAgree: () => void;
  onNoThanks: () => void;
  onDataDeleted?: () => void;
}

export const ConsentScreen: React.FC<ConsentScreenProps> = ({
  lang,
  initialConsented = false,
  onAgree,
  onNoThanks,
  onDataDeleted,
}) => {
  const [understoodReadAndKept, setUnderstoodReadAndKept] = useState(initialConsented);
  const [agreedToContinue, setAgreedToContinue] = useState(initialConsented);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState<'idle' | 'deleted' | 'error'>('idle');

  const canProceed = canAcceptConsent(understoodReadAndKept, agreedToContinue);

  const spokenSummary = [
    t(lang, 'consent.heroTitle'),
    t(lang, 'consent.heroSubtitle'),
    t(lang, 'consent.readTitle'),
    t(lang, 'consent.readScopeNote'),
    t(lang, 'consent.notDoTitle'),
    t(lang, 'consent.notDoPin'),
    t(lang, 'consent.notDoMove'),
    t(lang, 'consent.notDoShare'),
    t(lang, 'consent.keepTitle'),
    t(lang, 'consent.keepMemory'),
    t(lang, 'consent.keepServer'),
    t(lang, 'consent.keepBrowser'),
    t(lang, 'consent.controlTitle'),
    t(lang, 'consent.controlStop'),
    t(lang, 'consent.controlDelete'),
    t(lang, 'consent.prototypeNotice'),
  ].join('. ');

  const handleListen = () => {
    simpleSpeech.unlock();
    void simpleSpeech.speak(spokenSummary, lang);
  };

  const handleDeleteRecord = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteStatus('idle');
    simpleSpeech.unlock();

    try {
      const ok = await runDeleteMyRecord(
        () => apiService.deleteMyData(),
        () => {
          setUnderstoodReadAndKept(false);
          setAgreedToContinue(false);
          onDataDeleted?.();
        }
      );
      setDeleteStatus(ok ? 'deleted' : 'error');
      void simpleSpeech.speak(
        t(lang, ok ? 'consent.deletedOk' : 'consent.deleteFailed'),
        lang
      );
    } catch {
      setDeleteStatus('error');
      void simpleSpeech.speak(t(lang, 'consent.deleteFailed'), lang);
    } finally {
      setIsDeleting(false);
    }
  };

  const readItems = [
    { id: 'date', Icon: Calendar, text: t(lang, 'consent.readItemDate') },
    { id: 'amount', Icon: IndianRupee, text: t(lang, 'consent.readItemAmount') },
    { id: 'dir', Icon: ArrowUpDown, text: t(lang, 'consent.readItemDirection') },
    { id: 'note', Icon: FileSpreadsheet, text: t(lang, 'consent.readItemNote') },
  ];

  const notDoItems = [
    { id: 'pin', Icon: KeyRound, text: t(lang, 'consent.notDoPin') },
    { id: 'move', Icon: Wallet, text: t(lang, 'consent.notDoMove') },
    { id: 'share', Icon: Share2, text: t(lang, 'consent.notDoShare') },
  ];

  return (
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'consent.heroTitle')}
        subtitle={t(lang, 'consent.heroSubtitle')}
        icon={<FileText className="h-6 w-6" strokeWidth={2} />}
      />

      {/* 1. What we will read (overlapping hero edge) */}
      <div className="simple-card relative z-10 -mt-6 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <FileText
            aria-hidden="true"
            className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
            strokeWidth={2}
          />
          <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'consent.readTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {readItems.map(({ id, Icon, text }) => (
            <div
              key={id}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 py-2.5 text-[15px] font-bold text-[var(--simple-ink)]"
            >
              <Icon
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-[var(--simple-brand)]"
                strokeWidth={2}
              />
              <span className="min-w-0 break-words leading-snug">{text}</span>
            </div>
          ))}
        </div>

        <p className="text-[16px] font-bold text-[var(--simple-ink-muted)]">
          {t(lang, 'consent.readScopeNote')}
        </p>

        <SpeakButton
          label={t(lang, 'header.listenAgain')}
          spokenLabel={spokenSummary}
          onClick={handleListen}
          className="w-full"
        />
      </div>

      {/* 2. What we will not do */}
      <div className="simple-card space-y-3">
        <div className="flex items-center gap-2.5">
          <XCircle
            aria-hidden="true"
            className="h-6 w-6 shrink-0 text-[var(--simple-danger)]"
            strokeWidth={2}
          />
          <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'consent.notDoTitle')}
          </h2>
        </div>

        <ul className="space-y-2">
          {notDoItems.map(({ id, Icon, text }) => (
            <li
              key={id}
              className="flex items-center gap-3 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-2.5 text-[16px] font-bold text-[var(--simple-ink)]"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--simple-red-bg)] text-[var(--simple-danger)]"
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1 break-words leading-snug">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 3. How long we keep it + Delete my record */}
      <div className="simple-card space-y-3">
        <div className="flex items-center gap-2.5">
          <Clock
            aria-hidden="true"
            className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
            strokeWidth={2}
          />
          <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'consent.keepTitle')}
          </h2>
        </div>

        <ul className="space-y-2 text-[16px] font-semibold text-[var(--simple-ink)]">
          <li className="flex items-start gap-2.5">
            <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--simple-brand)]" />
            <span>{t(lang, 'consent.keepMemory')}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--simple-brand)]" />
            <span>{t(lang, 'consent.keepServer')}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--simple-brand)]" />
            <span>{t(lang, 'consent.keepBrowser')}</span>
          </li>
        </ul>

        <BigButton
          icon={<Trash2 className="h-6 w-6" strokeWidth={2} />}
          label={t(lang, isDeleting ? 'consent.deleting' : 'consent.deleteAction')}
          spokenLabel={t(lang, 'consent.deleteAction')}
          variant="secondary"
          disabled={isDeleting}
          loading={isDeleting}
          loadingLabel={t(lang, 'consent.deleting')}
          onClick={() => void handleDeleteRecord()}
        />

        {deleteStatus === 'deleted' && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--simple-success)] bg-[var(--simple-green-bg)] px-3.5 py-2.5 text-[16px] font-bold text-[var(--simple-success)]"
          >
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span>{t(lang, 'consent.deletedOk')}</span>
          </div>
        )}

        {deleteStatus === 'error' && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--simple-danger)] bg-[var(--simple-red-bg)] px-3.5 py-2.5 text-[16px] font-bold text-[var(--simple-danger)]"
          >
            <XCircle aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span>{t(lang, 'consent.deleteFailed')}</span>
          </div>
        )}
      </div>

      {/* 4. You are in control */}
      <div className="simple-card space-y-2.5">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal
            aria-hidden="true"
            className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
            strokeWidth={2}
          />
          <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'consent.controlTitle')}
          </h2>
        </div>

        <ul className="space-y-1.5 text-[16px] font-semibold text-[var(--simple-ink)]">
          <li className="flex items-center gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="h-5 w-5 shrink-0 text-[var(--simple-success)]"
              strokeWidth={2}
            />
            <span>{t(lang, 'consent.controlStop')}</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="h-5 w-5 shrink-0 text-[var(--simple-success)]"
              strokeWidth={2}
            />
            <span>{t(lang, 'consent.controlDelete')}</span>
          </li>
        </ul>
      </div>

      {/* Single compact prototype notice (only place in the app) */}
      <div
        role="note"
        className="simple-card flex items-start gap-3 border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] text-[15px] font-semibold text-[var(--simple-ink-muted)]"
      >
        <Info aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
        <span>{t(lang, 'consent.prototypeNotice')}</span>
      </div>

      {/* Required consent checkboxes */}
      <div className="space-y-2.5">
        <label className="simple-card simple-tap-target flex cursor-pointer items-center gap-3.5 text-[17px] font-bold text-[var(--simple-ink)]">
          <input
            type="checkbox"
            checked={understoodReadAndKept}
            onChange={(e) => setUnderstoodReadAndKept(e.target.checked)}
            className="h-6 w-6 shrink-0 cursor-pointer accent-[var(--simple-brand)]"
          />
          <span className="leading-snug">{t(lang, 'consent.checkUnderstand')}</span>
        </label>

        <label className="simple-card simple-tap-target flex cursor-pointer items-center gap-3.5 text-[17px] font-bold text-[var(--simple-ink)]">
          <input
            type="checkbox"
            checked={agreedToContinue}
            onChange={(e) => setAgreedToContinue(e.target.checked)}
            className="h-6 w-6 shrink-0 cursor-pointer accent-[var(--simple-brand)]"
          />
          <span className="leading-snug">{t(lang, 'consent.checkAgree')}</span>
        </label>
      </div>

      <BottomActionBar
        primary={{
          icon: <Check className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'consent.agreeContinue'),
          spokenLabel: t(lang, 'consent.agreeContinue'),
          disabled: !canProceed,
          onClick: onAgree,
        }}
        secondary={{
          label: t(lang, 'consent.notNow'),
          spokenLabel: t(lang, 'consent.notNow'),
          onClick: onNoThanks,
        }}
      />
    </section>
  );
};
