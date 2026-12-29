import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileJson, FileSpreadsheet } from 'lucide-react';
import {
  buildMatchSheetCsv,
  buildStandingsCsv,
  buildTournamentJsonExport,
  slugifyFilename,
  triggerFileDownload,
} from '../domain/export';
import type { ParticipantDoc, PersistedMatchDoc, TournamentDoc } from '../domain/types';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';

interface ExportMenuProps {
  tournament: TournamentDoc;
  participants: ParticipantDoc[];
  matches: PersistedMatchDoc[];
  onExported?: (message: string) => void;
}

export function ExportMenu({ tournament, participants, matches, onExported }: ExportMenuProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const slug = slugifyFilename(tournament.name);

  const handleStandingsCsv = () => {
    const csv = buildStandingsCsv(tournament, participants, matches);
    triggerFileDownload(`${slug}-standings.csv`, csv, 'text/csv');
    setOpen(false);
    onExported?.(ui.tournaments.exportedNotice);
  };

  const handleMatchesCsv = () => {
    const csv = buildMatchSheetCsv(tournament, matches, locale);
    triggerFileDownload(`${slug}-matches.csv`, csv, 'text/csv');
    setOpen(false);
    onExported?.(ui.tournaments.exportedNotice);
  };

  const handleJsonBackup = () => {
    const json = buildTournamentJsonExport(tournament, participants, matches);
    triggerFileDownload(`${slug}-backup.json`, json, 'application/json');
    setOpen(false);
    onExported?.(ui.tournaments.exportedNotice);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="ui-motion inline-flex min-h-[42px] items-center gap-2 rounded-[12px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
      >
        <Download className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
        <span>{ui.tournaments.exportBtn}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] ui-motion ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-[14px] border border-[var(--separator-strong)] bg-[#131C30] py-1.5 shadow-2xl shadow-black/60"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleStandingsCsv}
            className="ui-motion flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>{ui.tournaments.exportStandingsCsv}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleMatchesCsv}
            className="ui-motion flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
            <span>{ui.tournaments.exportMatchesCsv}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleJsonBackup}
            className="ui-motion flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
          >
            <FileJson className="h-4 w-4 shrink-0 text-[#F5B700]" aria-hidden="true" />
            <span>{ui.tournaments.exportJson}</span>
          </button>
        </div>
      )}
    </div>
  );
}
