import { Clock, Wallet } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
import type { AppRoute } from '../components/AppShell';

interface PaymentsViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function PaymentsView({ onNavigate }: PaymentsViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="border-b border-[var(--separator)] pb-5">
        <h1 className="text-[32px] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
          {ui.payments.title}
        </h1>
        <p className="mt-2 max-w-2xl text-[16px] text-[var(--text-secondary)]">
          {ui.payments.subtitle}
        </p>
      </header>

      <section className="flex flex-col gap-5 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#F5B700]" aria-hidden="true" />
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#F5B700]/15 px-2.5 py-1 text-[12px] font-semibold text-[#F5B700]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{ui.payments.status}</span>
            </div>
            <h2 className="mt-3 text-[20px] font-bold text-[var(--text-primary)]">
              {ui.payments.emptyTitle}
            </h2>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-[var(--text-secondary)]">
              {ui.payments.emptyDesc}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('tournaments')}
          className="ui-motion inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface-secondary)] px-5 text-[15px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
        >
          {ui.payments.action}
        </button>
      </section>

      <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
        <dl className="divide-y divide-[var(--separator)] text-[15px]">
          <div className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
            <dt className="text-[var(--text-secondary)]">{ui.payments.currencyLabel}</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{ui.payments.currencyValue}</dd>
          </div>
          <div className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
            <dt className="text-[var(--text-secondary)]">{ui.payments.availabilityLabel}</dt>
            <dd className="font-semibold text-[#F5B700]">{ui.payments.availabilityValue}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
