import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'dark',
  size = 'md',
}) => {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 42 : 36;
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[19px]';
  const textColor = variant === 'light' ? 'text-white' : 'text-slate-900';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-xs"
      >
        <defs>
          <linearGradient id="hsLogoBg" x1="3" y1="4" x2="37" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="55%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#9333EA" />
          </linearGradient>
          <linearGradient id="hsCorner" x1="25" y1="4" x2="37" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect x="3" y="4" width="34" height="32" rx="9" fill="url(#hsLogoBg)" />
        <path
          d="M25 4H30C33.866 4 37 7.13401 37 11V14H28C26.3431 14 25 12.6569 25 11V4Z"
          fill="url(#hsCorner)"
        />
        <path
          d="M11 27C13.8 23.1 17.4 21.4 20 21.4C22.6 21.4 26.2 23.1 29 27"
          stroke="#FBBF24"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M13.2 16.5L17.8 21L26.8 11.8"
          stroke="#34D399"
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display font-bold tracking-tight ${textSize} ${textColor}`}
      >
        Hisaab
        <span
          className={
            variant === 'light'
              ? 'text-cyan-300'
              : 'bg-gradient-to-r from-indigo-700 via-purple-700 to-teal-700 bg-clip-text text-transparent'
          }
        >
          Saathi
        </span>
      </span>
    </span>
  );
};
