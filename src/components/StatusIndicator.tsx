import { AlertTriangle, CheckCircle2, Clock, Play, ShieldAlert, XCircle } from 'lucide-react';
import type { MatchState } from '../domain/types';
import { commonText } from '../i18n/common';

interface StatusIndicatorProps {
  state: MatchState;
  labelOverride?: string;
  compact?: boolean;
  dark?: boolean;
}

const STATE_CONFIG: Record<
  MatchState,
  { colorClass: string; darkColorClass: string; bgClass: string; Icon: typeof Clock; label: string }
> = {
  waiting: {
    colorClass: 'text-[#4A5878]',
    darkColorClass: 'text-white/80',
    bgClass: 'bg-[#EEF2F9]',
    Icon: Clock,
    label: commonText.statusLabels.waiting,
  },
  ready: {
    colorClass: 'text-[#101B3D]',
    darkColorClass: 'text-[#FFC21A]',
    bgClass: 'bg-[#FFC21A]/25',
    Icon: Play,
    label: commonText.statusLabels.ready,
  },
  ongoing: {
    colorClass: 'text-[#2447E8]',
    darkColorClass: 'text-[#9CB3FF]',
    bgClass: 'bg-[#2447E8]/10',
    Icon: Play,
    label: commonText.statusLabels.ongoing,
  },
  dispute: {
    colorClass: 'text-[#D1293D]',
    darkColorClass: 'text-[#FF8A98]',
    bgClass: 'bg-[#D1293D]/10',
    Icon: AlertTriangle,
    label: commonText.statusLabels.dispute,
  },
  completed: {
    colorClass: 'text-[#0E7C52]',
    darkColorClass: 'text-[#6FE3B5]',
    bgClass: 'bg-[#0E7C52]/10',
    Icon: CheckCircle2,
    label: commonText.statusLabels.completed,
  },
  cancelled: {
    colorClass: 'text-[#4A5878]',
    darkColorClass: 'text-white/70',
    bgClass: 'bg-[#EEF2F9]',
    Icon: XCircle,
    label: commonText.statusLabels.cancelled,
  },
};

export function StatusIndicator({
  state,
  labelOverride,
  compact = false,
  dark = false,
}: StatusIndicatorProps) {
  const cfg = STATE_CONFIG[state];
  const Icon = labelOverride === commonText.statusLabels.adminNeeded ? ShieldAlert : cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${
        dark ? cfg.darkColorClass : cfg.colorClass
      } ${compact ? 'text-xs' : `${dark ? 'bg-white/10' : cfg.bgClass} px-2.5 py-1 text-xs`}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride ?? cfg.label}</span>
    </span>
  );
}
