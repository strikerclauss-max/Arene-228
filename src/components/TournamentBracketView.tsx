import { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { BracketMatch } from '../domain/types';
import { computeSingleEliminationPodium } from '../domain/competition';
import { tournamentsText } from '../i18n/tournaments';
import { commonText } from '../i18n/common';
import { StatusIndicator } from './StatusIndicator';

interface TournamentBracketViewProps {
  matches: BracketMatch[];
  canManage: boolean;
  onSelectMatch: (match: BracketMatch) => void;
}

function roundTitle(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round;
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
  const aWon = match.winnerId !== null && match.winnerId === match.sideA?.id;
  const bWon = match.winnerId !== null && match.winnerId === match.sideB?.id;
  const label = match.isThirdPlace
    ? tournamentsText.detail.thirdPlaceTitle
    : `Match ${match.round}.${match.position + 1} · Bo${match.bestOf}`;

  return (
    <article className="border border-[#D8E0EE] bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F9] px-3 py-1.5 text-[11px] text-[#4A5878]">
        <span className="font-display truncate text-sm font-bold text-[#101B3D] tabular-nums">
          {label}
        </span>
        <StatusIndicator
          state={match.state}
          labelOverride={match.isBye ? commonText.statusLabels.bye : undefined}
          compact
        />
      </div>

      <div className="divide-y divide-[#EEF2F9]">
        <div
          className={`flex min-h-[42px] items-center justify-between gap-2 px-3 py-2 text-sm ${
            aWon ? 'animate-winner-advance bg-[#0E7C52]/8 font-semibold text-[#101B3D]' : 'text-[#101B3D]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-display w-5 shrink-0 text-base font-bold text-[#4A5878] tabular-nums">
              {match.sideA && match.sideA.seed > 0 ? match.sideA.seed : '–'}
            </span>
            <span className="truncate">
              {match.sideA ? match.sideA.name : match.isBye ? commonText.statusLabels.bye : 'À déterminer'}
            </span>
          </span>
          <span
            className={`font-display shrink-0 text-lg font-bold tabular-nums ${
              aWon ? 'text-[#0E7C52]' : 'text-[#4A5878]'
            }`}
          >
            {match.state === 'completed' && !match.isBye ? match.scoreA : '–'}
          </span>
        </div>

        <div
          className={`flex min-h-[42px] items-center justify-between gap-2 px-3 py-2 text-sm ${
            bWon ? 'animate-winner-advance bg-[#0E7C52]/8 font-semibold text-[#101B3D]' : 'text-[#101B3D]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-display w-5 shrink-0 text-base font-bold text-[#4A5878] tabular-nums">
              {match.sideB && match.sideB.seed > 0 ? match.sideB.seed : '–'}
            </span>
            <span className="truncate">
              {match.sideB ? match.sideB.name : match.isBye ? commonText.statusLabels.bye : 'À déterminer'}
            </span>
          </span>
          <span
            className={`font-display shrink-0 text-lg font-bold tabular-nums ${
              bWon ? 'text-[#0E7C52]' : 'text-[#4A5878]'
            }`}
          >
            {match.state === 'completed' && !match.isBye ? match.scoreB : '–'}
          </span>
        </div>
      </div>

      {!match.isBye && match.sideA && match.sideB && (
        <div className="flex justify-end border-t border-[#EEF2F9] px-3 py-1">
          <button
            type="button"
            onClick={() => onSelectMatch(match)}
            className="min-h-[34px] text-xs font-semibold text-[#2447E8] hover:underline"
          >
            {canManage
              ? match.state === 'completed'
                ? 'Ouvrir / corriger'
                : 'Salon de match'
              : 'Salon de match'}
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
  const mainMatches = matches.filter((m) => !m.isThirdPlace);
  const thirdPlaceMatch = matches.find((m) => m.isThirdPlace);
  const rounds = Array.from(new Set(mainMatches.map((m) => m.round))).sort((a, b) => a - b);
  const totalRounds = rounds.length > 0 ? Math.max(...rounds) : 1;
  const [mobileRound, setMobileRound] = useState<number>(rounds[0] ?? 1);

  if (matches.length === 0) {
    return (
      <div className="border border-[#D8E0EE] bg-white p-8 text-center">
        <h3 className="font-display text-2xl font-bold text-[#101B3D]">
          {tournamentsText.detail.noBracketYetTitle}
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#4A5878]">
          {tournamentsText.detail.noBracketYetDesc}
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
          className="border border-[#0E7C52] bg-[#0E7C52]/8 p-5"
        >
          <div className="mb-3 flex items-center gap-2 text-[#0E7C52]">
            <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-2xl font-bold text-[#101B3D]">
              {tournamentsText.detail.podiumTitle}
            </h3>
          </div>
          <ol className="divide-y divide-[#0E7C52]/20 text-sm">
            {podium.map((entry) => (
              <li
                key={entry.participantId}
                className="flex items-center justify-between gap-4 py-2"
              >
                <span className="font-display text-xl font-bold text-[#101B3D] tabular-nums">
                  {entry.tied ? tournamentsText.detail.tiedThirdLabel : `${entry.rank}e`}
                </span>
                <span className="font-semibold text-[#101B3D]">{entry.name}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Vue mobile tour par tour */}
      <div className="md:hidden">
        <div role="tablist" aria-label="Tours du tableau" className="flex gap-1 overflow-x-auto bg-[#EEF2F9] p-1">
          {rounds.map((round) => (
            <button
              key={round}
              type="button"
              role="tab"
              aria-selected={mobileRound === round}
              onClick={() => setMobileRound(round)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap px-3 text-xs font-semibold transition-colors ${
                mobileRound === round ? 'bg-[#101B3D] text-white' : 'text-[#4A5878]'
              }`}
            >
              {roundTitle(round, totalRounds)}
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

      {/* Vue bureau complète */}
      <div className="hidden overflow-x-auto border border-[#D8E0EE] bg-white p-6 md:block">
        <div
          className="grid gap-8"
          style={{
            gridTemplateColumns: `repeat(${rounds.length}, minmax(220px, 1fr))`,
            minWidth: `${Math.max(rounds.length * 240, 680)}px`,
          }}
        >
          {rounds.map((round) => {
            const roundMatches = mainMatches
              .filter((m) => m.round === round)
              .sort((a, b) => a.position - b.position);
            return (
              <div key={round} className="flex flex-col">
                <div className="mb-4 flex items-baseline justify-between border-b border-[#101B3D] pb-1.5">
                  <span className="font-display text-lg font-bold text-[#101B3D]">
                    {roundTitle(round, totalRounds)}
                  </span>
                  <span className="text-xs text-[#4A5878] tabular-nums">
                    {roundMatches.length} {roundMatches.length > 1 ? 'matchs' : 'match'}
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
                          className="pointer-events-none absolute -right-4 top-1/2 h-px w-4 bg-[#D8E0EE]"
                        />
                      )}
                      {match.round > 1 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -left-4 top-1/2 h-px w-4 bg-[#D8E0EE]"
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
