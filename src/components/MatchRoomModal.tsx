import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  MessageSquare,
  Send,
  ShieldAlert,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  evaluateLobbyExpiration,
  evaluateMatchReports,
  formatCountdown,
  getDefaultVetoPool,
  getRemainingVetoItems,
  isSafeProofUrl,
  parseVetoBanEntry,
} from '../domain/matchRoom';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type {
  MatchMessageDoc,
  MatchReportDoc,
  ParticipantDoc,
  PersistedMatchDoc,
  TournamentDoc,
} from '../domain/types';
import {
  recordMatchResultAndAdvance,
  setParticipantStatus,
} from '../firebase/arenaService';
import {
  callAdminForMatch,
  configureMatchVeto,
  deleteMatchMessage,
  flagDoubleAbsence,
  markSideReady,
  rescheduleMatch,
  sendMatchMessage,
  submitMatchReport,
  submitMatchVetoBan,
  subscribeMatchMessages,
  subscribeMatchReports,
  swapMatchSides,
  updateGameCode,
} from '../firebase/matchRoomService';
import { matchRoomText } from '../i18n/matchRoom';
import { StatusIndicator } from './StatusIndicator';

interface MatchRoomModalProps {
  tournament: TournamentDoc;
  match: PersistedMatchDoc;
  allMatches: PersistedMatchDoc[];
  participants: ParticipantDoc[];
  user: User | null;
  isOwner: boolean;
  onClose: () => void;
  onRequireSignIn: () => void;
}

