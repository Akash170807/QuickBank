interface QuickBankLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  tone?: 'dark-surface' | 'light-surface' | 'auto';
}

export function QuickBankLogo({
  size = 'md',
  showText = true,
  subtitle,
  tone = 'auto',
}: QuickBankLogoProps) {
  const iconDim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const titleColor =
    tone === 'dark-surface'
      ? 'text-white'
      : tone === 'light-surface'
        ? 'text-slate-900'
        : 'text-slate-900 dark:text-white';

  const subtitleColor =
    tone === 'dark-surface'
      ? 'text-cyan-300'
      : tone === 'light-surface'
        ? 'text-cyan-700'
        : 'text-cyan-700 dark:text-cyan-300';

  return (
    <div className="inline-flex items-center gap-3 shrink-0">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill="#0B192C" />
        <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#06B6D4" strokeOpacity="0.35" strokeWidth="1.5" />
        {/* Outer vault ring */}
        <path
          d="M20 7.5C13.0964 7.5 7.5 13.0964 7.5 20C7.5 26.9036 13.0964 32.5 20 32.5C23.516 32.5 26.6924 31.0484 28.9616 28.711"
          stroke="#FFFFFF"
          strokeWidth="2.75"
          strokeLinecap="round"
        />
        {/* Dynamic forward transfer chevron / Q tail */}
        <path
          d="M20 13.25C23.7279 13.25 26.75 16.2721 26.75 20C26.75 21.842 26.012 23.5117 24.8147 24.7302L30.75 30.6655"
          stroke="#22D3EE"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner precision core */}
        <circle cx="20" cy="20" r="3.25" fill="#22D3EE" />
      </svg>

      {showText && (
        <div className="min-w-0 leading-tight">
          <div className={`font-display font-bold tracking-tight whitespace-nowrap ${titleSize} ${titleColor}`}>
            Quick<span className="text-cyan-600 dark:text-cyan-400">Bank</span>
          </div>
          {subtitle && (
            <div className={`text-[11px] font-medium truncate ${subtitleColor}`}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
