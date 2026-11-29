import React, { useId } from 'react';

export const AppLogoMark: React.FC<{ className?: string; color?: string }> = ({ className, color }) => {
  const id = useId();
  const c = color ?? 'var(--color-primary)'; // 默认跟随主题色 --color-primary
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"
      className={className} role="img" aria-label="llmrix Logo">
      <defs>
        <linearGradient id={id} x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={c} />
          <stop offset="1" stopColor={c} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path d="M10 20 L10 10 L20 10" stroke={c} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <path d="M30 20 L30 30 L20 30" stroke={c} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <circle cx="20" cy="20" r="3.2" fill={`url(#${id})`} />
    </svg>
  );
};
