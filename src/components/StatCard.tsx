import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  accent?: 'default' | 'olive' | 'amber' | 'crimson';
  onClick?: () => void;
}

const VALUE_COLOR = {
  default: 'text-[#1F241D]',
  olive: 'text-[#525F2A]',
  amber: 'text-[#8C5B15]',
  crimson: 'text-[#8F2F2F]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  helper,
  accent = 'default',
  onClick,
}) => {
  const interactive = Boolean(onClick);
  return (
    <div
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`bg-white border border-[#E4E6E0] rounded-lg px-4 py-3.5 flex flex-col justify-between min-h-[92px] ${
        interactive ? 'cursor-pointer hover:border-[#C5CCB3] transition-colors' : ''
      }`}
    >
      <span className="text-xs font-medium text-[#5F6659] whitespace-nowrap truncate">{label}</span>
      <div className="mt-2">
        <div
          className={`text-xl font-semibold tracking-tight tabular-nums leading-tight ${VALUE_COLOR[accent]}`}
        >
          {value}
        </div>
        {helper && <p className="text-[11px] text-[#838A7C] mt-1 truncate">{helper}</p>}
      </div>
    </div>
  );
};