function toDatetimeLocalInput(date?: Date): string {
  const d = date ?? new Date(Date.now() + 30 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MatchRoomModal({
  tournament,
  match,
  allMatches,
  participants,
  user,
  isOwner,
  onClose,
  onRequireSignIn,
}: MatchRoomModalProps) {
  const [reports, setReports] = useState<MatchReportDoc[]>([]);
  const [messages, setMessages] = useState<MatchMessageDoc[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Code de partie
  const [gameCodeDraft, setGameCodeDraft] = useState(match.gameCode ?? '');
  const [copiedCode, setCopiedCode] = useState(false);

  // Veto config
  const [vetoDraft, setVetoDraft] = useState(() =>
    (match.vetoPool && match.vetoPool.length > 0
      ? match.vetoPool
      : getDefaultVetoPool(tournament.gameId)
    ).join('\n'),
  );

  // Déclaration de score joueur
  const [repScoreA, setRepScoreA] = useState(String(match.scoreA));
  const [repScoreB, setRepScoreB] = useState(String(match.scoreB));
  const [repWinner, setRepWinner] = useState(match.sideAId ?? '');
  const [repProof, setRepProof] = useState('');
  const [repNote, setRepNote] = useState('');

  // Chat
  const [chatDraft, setChatDraft] = useState('');

  // Appeler un admin
  const [showCallAdmin, setShowCallAdmin] = useState(false);
  const [callReason, setCallReason] = useState('');

  // Outils organisateur
  const [adminScoreA, setAdminScoreA] = useState(String(match.scoreA));
  const [adminScoreB, setAdminScoreB] = useState(String(match.scoreB));
  const [adminWinner, setAdminWinner] = useState(match.winnerId ?? match.sideAId ?? '');
  const [adminNote, setAdminNote] = useState('');
  const [rescheduleInput, setRescheduleInput] = useState(() =>
    toDatetimeLocalInput(match.scheduledAtUtc),
  );

  const actorSide: 'A' | 'B' | null = useMemo(() => {
    if (!user) return null;
    if (match.sideAId && match.sideAId === user.uid) return 'A';
    if (match.sideBId && match.sideBId === user.uid) return 'B';
    return null;
  }, [match.sideAId, match.sideBId, user]);

  const canAccessPrivateFeeds = Boolean(user && (isOwner || actorSide));
  const matchLabel = match.isThirdPlace
    ? 'Petite finale'
    : `Match ${match.round}.${match.position + 1}`;

  useEffect(() => {
    setGameCodeDraft(match.gameCode ?? '');
    setAdminScoreA(String(match.scoreA));
    setAdminScoreB(String(match.scoreB));
    setAdminWinner(match.winnerId ?? match.sideAId ?? '');
  }, [match.gameCode, match.scoreA, match.scoreB, match.winnerId, match.sideAId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!canAccessPrivateFeeds) {
      setReports([]);
      setMessages([]);
      return;
    }
    const unsubReports = subscribeMatchReports(
      tournament.id,
      match.id,
      (rows) => setReports(rows.filter((r) => r.matchId === match.id)),
      () => {},
    );
    const unsubMessages = subscribeMatchMessages(
      tournament.id,
      match.id,
      (rows) => setMessages(rows.filter((m) => m.matchId === match.id)),
      () => {},
    );
    return () => {
      unsubReports();
      unsubMessages();
    };
  }, [canAccessPrivateFeeds, tournament.id, match.id]);

  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const reportOutcome = useMemo(
    () => evaluateMatchReports(reports, match.autoValidateAtUtc, now),
    [reports, match.autoValidateAtUtc, now],
  );
  const lobbyCheck = useMemo(
    () => evaluateLobbyExpiration(Boolean(match.readyA), Boolean(match.readyB), match.lobbyDeadlineUtc, now),
    [match.readyA, match.readyB, match.lobbyDeadlineUtc, now],
  );
  const nextMatchAlreadyStarted = useMemo(() => {
    if (!match.nextMatchId || match.state !== 'completed') return false;
    const next = allMatches.find((m) => m.id === match.nextMatchId);
    return Boolean(next && (next.state === 'ongoing' || next.state === 'completed'));
  }, [allMatches, match.nextMatchId, match.state]);

  const lobbyRemainingMs = match.lobbyDeadlineUtc
    ? Math.max(0, match.lobbyDeadlineUtc.getTime() - nowMs)
    : null;

  const feedbackClear = () => {
    setError(null);
    setNotice(null);
  };

  const handleReady = async () => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!actorSide) return;
    feedbackClear();
    setBusy(true);
    try {
      await markSideReady({ tournamentId: tournament.id, match, side: actorSide });
      setNotice(matchRoomText.readyConfirmed);
    } catch {
      setError('Impossible de confirmer votre présence pour le moment.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!gameCodeDraft.trim()) return;
    feedbackClear();
    setBusy(true);
    try {
      await updateGameCode(tournament.id, match.id, gameCodeDraft);
      setNotice('Code de partie mis à jour.');
    } catch {
      setError('Impossible d’enregistrer le code de partie.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!match.gameCode) return;
    try {
      await navigator.clipboard.writeText(match.gameCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setError('Copie automatique impossible.');
    }
  };

  const handleConfigureVeto = async () => {
    const pool = vetoDraft
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    feedbackClear();
    setBusy(true);
    try {
      await configureMatchVeto({ tournamentId: tournament.id, matchId: match.id, pool });
      setNotice('Veto activé pour ce match.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’activer le veto.');
    } finally {
      setBusy(false);
    }
  };

  const handleVetoBan = async (item: string) => {
    if (!actorSide) return;
    feedbackClear();
    setBusy(true);
    try {
      await submitMatchVetoBan({ tournamentId: tournament.id, match, actorSide, item });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’appliquer ce bannissement.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !actorSide || !match.sideAId || !match.sideBId) return;
    const sA = Number(repScoreA);
    const sB = Number(repScoreB);
    if (!Number.isInteger(sA) || !Number.isInteger(sB) || sA < 0 || sB < 0) {
      setError('Les scores doivent être des entiers positifs ou nuls.');
      return;
    }
    if (repWinner !== match.sideAId && repWinner !== match.sideBId) {
      setError('Sélectionnez le vainqueur.');
      return;
    }
    if (!isSafeProofUrl(repProof)) {
      setError('Le lien de capture d’écran doit commencer par https://.');
      return;
    }

    feedbackClear();
    setBusy(true);
    try {
      const outcome = await submitMatchReport({
        tournamentId: tournament.id,
        match,
        existingReports: reports,
        authorId: user.uid,
        side: actorSide,
        scoreA: sA,
        scoreB: sB,
        claimedWinnerId: repWinner,
        proofUrl: repProof,
        note: repNote,
      });
      setRepProof('');
      setRepNote('');
      if (outcome === 'dispute') {
        setError(matchRoomText.reportDisputeTitle);
      } else if (outcome === 'matched') {
        setNotice('Déclarations identiques enregistrées : validation prête.');
      } else {
        setNotice('Déclaration enregistrée. Le minuteur de 10 min est lancé.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’envoyer la déclaration.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !chatDraft.trim()) return;
    feedbackClear();
    setBusy(true);
    try {
      await sendMatchMessage({
        tournamentId: tournament.id,
        matchId: match.id,
        authorId: user.uid,
        authorName: user.displayName || (isOwner ? 'Organisateur' : 'Joueur'),
        authorRole: isOwner ? 'organizer' : 'player',
        body: chatDraft,
      });
      setChatDraft('');
    } catch {
      setError('Impossible d’envoyer le message.');
    } finally {
      setBusy(false);
    }
  };

  const handleCallAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    feedbackClear();
    setBusy(true);
    try {
      await callAdminForMatch({
        spaceId: tournament.spaceId,
        tournamentId: tournament.id,
        matchId: match.id,
        authorId: user.uid,
        matchLabel,
        reason: callReason,
        isMatchParticipant: Boolean(actorSide),
        existingLog: match.resolutionLog,
      });
      setCallReason('');
      setShowCallAdmin(false);
      setNotice(matchRoomText.callAdminSent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de transmettre la demande.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminOfficialSave = async (
    winnerId: string,
    scoreA: number,
    scoreB: number,
    logMessage: string,
    forfeitWinnerId?: string,
  ) => {
    if (!isOwner) return;
    feedbackClear();
    setBusy(true);
    try {
      await recordMatchResultAndAdvance({
        tournamentId: tournament.id,
        currentMatches: allMatches,
        matchId: match.id,
        winnerId,
        scoreA,
        scoreB,
        logMessage,
        forfeitWinnerId,
      });
      setAdminNote('');
      setNotice('Décision enregistrée et tableau mis à jour.');
    } catch {
      setError('Impossible d’enregistrer cette décision.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisqualify = async (side: 'A' | 'B') => {
    if (!isOwner || !match.sideAId || !match.sideBId) return;
    const loserId = side === 'A' ? match.sideAId : match.sideBId;
    const loserName = side === 'A' ? match.sideAName : match.sideBName;
    const winnerId = side === 'A' ? match.sideBId : match.sideAId;
    const winnerName = side === 'A' ? match.sideBName : match.sideAName;
    feedbackClear();
    setBusy(true);
    try {
      await recordMatchResultAndAdvance({
        tournamentId: tournament.id,
        currentMatches: allMatches,
        matchId: match.id,
        winnerId,
        scoreA: side === 'A' ? 0 : 1,
        scoreB: side === 'B' ? 0 : 1,
        forfeitWinnerId: winnerId,
        logMessage: `${loserName ?? side} disqualifié. Victoire par forfait pour ${winnerName ?? 'l’adversaire'}.`,
      });
      if (participants.some((p) => p.id === loserId)) {
        await setParticipantStatus(tournament.id, loserId, 'disqualified');
      }
      setNotice(`${loserName ?? side} disqualifié et tableau mis à jour.`);
    } catch {
      setError('Impossible d’appliquer la disqualification.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyLobbyTimeout = async () => {
    if (!isOwner || !lobbyCheck.outcome) return;
    if (lobbyCheck.outcome.status === 'forfeit' && match.sideAId && match.sideBId) {
      const winnerId = lobbyCheck.outcome.winnerSide === 'A' ? match.sideAId : match.sideBId;
      await handleAdminOfficialSave(
        winnerId,
        lobbyCheck.outcome.winnerSide === 'A' ? 1 : 0,
        lobbyCheck.outcome.winnerSide === 'B' ? 1 : 0,
        lobbyCheck.outcome.reason,
        winnerId,
      );
      return;
    }
    if (lobbyCheck.outcome.status === 'admin_needed') {
      feedbackClear();
      setBusy(true);
      try {
        await flagDoubleAbsence(tournament.id, match);
        setError(matchRoomText.adminDoubleAbsent);
      } catch {
        setError('Impossible de signaler la double absence.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleReschedule = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = new Date(rescheduleInput);
    if (Number.isNaN(parsed.getTime())) {
      setError('Indiquez une date et une heure valides.');
      return;
    }
    feedbackClear();
    setBusy(true);
    try {
      await rescheduleMatch(tournament.id, match, parsed, tournament.lobbyTimeoutMinutes);
      setNotice('Horaire reprogrammé.');
    } catch {
      setError('Impossible de reprogrammer cette rencontre.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwap = async () => {
    feedbackClear();
    setBusy(true);
    try {
      await swapMatchSides(tournament.id, match);
      setNotice('Camps inversés.');
    } catch {
      setError('Impossible d’inverser les camps.');
    } finally {
      setBusy(false);
    }
  };

  const vetoPool = match.vetoPool ?? [];
  const vetoBans = match.vetoBans ?? [];
  const vetoRemaining = getRemainingVetoItems(vetoPool, vetoBans);
  const canEditCode = Boolean((actorSide || isOwner) && match.state !== 'completed' && match.state !== 'cancelled');
  const canReport = Boolean(
    actorSide &&
      match.sideAId &&
      match.sideBId &&
      (match.state === 'ready' || match.state === 'ongoing' || match.state === 'dispute'),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-room-title"
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/75 backdrop-blur-sm p-0 sm:items-start sm:p-4 sm:py-8"
      onClick={onClose}
    >
      <div
        className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[var(--separator)] bg-[var(--bg-surface)] px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="match-room-title" className="font-display text-2xl font-bold leading-none">
                {matchRoomText.title} · {matchLabel}
              </h2>
              <StatusIndicator state={match.state} dark />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">Bo{match.bestOf}</span>
              {match.scheduledAtUtc && (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatUtcInLocalZone(match.scheduledAtUtc)}</span>
                </span>
              )}
              {lobbyRemainingMs !== null && match.state === 'ready' && (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] tabular-nums">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lobbyRemainingMs > 0
                      ? `${matchRoomText.lobbyCountdownLabel} : ${formatCountdown(lobbyRemainingMs)}`
                      : matchRoomText.lobbyExpiredLabel}
                  </span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={matchRoomText.close}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] hover:border-[var(--separator)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Bandeau tableau de stade */}
        <section className="grid grid-cols-11 items-center bg-[#0B1E5B] px-5 py-5 text-white">
          <div className="col-span-4 min-w-0">
            <div className="text-xs text-white/70">
              Camp A{match.sideASeed ? ` · #${match.sideASeed}` : ''}
            </div>
            <div className="font-display truncate text-2xl font-bold sm:text-3xl">
              {match.sideAName ?? 'À déterminer'}
            </div>
            <div className="mt-1 text-xs text-white/80">
              {match.readyA ? 'Prêt' : 'Pas encore prêt'}
            </div>
          </div>

          <div className="col-span-3 text-center">
            <div className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
              {match.state === 'completed' ? `${match.scoreA} – ${match.scoreB}` : 'VS'}
            </div>
          </div>

          <div className="col-span-4 min-w-0 text-right">
            <div className="text-xs text-white/70">
              Camp B{match.sideBSeed ? ` · #${match.sideBSeed}` : ''}
            </div>
            <div className="font-display truncate text-2xl font-bold sm:text-3xl">
              {match.sideBName ?? 'À déterminer'}
            </div>
            <div className="mt-1 text-xs text-white/80">
              {match.readyB ? 'Prêt' : 'Pas encore prêt'}
            </div>
          </div>
        </section>

        <div className="space-y-5 p-5">
          {match.adminInterventionNeeded && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border border-[#FB7185]/50 bg-[#FB7185]/12 px-4 py-3 text-sm text-[#FDA4AF]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {match.disputeReason ?? 'Intervention de l’organisateur demandée pour cette rencontre.'}
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 border border-[#FB7185]/40 bg-[var(--bg-surface)] px-4 py-3 text-sm text-[#FDA4AF]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="flex items-start gap-2 border border-[#34D399]/40 bg-[#34D399]/10 px-4 py-3 text-sm text-[var(--text-primary)]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Colonne principale */}
            <div className="space-y-5 lg:col-span-7">
              {/* Présence & code de partie */}
              <section className="space-y-4 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-display text-xl font-bold">{matchRoomText.readySection}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {match.readyA && match.readyB
                        ? matchRoomText.bothReadyNote
                        : matchRoomText.waitingOpponentReady}
                    </p>
                  </div>
                  {actorSide && match.state !== 'completed' && match.state !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busy || (actorSide === 'A' ? Boolean(match.readyA) : Boolean(match.readyB))}
                      onClick={() => void handleReady()}
                      className="min-h-[44px] shrink-0 bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
                    >
                      {(actorSide === 'A' ? match.readyA : match.readyB)
                        ? matchRoomText.readyConfirmed
                        : matchRoomText.readyButton}
                    </button>
                  )}
                </div>

                {isOwner &&
                  lobbyCheck.expired &&
                  match.state === 'ready' &&
                  (!match.readyA || !match.readyB) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--separator)] pt-3">
                      <span className="text-xs font-medium text-[#FDA4AF]">
                        {lobbyCheck.outcome?.status === 'admin_needed'
                          ? matchRoomText.adminDoubleAbsent
                          : lobbyCheck.outcome?.status === 'forfeit'
                            ? lobbyCheck.outcome.reason
                            : ''}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApplyLobbyTimeout()}
                        className="min-h-[38px] bg-[#E11D48] px-3.5 text-xs font-semibold text-white"
                      >
                        {matchRoomText.applyLobbyTimeout}
                      </button>
                    </div>
                  )}

                {/* Code de partie */}
                <div className="border-t border-[var(--separator)] pt-4">
                  <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    {matchRoomText.gameCodeLabel}
                  </div>
                  {canEditCode ? (
                    <form onSubmit={handleSaveCode} className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={gameCodeDraft}
                        onChange={(e) => setGameCodeDraft(e.target.value)}
                        placeholder={matchRoomText.gameCodePlaceholder}
                        maxLength={40}
                        className="min-h-[42px] flex-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm font-semibold tracking-wide"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[42px] bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                      >
                        {matchRoomText.gameCodeSave}
                      </button>
                      {match.gameCode && (
                        <button
                          type="button"
                          onClick={() => void handleCopyCode()}
                          className="inline-flex min-h-[42px] items-center gap-1.5 border border-[var(--separator)] px-3 text-xs font-semibold"
                        >
                          {copiedCode ? (
                            <Check className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedCode ? matchRoomText.gameCodeCopied : matchRoomText.gameCodeCopy}</span>
                        </button>
                      )}
                    </form>
                  ) : match.gameCode ? (
                    <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface-secondary)] px-3 py-2">
                      <span className="font-display text-xl font-bold tracking-wide">
                        {match.gameCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
                      >
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedCode ? matchRoomText.gameCodeCopied : matchRoomText.gameCodeCopy}</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">{matchRoomText.gameCodeEmpty}</p>
                  )}
                </div>
              </section>

              {/* Veto */}
              {(match.vetoEnabled || isOwner) && match.state !== 'completed' && (
                <section className="space-y-3 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
                  <h3 className="font-display text-xl font-bold">{matchRoomText.vetoTitle}</h3>

                  {!match.vetoEnabled && isOwner ? (
                    <div className="space-y-2.5">
                      <label htmlFor="veto-pool" className="block text-xs text-[var(--text-secondary)]">
                        {matchRoomText.vetoPoolLabel}
                      </label>
                      <textarea
                        id="veto-pool"
                        rows={4}
                        value={vetoDraft}
                        onChange={(e) => setVetoDraft(e.target.value)}
                        className="w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-2.5 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfigureVeto()}
                        className="min-h-[40px] rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-4 text-xs font-semibold hover:border-[var(--separator)]"
                      >
                        {matchRoomText.vetoStartBtn}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--text-secondary)]">
                        {match.vetoComplete ? (
                          <>
                            {matchRoomText.vetoDoneLabel}{' '}
                            <strong className="text-[var(--text-primary)]">
                              {vetoRemaining[0] ?? '—'}
                            </strong>
                          </>
                        ) : (
                          <>
                            {matchRoomText.vetoTurnLabel}{' '}
                            <strong className="text-[var(--text-primary)]">
                              {match.vetoTurn === 'B'
                                ? match.sideBName ?? 'Camp B'
                                : match.sideAName ?? 'Camp A'}
                            </strong>
                          </>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {vetoPool.map((item) => {
                          const banEntry = vetoBans.find((b) => parseVetoBanEntry(b).item === item);
                          const isBanned = Boolean(banEntry);
                          const isFinalPick = match.vetoComplete && !isBanned;
                          const canBan =
                            !isBanned &&
                            !match.vetoComplete &&
                            actorSide !== null &&
                            actorSide === match.vetoTurn;
                          return (
                            <button
                              key={item}
                              type="button"
                              disabled={!canBan || busy}
                              onClick={() => void handleVetoBan(item)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 border px-3 text-xs font-semibold ${
                                isFinalPick
                                  ? 'border-[#34D399]/60 bg-[#34D399]/12 text-[#6EE7B7]'
                                  : isBanned
                                    ? 'border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] line-through'
                                    : canBan
                                      ? 'border-[var(--accent-text)] bg-[var(--bg-surface)] text-[var(--accent-text)] hover:bg-[var(--accent)]/5'
                                      : 'border-[var(--separator)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                              }`}
                            >
                              {isBanned && <Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                              <span>{item}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Déclaration de résultat */}
              <section className="space-y-4 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
                <div>
                  <h3 className="font-display text-xl font-bold">{matchRoomText.reportTitle}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{matchRoomText.reportSubtitle}</p>
                </div>

                {/* État de réconciliation */}
                {reportOutcome.kind === 'awaiting_opponent' && (
                  <div className="flex items-center justify-between gap-3 border border-[#F5B700]/50 bg-[#F5B700]/15 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {matchRoomText.reportAwaitingTitle} (camp {reportOutcome.submittedBy})
                    </span>
                    <span className="font-display text-lg font-bold tabular-nums">
                      {formatCountdown(reportOutcome.remainingMs)}
                    </span>
                  </div>
                )}

                {reportOutcome.kind === 'auto_validate_ready' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#F5B700]/50 bg-[#F5B700]/20 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {matchRoomText.reportAutoValidateReady} ({reportOutcome.report.scoreA}–{reportOutcome.report.scoreB})
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleAdminOfficialSave(
                            reportOutcome.report.claimedWinnerId,
                            reportOutcome.report.scoreA,
                            reportOutcome.report.scoreB,
                            `Validation automatique après délai de 10 min (${reportOutcome.report.scoreA}-${reportOutcome.report.scoreB}).`,
                          )
                        }
                        className="min-h-[36px] bg-[#0B1E5B] px-3 text-xs font-semibold text-white"
                      >
                        {matchRoomText.reportApplyAuto}
                      </button>
                    )}
                  </div>
                )}

                {reportOutcome.kind === 'validated' && match.state !== 'completed' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#34D399]/60 bg-[#34D399]/12 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#6EE7B7]">
                      {matchRoomText.reportMatchedTitle} ({reportOutcome.scoreA}–{reportOutcome.scoreB})
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleAdminOfficialSave(
                            reportOutcome.winnerId,
                            reportOutcome.scoreA,
                            reportOutcome.scoreB,
                            `Déclarations concordantes validées (${reportOutcome.scoreA}-${reportOutcome.scoreB}).`,
                          )
                        }
                        className="min-h-[36px] bg-[#059669] px-3 text-xs font-semibold text-white"
                      >
                        {matchRoomText.reportApplyValidated}
                      </button>
                    )}
                  </div>
                )}

                {reportOutcome.kind === 'dispute' && (
                  <div className="border border-[#FB7185]/50 bg-[#FB7185]/12 px-3.5 py-2.5 text-xs font-semibold text-[#FDA4AF]">
                    {matchRoomText.reportDisputeTitle} — {reportOutcome.reason}
                  </div>
                )}

                {canReport && (
                  <form onSubmit={handleSubmitReport} className="space-y-3 border-t border-[var(--separator)] pt-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="mr-score-a" className="mb-1 block text-xs font-medium">
                          {match.sideAName ?? matchRoomText.reportScoreA}
                        </label>
                        <input
                          id="mr-score-a"
                          type="number"
                          min={0}
                          step={1}
                          value={repScoreA}
                          onChange={(e) => setRepScoreA(e.target.value)}
                          className="font-display min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xl font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="mr-score-b" className="mb-1 block text-xs font-medium">
                          {match.sideBName ?? matchRoomText.reportScoreB}
                        </label>
                        <input
                          id="mr-score-b"
                          type="number"
                          min={0}
                          step={1}
                          value={repScoreB}
                          onChange={(e) => setRepScoreB(e.target.value)}
                          className="font-display min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xl font-bold tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: match.sideAId ?? '', name: match.sideAName ?? 'Camp A' },
                        { id: match.sideBId ?? '', name: match.sideBName ?? 'Camp B' },
                      ].map((side) => (
                        <label
                          key={side.id}
                          className={`flex min-h-[42px] cursor-pointer items-center gap-2 border px-3 text-xs font-semibold ${
                            repWinner === side.id
                              ? 'border-[#34D399]/60 bg-[#34D399]/10'
                              : 'border-[var(--separator)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="mrWinner"
                            checked={repWinner === side.id}
                            onChange={() => setRepWinner(side.id)}
                            className="h-4 w-4 accent-[#10B981]"
                          />
                          <span className="truncate">{side.name}</span>
                        </label>
                      ))}
                    </div>

                    <input
                      type="url"
                      value={repProof}
                      onChange={(e) => setRepProof(e.target.value)}
                      placeholder={matchRoomText.reportProofLabel}
                      className="min-h-[42px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={repNote}
                      onChange={(e) => setRepNote(e.target.value)}
                      placeholder={matchRoomText.reportNoteLabel}
                      maxLength={300}
                      className="min-h-[42px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[44px] w-full bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                    >
                      {busy ? matchRoomText.reportSubmitting : matchRoomText.reportSubmit}
                    </button>
                  </form>
                )}

                {reports.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--separator)] pt-3">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      {matchRoomText.reportSubmittedList}
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {reports.map((r) => (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface-secondary)] px-3 py-2"
                        >
                          <span className="font-semibold tabular-nums">
                            Camp {r.side} : {r.scoreA} – {r.scoreB}
                          </span>
                          <div className="flex items-center gap-3">
                            {r.proofUrl && isSafeProofUrl(r.proofUrl) && (
                              <a
                                href={r.proofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[var(--accent-text)] hover:underline"
                              >
                                Voir la preuve
                              </a>
                            )}
                            {r.note && <span className="text-[var(--text-secondary)]">{r.note}</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {/* Outils organisateur */}
              {isOwner && match.sideAId && match.sideBId && (
                <section className="space-y-4 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
                  <h3 className="font-display text-xl font-bold">
                    {matchRoomText.adminToolsTitle}
                  </h3>

                  {nextMatchAlreadyStarted && (
                    <p className="border border-[#F5B700]/50 bg-[#F5B700]/15 px-3 py-2 text-xs">
                      Attention : le tour suivant a déjà commencé. Corriger ce résultat mettra à jour son adversaire.
                    </p>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const sA = Number(adminScoreA);
                      const sB = Number(adminScoreB);
                      if (!Number.isInteger(sA) || !Number.isInteger(sB) || sA < 0 || sB < 0) {
                        setError('Scores invalides.');
                        return;
                      }
                      if (!adminWinner) {
                        setError('Choisissez un vainqueur.');
                        return;
                      }
                      const label =
                        match.state === 'dispute'
                          ? `Litige tranché (${sA}-${sB})${adminNote.trim() ? ` · ${adminNote.trim()}` : ''}`
                          : `Score officiel enregistré (${sA}-${sB})${adminNote.trim() ? ` · ${adminNote.trim()}` : ''}`;
                      void handleAdminOfficialSave(adminWinner, sA, sB, label);
                    }}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Score officiel ${match.sideAName ?? 'A'}`}
                        value={adminScoreA}
                        onChange={(e) => setAdminScoreA(e.target.value)}
                        className="font-display min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xl font-bold tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Score officiel ${match.sideBName ?? 'B'}`}
                        value={adminScoreB}
                        onChange={(e) => setAdminScoreB(e.target.value)}
                        className="font-display min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xl font-bold tabular-nums"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: match.sideAId, name: match.sideAName ?? 'Camp A' },
                        { id: match.sideBId, name: match.sideBName ?? 'Camp B' },
                      ].map((side) => (
                        <label
                          key={side.id}
                          className={`flex min-h-[40px] cursor-pointer items-center gap-2 border px-3 text-xs font-semibold ${
                            adminWinner === side.id
                              ? 'border-[#34D399]/60 bg-[#34D399]/10'
                              : 'border-[var(--separator)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="adminWinner"
                            checked={adminWinner === side.id}
                            onChange={() => setAdminWinner(side.id)}
                            className="h-4 w-4 accent-[#10B981]"
                          />
                          <span className="truncate">{side.name}</span>
                        </label>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder={matchRoomText.adminDisputeNotePlaceholder}
                      className="min-h-[40px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[42px] bg-[#0B1E5B] px-4 text-xs font-semibold text-white hover:bg-[#152d7a]"
                    >
                      {matchRoomText.adminResolveDispute}
                    </button>
                  </form>

                  <div className="grid gap-2 border-t border-[var(--separator)] pt-3 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleAdminOfficialSave(
                          match.sideBId!,
                          0,
                          1,
                          `Forfait camp A (${match.sideAName ?? 'A'}). Victoire ${match.sideBName ?? 'B'}.`,
                          match.sideBId!,
                        )
                      }
                      className="min-h-[38px] border border-[#FB7185]/40 px-3 text-xs font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/10"
                    >
                      {matchRoomText.adminForfeitA}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleAdminOfficialSave(
                          match.sideAId!,
                          1,
                          0,
                          `Forfait camp B (${match.sideBName ?? 'B'}). Victoire ${match.sideAName ?? 'A'}.`,
                          match.sideAId!,
                        )
                      }
                      className="min-h-[38px] border border-[#FB7185]/40 px-3 text-xs font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/10"
                    >
                      {matchRoomText.adminForfeitB}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDisqualify('A')}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 border border-[#FB7185]/40 px-3 text-xs font-semibold text-[#FDA4AF]"
                    >
                      <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{matchRoomText.adminDisqualifyA}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDisqualify('B')}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 border border-[#FB7185]/40 px-3 text-xs font-semibold text-[#FDA4AF]"
                    >
                      <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{matchRoomText.adminDisqualifyB}</span>
                    </button>
                  </div>

                  {match.state !== 'completed' && (
                    <div className="space-y-3 border-t border-[var(--separator)] pt-3">
                      <form onSubmit={handleReschedule} className="flex flex-wrap items-end gap-2">
                        <div className="flex-1">
                          <label htmlFor="mr-reschedule" className="mb-1 block text-xs text-[var(--text-secondary)]">
                            {matchRoomText.adminRescheduleLabel}
                          </label>
                          <input
                            id="mr-reschedule"
                            type="datetime-local"
                            value={rescheduleInput}
                            onChange={(e) => setRescheduleInput(e.target.value)}
                            className="min-h-[40px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[40px] border border-[var(--separator)] px-3 text-xs font-semibold"
                        >
                          {matchRoomText.adminRescheduleSave}
                        </button>
                      </form>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSwap()}
                        className="min-h-[38px] border border-[var(--separator)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--separator)] hover:text-[var(--text-primary)]"
                      >
                        {matchRoomText.adminSwapSides}
                      </button>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Colonne latérale : Chat, Appeler un admin, Journal */}
            <div className="space-y-5 lg:col-span-5">
              {/* Chat */}
              <section className="flex flex-col rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                <div className="flex items-center gap-2 border-b border-[var(--separator)] px-4 py-3">
                  <MessageSquare className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  <h3 className="font-display text-xl font-bold">{matchRoomText.chatTitle}</h3>
                </div>

                {!canAccessPrivateFeeds ? (
                  <p className="p-4 text-xs text-[var(--text-secondary)]">
                    La discussion est réservée aux joueurs de cette rencontre et à l’organisateur.
                  </p>
                ) : (
                  <>
                    <div className="max-h-72 min-h-[160px] space-y-2 overflow-y-auto p-4">
                      {messages.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">{matchRoomText.chatEmpty}</p>
                      ) : (
                        messages.map((msg) => (
                          <div key={msg.id} className="bg-[var(--bg-surface-secondary)] px-3 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {msg.authorName}
                                {msg.authorRole === 'organizer' ? ' · Organisateur' : ''}
                              </span>
                              {isOwner && (
                                <button
                                  type="button"
                                  aria-label="Supprimer ce message"
                                  onClick={() =>
                                    void deleteMatchMessage(tournament.id, match.id, msg.id)
                                  }
                                  className="text-[var(--text-secondary)] hover:text-[#FDA4AF]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-[var(--text-primary)]">{msg.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                    <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[var(--separator)] p-3">
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        placeholder={matchRoomText.chatPlaceholder}
                        maxLength={600}
                        className="min-h-[42px] flex-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy || !chatDraft.trim()}
                        aria-label={matchRoomText.chatSend}
                        className="flex min-h-[42px] min-w-[42px] items-center justify-center bg-[var(--accent)] text-white disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </form>
                  </>
                )}
              </section>

              {/* Appeler un admin */}
              {user && (
                <section className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-4">
                  <button
                    type="button"
                    onClick={() => setShowCallAdmin((v) => !v)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-[#FB7185]/40 px-4 text-xs font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/10"
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    <span>{matchRoomText.callAdminTitle}</span>
                  </button>

                  {showCallAdmin && (
                    <form onSubmit={handleCallAdmin} className="mt-3 space-y-2">
                      <textarea
                        rows={3}
                        value={callReason}
                        onChange={(e) => setCallReason(e.target.value)}
                        placeholder={matchRoomText.callAdminReasonPlaceholder}
                        className="w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-2.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy || callReason.trim().length < 8}
                        className="min-h-[40px] w-full bg-[#E11D48] px-4 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {matchRoomText.callAdminSend}
                      </button>
                    </form>
                  )}
                </section>
              )}

              {/* Journal des décisions */}
              <section className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-4">
                <h3 className="font-display mb-2 text-lg font-bold">
                  {matchRoomText.resolutionLogTitle}
                </h3>
                {!match.resolutionLog || match.resolutionLog.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">{matchRoomText.resolutionLogEmpty}</p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {[...match.resolutionLog].reverse().map((line, i) => (
                      <li key={`${i}-${line}`} className="border-b border-[var(--separator)] pb-1.5 last:border-0">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
