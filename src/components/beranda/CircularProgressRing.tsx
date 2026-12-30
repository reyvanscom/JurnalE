import { useId } from 'react';

export function CircularProgressRing({
  title,
  percentage,
  centerSubtitle,
  legendLeftLabel,
  legendLeftValue,
  legendRightLabel,
  legendRightValue,
  tone = 'blue',
  size = 148,
  onClick,
}: {
  title: string;
  percentage: number;
  centerSubtitle: string;
  legendLeftLabel: string;
  legendLeftValue: string | number;
  legendRightLabel: string;
  legendRightValue: string | number;
  tone?: 'amber' | 'blue' | 'indigo';
  size?: number;
  onClick?: () => void;
}) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const strokeWidth = size < 130 ? 11 : 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const isAmber = tone === 'amber';
  const trackCls = isAmber
    ? 'stroke-amber-100 dark:stroke-amber-950/60'
    : 'stroke-blue-100 dark:stroke-blue-950/60';
  const leftDotCls = isAmber ? 'bg-amber-200 dark:bg-amber-900' : 'bg-blue-200 dark:bg-blue-900';
  const rightDotCls = isAmber
    ? 'bg-amber-500'
    : 'bg-gradient-to-r from-[#1d4ed8] to-[#0ea5e9]';

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`flex flex-col items-center justify-between text-center w-full h-full ${
        onClick
          ? 'cursor-pointer group rounded-2xl p-1 -m-1 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
          : ''
      }`}
    >
      <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100 leading-snug mb-3 sm:mb-4">
        {title}
      </h3>

      <div className="relative inline-flex items-center justify-center shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 w-[118px] h-[118px] sm:w-[144px] sm:h-[144px]"
          role="img"
          aria-label={`${title}: ${clamped}%`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isAmber ? '#f59e0b' : '#1d4ed8'} />
              <stop offset="100%" stopColor={isAmber ? '#fbbf24' : '#0ea5e9'} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className={trackCls}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-2 pointer-events-none">
          <span className="text-2xl sm:text-[30px] font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums leading-none">
            {clamped}%
          </span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight max-w-[92px]">
            {centerSubtitle}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${leftDotCls}`} aria-hidden="true" />
          <span>
            {legendLeftLabel}:{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {legendLeftValue}
            </strong>
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${rightDotCls}`} aria-hidden="true" />
          <span>
            {legendRightLabel}:{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {legendRightValue}
            </strong>
          </span>
        </span>
      </div>
    </Wrapper>
  );
}
