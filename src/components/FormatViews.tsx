import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trophy } from 'lucide-react';
import {
  DEFAULT_BR_KILL_POINTS,
  DEFAULT_BR_PLACEMENT_POINTS,
  computeBattleRoyaleStandings,
  computeRoundRobinOrSwissStandings,
  getGslGroupQualifiers,
  parseBrResultLine,
  type BattleRoyaleEntry,
  type FormatMatchNode,
} from '../domain/formats';
import type {
  CompetitionParticipant,
  ParticipantDoc,
  PersistedMatchDoc,
  TournamentDoc,
} from '../domain/types';
import { persistedMatchesToBracket } from '../firebase/arenaService';
import { formatsText } from '../i18n/formats';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
import { StatusIndicator } from './StatusIndicator';

interface FormatViewsProps {
  tournament: TournamentDoc;
  matches: PersistedMatchDoc[];
  participants: ParticipantDoc[];
  isOwner: boolean;
  busyAction?: boolean;
  onOpenMatch: (matchId: string) => void;
  onGenerateNextSwiss?: () => void;
  onAddBrResult?: (entry: BattleRoyaleEntry) => void;
}

function toFormatNodes(docs: PersistedMatchDoc[]): FormatMatchNode[] {
  const base = persistedMatchesToBracket(docs);
  return base.map((b, idx) => ({
    ...b,
    bracketSide: docs[idx]?.bracketSide,
    groupIndex: docs[idx]?.groupIndex,
    matchRole: docs[idx]?.matchRole,
  }));
}

function toCompetitionList(participants: ParticipantDoc[]): CompetitionParticipant[] {
  return participants
    .filter((p) => p.status !== 'withdrawn' && p.status !== 'disqualified')
    .map((p) => ({
      id: p.id,
      name: p.displayName,
      skillRating: p.skillRating,
      preSeed: p.hasPreSeed && typeof p.preSeed === 'number' ? p.preSeed : null,
      locked: p.locked,
    }));
}

