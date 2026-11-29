import React, { useState } from 'react';
import { HelpCircle, Users, Volume2, X } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { SimpleStringKey, t } from '../i18n';
import type { SimpleStepId } from '../types';
import { BigButton } from './BigButton';

const STEP_HELP_LINES: Record<
  SimpleStepId,
  { what: SimpleStringKey; next: SimpleStringKey; back: SimpleStringKey }
> = {
  language: {
    what: 'help.language.what',
    next: 'help.language.next',
    back: 'help.language.back',
  },
  consent: {
    what: 'help.consent.what',
    next: 'help.consent.next',
    back: 'help.consent.back',
  },
  about: {
    what: 'help.about.what',
    next: 'help.about.next',
    back: 'help.about.back',
  },
  record: {
    what: 'help.shop.what',
    next: 'help.shop.next',
    back: 'help.shop.back',
  },
  health: {
    what: 'help.health.what',
    next: 'help.health.next',
    back: 'help.health.back',
  },
  offer: {
    what: 'help.offer.what',
    next: 'help.offer.next',
    back: 'help.offer.back',
  },
  review: {
    what: 'help.review.what',
    next: 'help.review.next',
    back: 'help.review.back',
  },
  repayment: {
    what: 'help.repayment.what',
    next: 'help.repayment.next',
    back: 'help.repayment.back',
  },
};

export function getHelpSpokenText(lang: LanguageCode, step: SimpleStepId): string {
  const keys = STEP_HELP_LINES[step];
  return [t(lang, keys.what), t(lang, keys.next), t(lang, keys.back)].join(' ');
}

export interface HelpSheetProps {
  lang: LanguageCode;
  step: SimpleStepId;
  onReplaySlowly: () => void;
  onClose: () => void;
}

export const HelpSheet: React.FC<HelpSheetProps> = ({
  lang,
  step,
  onReplaySlowly,
  onClose,
}) => {
  const [showFamilyTip, setShowFamilyTip] = useState(false);
  const keys = STEP_HELP_LINES[step];

  return (
    <div
      role="region"
      aria-label={t(lang, 'help.title')}
      className="space-y-4 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-4 shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle aria-hidden="true" className="h-6 w-6 text-[var(--simple-primary)]" />
          <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'help.title')}
          </h2>
        </div>
      </div>

      {/* Three short lines: what this screen is, what to tap next, how to go back */}
      <ul className="space-y-2 text-[18px] font-bold text-[var(--simple-ink)]">
        <li className="rounded-xl bg-[var(--simple-surface-alt)] px-3 py-2">
          <span className="text-[var(--simple-ink-muted)]">{t(lang, 'help.whatLabel')} </span>
          <span>{t(lang, keys.what)}</span>
        </li>
        <li className="rounded-xl bg-[var(--simple-surface-alt)] px-3 py-2">
          <span className="text-[var(--simple-ink-muted)]">{t(lang, 'help.nextLabel')} </span>
          <span>{t(lang, keys.next)}</span>
        </li>
        <li className="rounded-xl bg-[var(--simple-surface-alt)] px-3 py-2">
          <span className="text-[var(--simple-ink-muted)]">{t(lang, 'help.backLabel')} </span>
          <span>{t(lang, keys.back)}</span>
        </li>
      </ul>

      {!showFamilyTip ? (
        <BigButton
          icon={<Users className="h-6 w-6" />}
          label={t(lang, 'help.iNeedHelp')}
          spokenLabel={t(lang, 'help.iNeedHelp')}
          variant="secondary"
          onClick={() => setShowFamilyTip(true)}
        />
      ) : (
        <div className="space-y-3 rounded-2xl border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] p-3.5 text-[var(--simple-amber-ink)]">
          <p className="text-[18px] font-extrabold">{t(lang, 'help.askFamily')}</p>
          <BigButton
            icon={<Volume2 className="h-6 w-6" />}
            label={t(lang, 'help.replaySlow')}
            spokenLabel={t(lang, 'help.replaySlow')}
            variant="primary"
            onClick={onReplaySlowly}
          />
        </div>
      )}

      <BigButton
        icon={<X className="h-6 w-6" />}
        label={t(lang, 'common.close')}
        spokenLabel={t(lang, 'common.close')}
        variant="secondary"
        onClick={onClose}
      />
    </div>
  );
};
