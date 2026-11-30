import React, { useRef } from 'react';
import { Square, Volume2 } from 'lucide-react';

export interface FloatingListenButtonProps {
  isSpeaking: boolean;
  listenLabel: string;
  stopLabel: string;
  hintLabel?: string;
  hasBottomBar?: boolean;
  onToggleSpeak: () => void;
  onLongPressSlow: () => void;
}

/**
 * Single 48px floating audio control placed bottom-right above the action bar.
 * Short tap speaks or stops audio; 600ms long-press replays at slower speed.
 */
export const FloatingListenButton: React.FC<FloatingListenButtonProps> = ({
  isSpeaking,
  listenLabel,
  stopLabel,
  hintLabel,
  hasBottomBar = true,
  onToggleSpeak,
  onLongPressSlow,
}) => {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressedRef = useRef(false);

  const clearLongPress = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = () => {
    longPressedRef.current = false;
    clearLongPress();
    timerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      onLongPressSlow();
    }, 600);
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onToggleSpeak();
  };

  const activeLabel = isSpeaking ? stopLabel : listenLabel;

  return (
    <div
      className={`fixed right-4 z-40 transition-all duration-200 ease-out ${
        hasBottomBar
          ? 'bottom-[calc(124px+env(safe-area-inset-bottom))]'
          : 'bottom-[max(16px,env(safe-area-inset-bottom))]'
      }`}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerUp={clearLongPress}
        onPointerLeave={clearLongPress}
        onPointerCancel={clearLongPress}
        onClick={handleClick}
        aria-label={hintLabel ? `${activeLabel}. ${hintLabel}` : activeLabel}
        aria-pressed={isSpeaking}
        title={hintLabel || activeLabel}
        data-spoken-label={activeLabel}
        className={`simple-btn-press inline-flex h-[48px] cursor-pointer items-center gap-2 rounded-full border px-4 text-[17px] font-bold shadow-[0_6px_20px_rgba(11,27,58,0.22)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
          isSpeaking
            ? 'simple-gentle-pulse border-[var(--simple-danger)] bg-[var(--simple-danger)] text-white'
            : 'border-[var(--simple-brand-dark)] bg-[var(--simple-brand-dark)] text-white hover:bg-[var(--simple-brand)]'
        }`}
      >
        {isSpeaking ? (
          <Square aria-hidden="true" className="h-6 w-6 shrink-0 fill-current" strokeWidth={2} />
        ) : (
          <Volume2 aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
        )}
        <span>{activeLabel}</span>
      </button>
    </div>
  );
};