function MatchRowCard({
  match,
  label,
  tbdLabel,
  onOpenMatch,
}: {
  match: FormatMatchNode;
  label?: string;
  tbdLabel: string;
  onOpenMatch: (matchId: string) => void;
}) {
  const sideAWin = match.state === 'completed' && match.winnerId && match.sideA?.id === match.winnerId;
  const sideBWin = match.state === 'completed' && match.winnerId && match.sideB?.id === match.winnerId;

  if (match.isBye) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
        {match.sideA ? (
          <span>
            <strong className="text-[var(--text-primary)]">{match.sideA.name}</strong> — BYE
          </span>
        ) : (
          <span>BYE</span>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenMatch(match.id)}
      className="ui-motion w-full overflow-hidden rounded-[14px] border border-[var(--separator)] bg-[var(--bg-surface)] text-left hover:border-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
        <span className="truncate">{label ?? `Bo${match.bestOf}`}</span>
        <StatusIndicator state={match.state} dark compact />
      </div>
      <div className="divide-y divide-[var(--separator)]">
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 text-[14px] ${
            sideAWin
              ? 'bg-[#34D399]/10 font-bold text-[#6EE7B7]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          <span className="truncate">{match.sideA?.name ?? tbdLabel}</span>
          <span className="text-[18px] font-bold leading-none tabular-nums">
            {match.scoreA}
          </span>
        </div>
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 text-[14px] ${
            sideBWin
              ? 'bg-[#34D399]/10 font-bold text-[#6EE7B7]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          <span className="truncate">{match.sideB?.name ?? tbdLabel}</span>
          <span className="text-[18px] font-bold leading-none tabular-nums">
            {match.scoreB}
          </span>
        </div>
      </div>
    </button>
  );
}

function groupByRound(nodes: FormatMatchNode[]): Array<[number, FormatMatchNode[]]> {
  const map = new Map<number, FormatMatchNode[]>();
  for (const n of nodes) {
    const list = map.get(n.round) ?? [];
    list.push(n);
    map.set(n.round, list);
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
}

export function FormatViews({
  tournament,
  matches,
  participants,
  isOwner,
  busyAction = false,
  onOpenMatch,
  onGenerateNextSwiss,
  onAddBrResult,
}: FormatViewsProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const tbdLabel = locale === 'en' ? 'TBD' : 'À déterminer';

  const nodes = useMemo(() => toFormatNodes(matches), [matches]);
  const compList = useMemo(() => toCompetitionList(participants), [participants]);

  // Battle Royale form
  const activeParticipants = useMemo(
    () => participants.filter((p) => p.status !== 'withdrawn' && p.status !== 'disqualified'),
    [participants],
  );
  const [brParticipantId, setBrParticipantId] = useState(activeParticipants[0]?.id ?? '');
  const [brPlacement, setBrPlacement] = useState('1');
  const [brKills, setBrKills] = useState('0');
  const [brFormError, setBrFormError] = useState<string | null>(null);

  if (tournament.format === 'battle_royale') {
    const killPoints = tournament.brKillPoints ?? DEFAULT_BR_KILL_POINTS;
    const placementTable =
      tournament.brPlacementPoints && tournament.brPlacementPoints.length > 0
        ? tournament.brPlacementPoints
        : DEFAULT_BR_PLACEMENT_POINTS;
    const parsedEntries = (tournament.brResults ?? [])
      .map(parseBrResultLine)
      .filter((e): e is BattleRoyaleEntry => e !== null);
    const standings = computeBattleRoyaleStandings(parsedEntries, placementTable, killPoints);

    const handleBrSubmit = (event: FormEvent) => {
      event.preventDefault();
      setBrFormError(null);
      const chosenId = brParticipantId || activeParticipants[0]?.id;
      const chosen = activeParticipants.find((p) => p.id === chosenId);
      if (!chosen) {
        setBrFormError(
          locale === 'en'
            ? 'Select a registered participant.'
            : 'Sélectionnez un participant inscrit.',
        );
        return;
      }
      const placement = Number(brPlacement);
      const kills = Number(brKills);
      if (!Number.isInteger(placement) || placement < 1) {
        setBrFormError(
          locale === 'en'
            ? 'Placement must be a positive integer (1, 2, 3…).'
            : 'Le rang doit être un entier positif (1, 2, 3…).',
        );
        return;
      }
      if (!Number.isInteger(kills) || kills < 0) {
        setBrFormError(
          locale === 'en'
            ? 'Kills must be zero or a positive integer.'
            : 'Le nombre d’éliminations doit être un entier positif ou nul.',
        );
        return;
      }
      onAddBrResult?.({
        participantId: chosen.id,
        displayName: chosen.displayName,
        placement,
        kills,
      });
      setBrKills('0');
    };

    return (
      <div className="space-y-6">
        <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
            {formatsText.br.scoringTitle}
          </h2>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            {formatsText.br.killPointsLabel} :{' '}
            <strong className="text-[var(--text-primary)] tabular-nums">{killPoints}</strong> ·{' '}
            {locale === 'en' ? 'Placements' : 'Rangs'} 1–{placementTable.length} :{' '}
            <strong className="text-[var(--text-primary)] tabular-nums">
              {placementTable.join(' / ')}
            </strong>
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">{formatsText.br.clearNote}</p>
        </section>

        {isOwner && activeParticipants.length > 0 && (
          <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-3 text-[18px] font-bold text-[var(--text-primary)]">
              {formatsText.br.entryTitle}
            </h3>
            <form onSubmit={handleBrSubmit} className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-5">
                <label
                  htmlFor="br-player"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  {formatsText.br.participantLabel}
                </label>
                <select
                  id="br-player"
                  value={brParticipantId || activeParticipants[0]?.id || ''}
                  onChange={(e) => setBrParticipantId(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
                >
                  {activeParticipants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="br-rank"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  {formatsText.br.placementLabel}
                </label>
                <input
                  id="br-rank"
                  type="number"
                  min={1}
                  step={1}
                  value={brPlacement}
                  onChange={(e) => setBrPlacement(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="br-kills"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  {formatsText.br.killsLabel}
                </label>
                <input
                  id="br-kills"
                  type="number"
                  min={0}
                  step={1}
                  value={brKills}
                  onChange={(e) => setBrKills(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] tabular-nums"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={busyAction}
                  className="ui-motion inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--accent)] px-4 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formatsText.br.addBtn}</span>
                </button>
              </div>
            </form>
            {brFormError && <p className="mt-2 text-[12px] text-[#FDA4AF]">{brFormError}</p>}
          </section>
        )}

        <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
          <div className="border-b border-[var(--separator)] px-5 py-3.5">
            <h3 className="text-[18px] font-bold text-[var(--text-primary)]">
              {ui.standings.title}
            </h3>
          </div>
          {standings.length === 0 ? (
            <p className="p-6 text-[14px] text-[var(--text-secondary)]">
              {locale === 'en'
                ? 'No match results recorded yet.'
                : 'Aucun résultat de manche enregistré pour le moment.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    <th className="px-4 py-3">{ui.standings.rank}</th>
                    <th className="px-4 py-3">{ui.standings.player}</th>
                    <th className="px-4 py-3 text-right">{formatsText.br.bestRank}</th>
                    <th className="px-4 py-3 text-right">{formatsText.br.placementPts}</th>
                    <th className="px-4 py-3 text-right">{formatsText.br.killPts}</th>
                    <th className="px-4 py-3 text-right">{formatsText.br.totalPts}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--separator)]">
                  {standings.map((row, index) => (
                    <tr key={row.participantId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-[16px] font-bold text-[var(--text-primary)] tabular-nums">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        {row.displayName}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        #{row.bestPlacement}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {row.placementPoints}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {row.killPoints}
                      </td>
                      <td className="px-4 py-3 text-right text-[18px] font-bold text-[var(--accent-text)] tabular-nums">
                        {row.totalPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (nodes.length === 0) {
    return (
      <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-8 text-center">
        <p className="text-[14px] text-[var(--text-secondary)]">
          {ui.tournaments.noBracketDesc}
        </p>
      </div>
    );
  }

  // DOUBLE ELIMINATION
  if (tournament.format === 'double_elim') {
    const winners = nodes.filter((m) => m.bracketSide === 'winners' || !m.bracketSide);
    const losers = nodes.filter((m) => m.bracketSide === 'losers');
    const grandFinal = nodes.filter((m) => m.bracketSide === 'grand_final');

    const renderSection = (title: string, items: FormatMatchNode[], accentHeader = false) => {
      const rounds = groupByRound(items);
      if (rounds.length === 0) return null;
      return (
        <section className="space-y-3">
          <h2
            className={`text-[20px] font-bold ${
              accentHeader ? 'text-[#F5B700]' : 'text-[var(--text-primary)]'
            }`}
          >
            {title}
          </h2>
          <div className="overflow-x-auto pb-2">
            <div className="flex min-w-max gap-5">
              {rounds.map(([roundNum, list]) => (
                <div key={roundNum} className="w-[260px] shrink-0 space-y-3">
                  <div className="border-b border-[var(--separator)] pb-1.5 text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    {accentHeader
                      ? formatsText.doubleElim.grandFinalTitle
                      : `${ui.standings.roundPrefix} ${roundNum}`}
                  </div>
                  <div className="space-y-3">
                    {list.map((m) => (
                      <MatchRowCard
                        key={m.id}
                        match={m}
                        tbdLabel={tbdLabel}
                        onOpenMatch={onOpenMatch}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    };

    return (
      <div className="space-y-8">
        {renderSection(formatsText.doubleElim.winnersTitle, winners)}
        {renderSection(formatsText.doubleElim.losersTitle, losers)}
        {renderSection(formatsText.doubleElim.grandFinalTitle, grandFinal, true)}
      </div>
    );
  }

  // GSL GROUPS
  if (tournament.format === 'gsl') {
    const groupsMap = new Map<number, FormatMatchNode[]>();
    for (const m of nodes) {
      const g = m.groupIndex ?? 0;
      const list = groupsMap.get(g) ?? [];
      list.push(m);
      groupsMap.set(g, list);
    }
    const groups = Array.from(groupsMap.entries()).sort((a, b) => a[0] - b[0]);

    const roleLabel = (role?: string) => {
      if (role === 'opening') return formatsText.gsl.opening;
      if (role === 'winners') return formatsText.gsl.winners;
      if (role === 'elimination') return formatsText.gsl.elimination;
      if (role === 'decider') return formatsText.gsl.decider;
      return undefined;
    };

    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map(([gIdx, groupMatches]) => {
          const qualifiers = getGslGroupQualifiers(groupMatches);
          const ordered = [...groupMatches].sort((a, b) => {
            if (a.round !== b.round) return a.round - b.round;
            return a.position - b.position;
          });
          return (
            <section
              key={gIdx}
              className="space-y-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-3">
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  {formatsText.gsl.groupPrefix} {String.fromCharCode(65 + gIdx)}
                </h2>
                <div className="flex flex-wrap gap-3 text-[12px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#6EE7B7]">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatsText.gsl.qualified1} : {qualifiers.first?.name ?? '—'}
                  </span>
                  <span className="text-[var(--accent-text)]">
                    {formatsText.gsl.qualified2} : {qualifiers.second?.name ?? '—'}
                  </span>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {ordered.map((m) => (
                  <MatchRowCard
                    key={m.id}
                    match={m}
                    label={roleLabel(m.matchRole)}
                    tbdLabel={tbdLabel}
                    onOpenMatch={onOpenMatch}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  // ROUND ROBIN & SWISS
  const isSwiss = tournament.format === 'swiss';
  const standings = computeRoundRobinOrSwissStandings(compList, nodes);
  const rounds = groupByRound(nodes);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--separator)] px-5 py-3.5">
          <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
            {ui.standings.title}
          </h2>
          {isSwiss && isOwner && onGenerateNextSwiss && (
            <button
              type="button"
              disabled={busyAction}
              onClick={onGenerateNextSwiss}
              className="ui-motion inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] bg-[var(--accent)] px-4 text-[13px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ui.standings.nextSwissRound}</span>
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <th className="px-4 py-3">{ui.standings.rank}</th>
                <th className="px-4 py-3">{ui.standings.player}</th>
                <th className="px-3 py-3 text-right">{ui.standings.played}</th>
                <th className="px-3 py-3 text-right">{ui.standings.wins}</th>
                <th className="px-3 py-3 text-right">{ui.standings.draws}</th>
                <th className="px-3 py-3 text-right">{ui.standings.losses}</th>
                <th className="px-3 py-3 text-right">{ui.standings.diff}</th>
                {isSwiss && (
                  <>
                    <th className="px-3 py-3 text-right">{formatsText.standings.buchholz}</th>
                    <th className="px-3 py-3 text-right">
                      {formatsText.standings.sonnebornBerger}
                    </th>
                  </>
                )}
                <th className="px-4 py-3 text-right">{ui.standings.score}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {standings.map((row, index) => (
                <tr key={row.participantId} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 text-[16px] font-bold text-[var(--text-primary)] tabular-nums">
                    {index + 1}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                    {row.name}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                    {row.played}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-[#6EE7B7] tabular-nums">
                    {row.wins}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                    {row.draws}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-[#FDA4AF] tabular-nums">
                    {row.losses}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                    {row.diff >= 0 ? `+${row.diff}` : row.diff}
                  </td>
                  {isSwiss && (
                    <>
                      <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {row.buchholz.toFixed(1)}
                      </td>
                      <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {row.sonnebornBerger.toFixed(1)}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3 text-right text-[18px] font-bold text-[var(--accent-text)] tabular-nums">
                    {row.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
          {ui.standings.scheduleTitle}
        </h2>
        <div className="space-y-5">
          {rounds.map(([roundNum, list]) => (
            <div key={roundNum} className="space-y-2.5">
              <div className="border-b border-[var(--separator)] pb-1 text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                {ui.standings.roundPrefix} {roundNum}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((m) => (
                  <MatchRowCard
                    key={m.id}
                    match={m}
                    tbdLabel={tbdLabel}
                    onOpenMatch={onOpenMatch}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
