import { AlertTriangle, CheckCircle2, Clock, Play, ShieldAlert, XCircle } from 'lucide-react';
import type { MatchState } from '../domain/types';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';

interface StatusIndicatorProps {
  state: MatchState;
  labelOverride?: string;
  compact?: boolean;
  dark?: boolean;
}

const STATE_STYLES: Record<
  MatchState,
  { colorClass: string; bgClass: string; Icon: typeof Clock }
> = {
  waiting: {
    colorClass: 'text-[#94A3B8]',
    bgClass: 'bg-[#94A3B8]/12',
    Icon: Clock,
  },
  ready: {
    colorClass: 'text-[#F5B700]',
    bgClass: 'bg-[#F5B700]/14',
    Icon: Play,
  },
  ongoing: {
    colorClass: 'text-[#60A5FA]',
    bgClass: 'bg-[#2563EB]/20',
    Icon: Play,
  },
  dispute: {
    colorClass: 'text-[#FB7185]',
    bgClass: 'bg-[#FB7185]/14',
    Icon: AlertTriangle,
  },
  completed: {
    colorClass: 'text-[#34D399]',
    bgClass: 'bg-[#34D399]/14',
    Icon: CheckCircle2,
  },
  cancelled: {
    colorClass: 'text-[#94A3B8]',
    bgClass: 'bg-[#94A3B8]/12',
    Icon: XCircle,
  },
};

export function StatusIndicator({
  state,
  labelOverride,
  compact = false,
}: StatusIndicatorProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const cfg = STATE_STYLES[state];
  const isAdminNeeded =
    labelOverride === 'Intervention admin' || labelOverride === 'Admin review';
  const Icon = isAdminNeeded ? ShieldAlert : cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] font-medium ${cfg.colorClass} ${
        compact ? 'text-[12px]' : `${cfg.bgClass} px-2.5 py-1 text-[12px]`
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride ?? ui.tournaments.matchStatuses[state]}</span>
    </span>
  );
}
