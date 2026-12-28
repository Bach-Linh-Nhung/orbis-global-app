import React from 'react';

export const OrbisLogo: React.FC<{ size?: number; className?: string }> = ({ size = 40, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-label="ORBIS Emblem"
  >
    <defs>
      <linearGradient id="orbisObsidian" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#23232B" />
        <stop offset="55%" stopColor="#101014" />
        <stop offset="100%" stopColor="#070709" />
      </linearGradient>
      <linearGradient id="orbisGold" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8E7BD" />
        <stop offset="48%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9A7220" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="url(#orbisObsidian)" />
    <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" stroke="url(#orbisGold)" strokeOpacity="0.4" strokeWidth="1" />
    <circle cx="32" cy="32" r="17.5" stroke="url(#orbisGold)" strokeWidth="2.6" />
    <ellipse
      cx="32"
      cy="32"
      rx="9.5"
      ry="17.5"
      stroke="url(#orbisGold)"
      strokeOpacity="0.48"
      strokeWidth="1.2"
      transform="rotate(-24 32 32)"
    />
    <path d="M32 10.5V13.5M32 50.5V53.5M10.5 32H13.5M50.5 32H53.5" stroke="url(#orbisGold)" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M32 21.5L34.7 29.3L42.5 32L34.7 34.7L32 42.5L29.3 34.7L21.5 32L29.3 29.3L32 21.5Z" fill="url(#orbisGold)" />
    <circle cx="32" cy="32" r="1.9" fill="#0E0E12" />
  </svg>
);
