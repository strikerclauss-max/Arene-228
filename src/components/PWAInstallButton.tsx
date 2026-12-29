import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { offlineText } from '../i18n/step5';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="ui-motion flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="whitespace-nowrap">{offlineText.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIosGuide(true)}
          className="ui-motion flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">{offlineText.installIosBtn}</span>
        </button>

        {showIosGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={offlineText.iosTitle}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setShowIosGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-[22px] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)]"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[20px] font-bold">{offlineText.iosTitle}</h3>
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] text-[var(--text-secondary)]">
                <li>{offlineText.iosStep1}</li>
                <li>{offlineText.iosStep2}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="ui-motion mt-6 min-h-[48px] w-full rounded-[14px] bg-[var(--accent)] text-[17px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                {offlineText.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
