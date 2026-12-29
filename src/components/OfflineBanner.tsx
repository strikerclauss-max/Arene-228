import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { offlineText } from '../i18n/step5';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[76px] left-4 right-4 z-40 flex items-center justify-center gap-2 rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-4 py-3 text-[13px] font-medium text-[var(--text-primary)] lg:bottom-6 lg:left-auto lg:right-6"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
      <span>{offlineText.offlineBanner}</span>
    </div>
  );
}
