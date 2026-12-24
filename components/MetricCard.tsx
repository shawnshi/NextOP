import React from 'react';

interface MetricCardProps {
  label: string;
  value: string;
  detail?: string;
  tone?: 'teal' | 'emerald' | 'amber' | 'slate';
}

const TONE_MAP: Record<NonNullable<MetricCardProps['tone']>, string> = {
  teal: 'text-teal-700',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  slate: 'text-slate-800',
};

const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  detail,
  tone = 'slate',
}) => {
  return (
    <div className="py-2.5 flex items-baseline justify-between gap-3 border-b border-slate-100 last:border-b-0">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-600 truncate">{label}</div>
        {detail && <div className="text-[11px] text-slate-400 mt-0.5 truncate">{detail}</div>}
      </div>
      <div className={`text-base font-semibold font-mono-tabular shrink-0 ${TONE_MAP[tone]}`}>
        {value}
      </div>
    </div>
  );
};

export default MetricCard;
