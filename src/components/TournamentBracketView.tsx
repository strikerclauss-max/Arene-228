import { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { BracketMatch } from '../domain/types';
import { computeSingleEliminationPodium } from '../domain/competition';
import { tournamentsText } from '../i18n/tournaments';
import { commonText } from '../i18n/common';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
import { StatusIndicator } from './StatusIndicator';

interface TournamentBracketViewProps {
  matches: BracketMatch[];
  canManage: boolean;
  onSelectMatch: (match: BracketMatch) => void;
}

function roundTitle(round: number, totalRounds: number, locale: 'fr' | 'en'): string {
  const fromEnd = totalRounds - round;
  if (locale === 'en') {
    if (fromEnd === 0) return 'Final';
    if (fromEnd === 1) return 'Semifinals';
    if (fromEnd === 2) return 'Quarterfinals';
    return `Round ${round}`;
  }
  if (fromEnd === 0) return 'Finale';
  if (fromEnd === 1) return 'Demi-finales';
  if (fromEnd === 2) return 'Quarts de finale';
  return `Tour ${round}`;
}

function BracketMatchCard({
  match,
  canManage,
  onSelectMatch,
}: {
  match: BracketMatch;
  canManage: boolean;
  onSelectMatch: (match: BracketMatch) => void;
}) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const aWon = match.winnerId !== null && match.winnerId === match.sideA?.id;
  const bWon = match.winnerId !== null && match.winnerId === match.sideB?.id;
  const tbd = locale === 'en' ? 'TBD' : 'À déterminer';
  const byeLabel = locale === 'en' ? 'Bye' : commonText.statusLabels.bye;
  const label = match.isThirdPlace
    ? locale === 'en'
      ? '3rd place match'
      : tournamentsText.detail.thirdPlaceTitle
    : `Match ${match.round}.${match.position + 1} · Bo${match.bestOf}`;

  return (
    <article className="overflow-hidden rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
        <span className="truncate font-semibold text-[var(--text-primary)] tabular-nums">
          {label}
        </span>
        <StatusIndicator
          state={match.state}
          labelOverride={match.isBye ? byeLabel : undefined}
          compact
        />
      </div>

      <div className="divide-y divide-[var(--separator)]">
        <div
          className={`flex min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-[14px] ${
            aWon
              ? 'animate-winner-advance bg-[#34D399]/10 font-semibold text-[var(--text-primary)]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="w-5 shrink-0 text-[13px] font-bold text-[var(--text-secondary)] tabular-nums">
              {match.sideA && match.sideA.seed > 0 ? match.sideA.seed : '–'}
            </span>
            <span className="truncate">
              {match.sideA ? match.sideA.name : match.isBye ? byeLabel : tbd}
            </span>
          </span>
          <span
            className={`shrink-0 text-[16px] font-bold tabular-nums ${
              aWon ? 'text-[#34D399]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {match.state === 'completed' && !match.isBye ? match.scoreA : '–'}
          </span>
        </div>

        <div
          className={`flex min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-[14px] ${
            bWon
              ? 'animate-winner-advance bg-[#34D399]/10 font-semibold text-[var(--text-primary)]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="w-5 shrink-0 text-[13px] font-bold text-[var(--text-secondary)] tabular-nums">
              {match.sideB && match.sideB.seed > 0 ? match.sideB.seed : '–'}
            </span>
            <span className="truncate">
              {match.sideB ? match.sideB.name : match.isBye ? byeLabel : tbd}
            </span>
          </span>
          <span
            className={`shrink-0 text-[16px] font-bold tabular-nums ${
              bWon ? 'text-[#34D399]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {match.state === 'completed' && !match.isBye ? match.scoreB : '–'}
          </span>
        </div>
      </div>

      {!match.isBye && match.sideA && match.sideB && (
        <div className="flex justify-end border-t border-[var(--separator)] px-3 py-1">
          <button
            type="button"
            onClick={() => onSelectMatch(match)}
            className="min-h-[38px] text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
          >
            {canManage && match.state === 'completed'
              ? ui.tournaments.openOrEdit
              : ui.tournaments.openMatchRoom}
          </button>
        </div>
      )}
    </article>
  );
}

export function TournamentBracketView({
  matches,
  canManage,
  onSelectMatch,
}: TournamentBracketViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const mainMatches = matches.filter((m) => !m.isThirdPlace);
  const thirdPlaceMatch = matches.find((m) => m.isThirdPlace);
  const rounds = Array.from(new Set(mainMatches.map((m) => m.round))).sort((a, b) => a - b);
  const totalRounds = rounds.length > 0 ? Math.max(...rounds) : 1;
  const [mobileRound, setMobileRound] = useState<number>(rounds[0] ?? 1);

  if (matches.length === 0) {
    return (
      <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-8 text-center">
        <h3 className="text-[22px] font-bold text-[var(--text-primary)]">
          {ui.tournaments.noBracketTitle}
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-[15px] text-[var(--text-secondary)]">
          {ui.tournaments.noBracketDesc}
        </p>
      </div>
    );
  }

  const podium = computeSingleEliminationPodium(matches);

  return (
    <div className="space-y-6">
      {podium.length > 0 && (
        <section
          aria-label={tournamentsText.detail.podiumTitle}
          className="rounded-[20px] border border-[#F5B700]/40 bg-[#F5B700]/10 p-5"
        >
          <div className="mb-3 flex items-center gap-2 text-[#F5B700]">
            <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="text-[20px] font-bold text-[var(--text-primary)]">
              {locale === 'en' ? 'Final podium' : tournamentsText.detail.podiumTitle}
            </h3>
          </div>
          <ol className="divide-y divide-[#F5B700]/20 text-[15px]">
            {podium.map((entry) => (
              <li
                key={entry.participantId}
                className="flex items-center justify-between gap-4 py-2"
              >
                <span className="text-[18px] font-bold text-[#F5B700] tabular-nums">
                  {entry.tied ? tournamentsText.detail.tiedThirdLabel : `${entry.rank}.`}
                </span>
                <span className="font-semibold text-[var(--text-primary)]">{entry.name}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Mobile round tabs */}
      <div className="md:hidden">
        <div
          role="tablist"
          aria-label="Bracket rounds"
          className="flex gap-1 overflow-x-auto rounded-[14px] border border-[var(--separator)] bg-[var(--bg-surface)] p-1"
        >
          {rounds.map((round) => (
            <button
              key={round}
              type="button"
              role="tab"
              aria-selected={mobileRound === round}
              onClick={() => setMobileRound(round)}
              className={`ui-motion min-h-[44px] shrink-0 whitespace-nowrap rounded-[10px] px-3.5 text-[13px] font-semibold ${
                mobileRound === round
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {roundTitle(round, totalRounds, locale)}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {mainMatches
            .filter((m) => m.round === mobileRound)
            .sort((a, b) => a.position - b.position)
            .map((match) => (
              <BracketMatchCard
                key={match.id}
                match={match}
                canManage={canManage}
                onSelectMatch={onSelectMatch}
              />
            ))}
          {thirdPlaceMatch && mobileRound === totalRounds && (
            <BracketMatchCard
              match={thirdPlaceMatch}
              canManage={canManage}
              onSelectMatch={onSelectMatch}
            />
          )}
        </div>
      </div>

      {/* Desktop bracket grid */}
      <div className="hidden overflow-x-auto rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 md:block">
        <div
          className="grid gap-8"
          style={{
            gridTemplateColumns: `repeat(${rounds.length}, minmax(230px, 1fr))`,
            minWidth: `${Math.max(rounds.length * 250, 700)}px`,
          }}
        >
          {rounds.map((round) => {
            const roundMatches = mainMatches
              .filter((m) => m.round === round)
              .sort((a, b) => a.position - b.position);
            return (
              <div key={round} className="flex flex-col">
                <div className="mb-4 flex items-baseline justify-between border-b border-[var(--separator-strong)] pb-2">
                  <span className="text-[16px] font-bold text-[var(--text-primary)]">
                    {roundTitle(round, totalRounds, locale)}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                    {roundMatches.length} {roundMatches.length > 1 ? 'matches' : 'match'}
                  </span>
                </div>

                <div
                  className={`flex flex-1 flex-col ${
                    round === 1 ? 'justify-between gap-4' : 'justify-around gap-6'
                  }`}
                >
                  {roundMatches.map((match) => (
                    <div key={match.id} className="relative">
                      <BracketMatchCard
                        match={match}
                        canManage={canManage}
                        onSelectMatch={onSelectMatch}
                      />
                      {match.nextMatchId && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-4 top-1/2 h-px w-4 bg-[var(--separator-strong)]"
                        />
                      )}
                      {match.round > 1 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -left-4 top-1/2 h-px w-4 bg-[var(--separator-strong)]"
                        />
                      )}
                    </div>
                  ))}
                  {thirdPlaceMatch && round === totalRounds && (
                    <div className="mt-4">
                      <BracketMatchCard
                        match={thirdPlaceMatch}
                        canManage={canManage}
                        onSelectMatch={onSelectMatch}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
