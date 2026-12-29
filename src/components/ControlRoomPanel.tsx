import { useEffect, useState } from 'react';
import { AlertTriangle, LifeBuoy, ShieldAlert } from 'lucide-react';
import { prioritizeControlRoomMatches } from '../domain/matchRoom';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type { PersistedMatchDoc, TicketDoc, TournamentDoc } from '../domain/types';
import { subscribeSpaceTickets, updateTicketStatus } from '../firebase/matchRoomService';
import { matchRoomText } from '../i18n/matchRoom';
import { StatusIndicator } from './StatusIndicator';

interface ControlRoomPanelProps {
  tournament: TournamentDoc;
  matches: PersistedMatchDoc[];
  organizerUid: string;
  onOpenMatch: (matchId: string) => void;
}

const TICKET_STATUS_LABELS = {
  open: 'Ouvert',
  in_progress: 'En cours',
  resolved: 'Résolu',
  closed: 'Fermé',
} as const;

export function ControlRoomPanel({
  tournament,
  matches,
  organizerUid,
  onOpenMatch,
}: ControlRoomPanelProps) {
  const [tickets, setTickets] = useState<TicketDoc[]>([]);

  useEffect(() => {
    const unsub = subscribeSpaceTickets(
      tournament.spaceId,
      tournament.id,
      (rows) => setTickets(rows),
      () => setTickets([]),
    );
    return unsub;
  }, [tournament.spaceId, tournament.id]);

  const orderedMatches = prioritizeControlRoomMatches(matches);
  const urgentMatches = orderedMatches.filter(
    (m) => m.state === 'dispute' || m.adminInterventionNeeded,
  );
  const regularMatches = orderedMatches.filter(
    (m) => m.state !== 'dispute' && !m.adminInterventionNeeded,
  );
  const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress');

  const renderMatchRow = (m: PersistedMatchDoc, urgent = false) => {
    const label = m.isThirdPlace ? 'Petite finale' : `Match ${m.round}.${m.position + 1}`;
    return (
      <div
        key={m.id}
        className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
          urgent ? 'bg-[#D1293D]/6' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg font-bold text-[#101B3D]">{label}</span>
            <StatusIndicator
              state={m.state}
              labelOverride={
                m.adminInterventionNeeded && m.state !== 'dispute'
                  ? 'Intervention admin'
                  : undefined
              }
            />
          </div>
          <div className="mt-0.5 text-sm font-semibold text-[#101B3D]">
            {m.sideAName ?? 'À déterminer'} vs {m.sideBName ?? 'À déterminer'}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-[#4A5878]">
            <span>
              Présence : A {m.readyA ? 'prêt' : 'en attente'} / B {m.readyB ? 'prêt' : 'en attente'}
            </span>
            {m.gameCode && <span>Code : {m.gameCode}</span>}
            {m.scheduledAtUtc && <span>{formatUtcInLocalZone(m.scheduledAtUtc)}</span>}
          </div>
          {m.disputeReason && (
            <p className="mt-1 text-xs font-medium text-[#D1293D]">{m.disputeReason}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenMatch(m.id)}
          className={`min-h-[42px] shrink-0 px-4 text-xs font-semibold ${
            urgent
              ? 'bg-[#D1293D] text-white hover:bg-[#b52234]'
              : 'border border-[#101B3D]/25 bg-white text-[#101B3D] hover:border-[#101B3D]'
          }`}
        >
          {matchRoomText.controlRoom.openMatch}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#101B3D]">
          {matchRoomText.controlRoom.title}
        </h2>
        <p className="text-sm text-[#4A5878]">{matchRoomText.controlRoom.subtitle}</p>
      </div>

      {/* Matchs à problème en haut */}
      <section className="border border-[#D8E0EE] bg-white">
        <div className="flex items-center gap-2 border-b border-[#D8E0EE] px-5 py-3">
          {urgentMatches.length > 0 ? (
            <ShieldAlert className="h-4 w-4 text-[#D1293D]" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[#4A5878]" aria-hidden="true" />
          )}
          <h3 className="font-display text-xl font-bold text-[#101B3D]">
            {matchRoomText.controlRoom.urgentSection} ({urgentMatches.length})
          </h3>
        </div>
        {urgentMatches.length === 0 ? (
          <p className="p-5 text-sm text-[#4A5878]">{matchRoomText.controlRoom.noUrgent}</p>
        ) : (
          <div className="divide-y divide-[#D1293D]/20">
            {urgentMatches.map((m) => renderMatchRow(m, true))}
          </div>
        )}
      </section>

      {/* Tickets / appels admin */}
      <section className="border border-[#D8E0EE] bg-white">
        <div className="flex items-center gap-2 border-b border-[#D8E0EE] px-5 py-3">
          <LifeBuoy className="h-4 w-4 text-[#4A5878]" aria-hidden="true" />
          <h3 className="font-display text-xl font-bold text-[#101B3D]">
            {matchRoomText.controlRoom.ticketsSection} ({openTickets.length})
          </h3>
        </div>
        {tickets.length === 0 ? (
          <p className="p-5 text-sm text-[#4A5878]">{matchRoomText.controlRoom.noTickets}</p>
        ) : (
          <ul className="divide-y divide-[#EEF2F9]">
            {tickets.map((t) => (
              <li
                key={t.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#101B3D]">{t.subject}</span>
                    <span className="text-xs text-[#4A5878]">
                      {TICKET_STATUS_LABELS[t.status]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-[#4A5878]">{t.body}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {t.matchId && (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(t.matchId!)}
                      className="min-h-[38px] border border-[#D8E0EE] px-3 text-xs font-semibold text-[#2447E8]"
                    >
                      {matchRoomText.controlRoom.openMatch}
                    </button>
                  )}
                  {t.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void updateTicketStatus(t.id, 'in_progress', organizerUid)}
                      className="min-h-[38px] border border-[#101B3D]/25 px-3 text-xs font-semibold"
                    >
                      {matchRoomText.controlRoom.markInProgress}
                    </button>
                  )}
                  {(t.status === 'open' || t.status === 'in_progress') && (
                    <button
                      type="button"
                      onClick={() => void updateTicketStatus(t.id, 'resolved', organizerUid)}
                      className="min-h-[38px] bg-[#0E7C52] px-3 text-xs font-semibold text-white"
                    >
                      {matchRoomText.controlRoom.markResolved}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Toutes les rencontres */}
      <section className="border border-[#D8E0EE] bg-white">
        <div className="border-b border-[#D8E0EE] px-5 py-3">
          <h3 className="font-display text-xl font-bold text-[#101B3D]">
            {matchRoomText.controlRoom.allMatchesSection} ({regularMatches.length})
          </h3>
        </div>
        {regularMatches.length === 0 ? (
          <p className="p-5 text-sm text-[#4A5878]">{matchRoomText.controlRoom.noMatches}</p>
        ) : (
          <div className="divide-y divide-[#EEF2F9]">
            {regularMatches.map((m) => renderMatchRow(m, false))}
          </div>
        )}
      </section>
    </div>
  );
}
