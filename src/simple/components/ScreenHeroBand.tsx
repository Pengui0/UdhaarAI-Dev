import React from 'react';

export interface ScreenHeroBandProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Deep-blue gradient header band matching banking app headers, designed so
 * the primary surface card below overlaps its lower edge smoothly (-mt-5).
 */
export const ScreenHeroBand: React.FC<ScreenHeroBandProps> = ({
  title,
  subtitle,
  icon,
  children,
}) => {
  return (
    <div className="simple-hero-band -mx-3 px-4 pt-5 pb-9 md:mx-0 md:rounded-[var(--simple-radius-card)] md:px-6">
      <div className="flex items-start gap-3">
        {icon && (
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-[28px] font-extrabold leading-[1.25] text-white break-words">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[17px] font-medium leading-[1.45] text-white/90 break-words">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};
