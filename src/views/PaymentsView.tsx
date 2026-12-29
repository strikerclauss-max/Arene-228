import { Clock, Wallet } from 'lucide-react';
import { paymentsText } from '../i18n/payments';
import type { AppRoute } from '../components/AppShell';

interface PaymentsViewProps {
  onNavigate: (route: AppRoute) => void;
}

export function PaymentsView({ onNavigate }: PaymentsViewProps) {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#D8E0EE] pb-5">
        <h1 className="font-display text-4xl font-bold text-[#101B3D]">
          {paymentsText.title}
        </h1>
        <p className="mt-2 max-w-2xl text-base text-[#4A5878]">{paymentsText.subtitle}</p>
      </header>

      <section className="flex flex-col gap-5 border border-[#D8E0EE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#4A5878]" aria-hidden="true" />
          <div>
            <div className="inline-flex items-center gap-1.5 bg-[#FFC21A]/25 px-2.5 py-1 text-xs font-medium text-[#101B3D]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{paymentsText.statusLabel}</span>
            </div>
            <h2 className="font-display mt-3 text-2xl font-bold text-[#101B3D]">
              {paymentsText.emptyTitle}
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#4A5878]">
              {paymentsText.emptyDescription}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('tournaments')}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap border border-[#101B3D]/25 bg-white px-5 py-2 text-sm font-semibold text-[#101B3D] transition-colors hover:border-[#101B3D]"
        >
          {paymentsText.action}
        </button>
      </section>

      <section className="border border-[#D8E0EE] bg-white">
        <dl className="divide-y divide-[#EEF2F9] text-sm">
          <div className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
            <dt className="text-[#4A5878]">{paymentsText.currencyLabel}</dt>
            <dd className="font-semibold text-[#101B3D]">{paymentsText.currencyValue}</dd>
          </div>
          <div className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
            <dt className="text-[#4A5878]">{paymentsText.availabilityLabel}</dt>
            <dd className="font-semibold text-[#101B3D]">{paymentsText.availabilityValue}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
