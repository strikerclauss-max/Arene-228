import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Link2,
  Play,
  Plus,
  Trash2,
  Trophy,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { getGameById } from '../data/gamesCatalog';
import {
  ALLOWED_TOURNAMENT_TRANSITIONS,
  decideRegistrationSlot,
  evaluateTournamentLaunchGuard,
  formatUtcInLocalZone,
} from '../domain/tournamentLifecycle';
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
  ParticipantStatus,
  PersistedMatchDoc,
  TournamentDoc,
  TournamentStatus,
} from '../domain/types';
import {
  addParticipantByOrganizer,
  persistedMatchesToBracket,
  registerSelfForTournament,
  removeParticipantByOrganizer,
  setParticipantStatus,
  subscribeMatches,
  subscribeParticipants,
  subscribeTournament,
  updateTournamentStatus,
} from '../firebase/arenaService';
import {
  appendBattleRoyaleResult,
  duplicateNextOccurrence,
  generateNextSwissRoundBatch,
  launchPlayoffStageFromQualifiers,
  launchTournamentByFormat,
} from '../firebase/formatsService';
import { commonText } from '../i18n/common';
import { formatsText } from '../i18n/formats';
import { matchRoomText } from '../i18n/matchRoom';
import { tournamentsText } from '../i18n/tournaments';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
import { TournamentBracketView } from '../components/TournamentBracketView';
import { FormatViews } from '../components/FormatViews';
import { SeedingManager } from '../components/SeedingManager';
import { MatchRoomModal } from '../components/MatchRoomModal';
import { ControlRoomPanel } from '../components/ControlRoomPanel';
import { StatusIndicator } from '../components/StatusIndicator';
import { ExportMenu } from '../components/ExportMenu';

type DetailTab = 'bracket' | 'participants' | 'control_room' | 'controls';

interface TournamentDetailViewProps {
  tournamentId: string;
  user: User | null;
  onBack: () => void;
  onRequireSignIn: () => void;
  onOpenTournament?: (tournamentId: string) => void;
}

const TRANSITION_LABELS: Partial<Record<TournamentStatus, string>> = {
  published: 'Publier le tournoi',
  registration: 'Ouvrir les inscriptions',
  checkin: 'Ouvrir le check-in',
  seeding: 'Passer en préparation du tableau',
  completed: 'Marquer comme terminé',
};

const VISIBILITY_LABELS = {
  public: tournamentsText.wizard.visibilityPublic,
  unlisted: tournamentsText.wizard.visibilityUnlisted,
  invite_only: tournamentsText.wizard.visibilityInvite,
} as const;

export function TournamentDetailView({
  tournamentId,
  user,
  onBack,
  onRequireSignIn,
  onOpenTournament,
}: TournamentDetailViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const [tournament, setTournament] = useState<TournamentDoc | null>(null);
  const [participants, setParticipants] = useState<ParticipantDoc[]>([]);
  const [matches, setMatches] = useState<PersistedMatchDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DetailTab>('bracket');
  const [activeStage, setActiveStage] = useState<'main' | 'playoffs'>('main');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Formulaire organisateur : ajout d'un participant
  const [newName, setNewName] = useState('');
  const [newSkill, setNewSkill] = useState('1000');
  const [newPreSeed, setNewPreSeed] = useState('');
  const [newCheckInNow, setNewCheckInNow] = useState(true);

  // Paramètres de lancement
  const [seedingMode, setSeedingMode] = useState<'competitive' | 'direct'>('competitive');
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Salon de match actif (synchronisé en temps réel via matches)
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    let gotTournament = false;

    const unsubTournament = subscribeTournament(
      tournamentId,
      (doc) => {
        gotTournament = true;
        setTournament(doc);
        setLoading(false);
      },
      () => {
        setLoadError('Impossible de charger ce tournoi. Vérifiez le lien ou vos droits d’accès.');
        setLoading(false);
      },
    );

    const unsubParticipants = subscribeParticipants(
      tournamentId,
      (rows) => setParticipants(rows),
      () => {
        if (gotTournament) {
          setActionError('Impossible d’actualiser la liste des participants pour le moment.');
        }
      },
    );

    const unsubMatches = subscribeMatches(
      tournamentId,
      (rows) => setMatches(rows),
      () => {
        if (gotTournament) {
          setActionError('Impossible d’actualiser les rencontres pour le moment.');
        }
      },
    );

    return () => {
      unsubTournament();
      unsubParticipants();
      unsubMatches();
    };
  }, [tournamentId]);

  const isOwner = Boolean(user && tournament && tournament.ownerId === user.uid);
  const mainMatches = useMemo(() => matches.filter((m) => m.stageId !== 'playoffs'), [matches]);
  const playoffMatches = useMemo(() => matches.filter((m) => m.stageId === 'playoffs'), [matches]);
  const bracketMatches = useMemo(() => persistedMatchesToBracket(matches), [matches]);
  const mainBracketMatches = useMemo(() => persistedMatchesToBracket(mainMatches), [mainMatches]);
  const playoffBracketMatches = useMemo(
    () => persistedMatchesToBracket(playoffMatches),
    [playoffMatches],
  );

  const activeParticipants = useMemo(
    () => participants.filter((p) => p.status !== 'withdrawn' && p.status !== 'disqualified'),
    [participants],
  );
  const registeredOrConfirmed = useMemo(
    () =>
      participants.filter((p) => p.status === 'registered' || p.status === 'checked_in'),
    [participants],
  );
  const waitlistParticipants = useMemo(
    () => participants.filter((p) => p.status === 'waitlist'),
    [participants],
  );
  const confirmedCount = useMemo(
    () => participants.filter((p) => p.status === 'checked_in').length,
    [participants],
  );

  const myParticipant = useMemo(
    () => (user ? participants.find((p) => p.userId === user.uid) ?? null : null),
    [participants, user],
  );

  const myNextMatch = useMemo(() => {
    if (!user) return null;
    const candidateIds = new Set([user.uid]);
    if (myParticipant) candidateIds.add(myParticipant.id);
    return (
      bracketMatches.find(
        (m) =>
          !m.isBye &&
          (m.state === 'ready' || m.state === 'ongoing') &&
          ((m.sideA && candidateIds.has(m.sideA.id)) ||
            (m.sideB && candidateIds.has(m.sideB.id))),
      ) ?? null
    );
  }, [bracketMatches, myParticipant, user]);

  const launchGuard = useMemo(
    () =>
      tournament
        ? evaluateTournamentLaunchGuard(participants, tournament.minParticipants)
        : { canLaunch: false, confirmedCount: 0, missingCount: 2 },
    [participants, tournament],
  );

  const clearFeedback = () => {
    setActionError(null);
    setActionNotice(null);
  };

  const handleCopyShareLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'tournaments');
      url.searchParams.set('tournament', tournamentId);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setActionError('Impossible de copier le lien automatiquement.');
    }
  };

  const handleSelfRegister = async () => {
    if (!user || !tournament) {
      onRequireSignIn();
      return;
    }
    clearFeedback();
    setBusyAction(true);
    try {
      const slot = decideRegistrationSlot(registeredOrConfirmed.length, tournament.maxParticipants);
      const nextOrder =
        slot === 'waitlist'
          ? Math.max(0, ...waitlistParticipants.map((p) => p.waitlistOrder ?? 0)) + 1
          : undefined;
      await registerSelfForTournament({
        tournamentId: tournament.id,
        userId: user.uid,
        displayName: user.displayName || 'Joueur',
        status: slot,
        waitlistOrder: nextOrder,
      });
      setActionNotice(
        slot === 'waitlist'
          ? 'Inscription enregistrée en liste d’attente.'
          : 'Inscription confirmée. N’oubliez pas le check-in avant le début.',
      );
    } catch {
      setActionError('L’inscription a échoué. Vérifiez que les inscriptions sont bien ouvertes.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSelfStatusChange = async (nextStatus: 'checked_in' | 'withdrawn') => {
    if (!user || !tournament || !myParticipant) return;
    clearFeedback();
    setBusyAction(true);
    try {
      await setParticipantStatus(
        tournament.id,
        myParticipant.id,
        nextStatus,
        nextStatus === 'withdrawn' ? participants : undefined,
      );
      setActionNotice(
        nextStatus === 'checked_in'
          ? 'Présence confirmée pour le tournoi.'
          : 'Vous êtes désinscrit de ce tournoi.',
      );
    } catch {
      setActionError('Impossible de mettre à jour votre participation.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddParticipant = async (event: FormEvent) => {
    event.preventDefault();
    if (!tournament || !isOwner) return;
    const trimmed = newName.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setActionError('Le nom du participant doit contenir entre 2 et 60 caractères.');
      return;
    }
    const parsedSkill = Number(newSkill);
    if (!Number.isFinite(parsedSkill) || parsedSkill < 0 || parsedSkill > 5000) {
      setActionError('Le niveau indiqué doit être compris entre 0 et 5 000.');
      return;
    }
    let parsedPreSeed: number | null = null;
    if (newPreSeed.trim() !== '') {
      const n = Number(newPreSeed.trim());
      if (!Number.isInteger(n)) {
        setActionError('Le pré-seed doit être un nombre entier (0 et négatifs acceptés).');
        return;
      }
      parsedPreSeed = n;
    }

    clearFeedback();
    setBusyAction(true);
    try {
      const slot = decideRegistrationSlot(registeredOrConfirmed.length, tournament.maxParticipants);
      const status: 'registered' | 'waitlist' | 'checked_in' =
        slot === 'waitlist' ? 'waitlist' : newCheckInNow ? 'checked_in' : 'registered';
      const nextOrder =
        status === 'waitlist'
          ? Math.max(0, ...waitlistParticipants.map((p) => p.waitlistOrder ?? 0)) + 1
          : undefined;
      await addParticipantByOrganizer({
        tournamentId: tournament.id,
        displayName: trimmed,
        skillRating: parsedSkill,
        preSeed: parsedPreSeed,
        status,
        waitlistOrder: nextOrder,
      });
      setNewName('');
      setNewPreSeed('');
      setActionNotice(
        status === 'waitlist'
          ? `${trimmed} a été ajouté en liste d’attente.`
          : `${trimmed} a été ajouté au tournoi.`,
      );
    } catch {
      setActionError('Impossible d’ajouter ce participant.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleOrganizerParticipantStatus = async (
    participant: ParticipantDoc,
    status: ParticipantStatus,
  ) => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      await setParticipantStatus(
        tournament.id,
        participant.id,
        status,
        status === 'withdrawn' || status === 'disqualified' ? participants : undefined,
      );
      if (status === 'disqualified' || status === 'withdrawn') {
        setActionNotice(
          waitlistParticipants.length > 0
            ? `${participant.displayName} retiré. Le premier joueur en liste d’attente a été promu.`
            : `${participant.displayName} a été mis à jour.`,
        );
      } else {
        setActionNotice(`${participant.displayName} est maintenant confirmé.`);
      }
    } catch {
      setActionError('Impossible de modifier le statut de ce participant.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveParticipant = async (participant: ParticipantDoc) => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      await removeParticipantByOrganizer(tournament.id, participant.id);
      setActionNotice(`${participant.displayName} a été supprimé de la liste.`);
    } catch {
      setActionError('Impossible de supprimer ce participant.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransitionStatus = async (nextStatus: TournamentStatus) => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      await updateTournamentStatus(tournament.id, nextStatus);
      setConfirmCancel(false);
      setActionNotice(
        `Statut mis à jour : ${commonText.tournamentStatuses[nextStatus]}.`,
      );
    } catch {
      setActionError('La transition de statut n’a pas abouti.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLaunchTournament = async () => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    if (!launchGuard.canLaunch) {
      setActionError(launchGuard.message ?? 'Participants confirmés insuffisants.');
      return;
    }
    const confirmedList = participants.filter((p) => p.status === 'checked_in');
    if (tournament.format === 'gsl' && confirmedList.length < 4) {
      setActionError('Le format groupes GSL nécessite au moins 4 participants confirmés.');
      return;
    }
    setBusyAction(true);
    try {
      await launchTournamentByFormat({
        tournament,
        confirmedParticipants: confirmedList,
        seedingMode,
      });
      setActiveStage('main');
      setActiveTab('bracket');
      setActionNotice(
        tournament.format === 'battle_royale'
          ? 'Le tournoi Battle Royale est lancé. Vous pouvez enregistrer les manches.'
          : 'Les rencontres sont générées et le tournoi est lancé.',
      );
    } catch {
      setActionError('Impossible de lancer le tournoi pour le moment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleGenerateNextSwiss = async () => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      const round = await generateNextSwissRoundBatch({
        tournamentId: tournament.id,
        participants,
        existingMatches: matches,
      });
      setActionNotice(`Ronde ${round} générée.`);
    } catch {
      setActionError('Impossible de générer la ronde suivante pour le moment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddBrResult = async (entry: BattleRoyaleEntry) => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      await appendBattleRoyaleResult(tournament, entry);
      setActionNotice(`Résultat enregistré pour ${entry.displayName}.`);
    } catch {
      setActionError('Impossible d’enregistrer ce résultat.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLaunchPlayoffs = async () => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    const limit = tournament.qualifyCount ?? 4;
    const compById = new Map<string, CompetitionParticipant>(
      participants
        .filter((p) => p.status !== 'withdrawn' && p.status !== 'disqualified')
        .map((p) => [
          p.id,
          {
            id: p.id,
            name: p.displayName,
            skillRating: p.skillRating,
            preSeed: p.hasPreSeed && typeof p.preSeed === 'number' ? p.preSeed : null,
            locked: p.locked,
          },
        ]),
    );

    let qualified: CompetitionParticipant[] = [];
    if (tournament.format === 'battle_royale') {
      const entries = (tournament.brResults ?? [])
        .map(parseBrResultLine)
        .filter((e): e is BattleRoyaleEntry => e !== null);
      const standings = computeBattleRoyaleStandings(
        entries,
        tournament.brPlacementPoints ?? DEFAULT_BR_PLACEMENT_POINTS,
        tournament.brKillPoints ?? DEFAULT_BR_KILL_POINTS,
      );
      qualified = standings
        .slice(0, limit)
        .map((s) => compById.get(s.participantId))
        .filter((p): p is CompetitionParticipant => Boolean(p));
    } else if (tournament.format === 'gsl') {
      const formatNodes: FormatMatchNode[] = mainBracketMatches.map((b, i) => ({
        ...b,
        bracketSide: mainMatches[i]?.bracketSide,
        groupIndex: mainMatches[i]?.groupIndex,
        matchRole: mainMatches[i]?.matchRole,
      }));
      const groupsMap = new Map<number, FormatMatchNode[]>();
      for (const m of formatNodes) {
        const g = m.groupIndex ?? 0;
        const list = groupsMap.get(g) ?? [];
        list.push(m);
        groupsMap.set(g, list);
      }
      const picked: CompetitionParticipant[] = [];
      for (const [, gMatches] of Array.from(groupsMap.entries()).sort((a, b) => a[0] - b[0])) {
        const q = getGslGroupQualifiers(gMatches);
        if (q.first && compById.has(q.first.id)) picked.push(compById.get(q.first.id)!);
        if (q.second && compById.has(q.second.id)) picked.push(compById.get(q.second.id)!);
      }
      qualified = picked.slice(0, limit);
    } else {
      const formatNodes: FormatMatchNode[] = mainBracketMatches.map((b, i) => ({
        ...b,
        bracketSide: mainMatches[i]?.bracketSide,
        groupIndex: mainMatches[i]?.groupIndex,
        matchRole: mainMatches[i]?.matchRole,
      }));
      const standings = computeRoundRobinOrSwissStandings(
        Array.from(compById.values()),
        formatNodes,
      );
      qualified = standings
        .slice(0, limit)
        .map((s) => compById.get(s.participantId))
        .filter((p): p is CompetitionParticipant => Boolean(p));
    }

    if (qualified.length < 2) {
      setActionError(
        'Au moins 2 qualifiés doivent être connus pour lancer la phase finale.',
      );
      return;
    }

    setBusyAction(true);
    try {
      await launchPlayoffStageFromQualifiers({
        tournament,
        qualifiedParticipants: qualified,
      });
      setActiveStage('playoffs');
      setActiveTab('bracket');
      setActionNotice('Phase finale générée avec les qualifiés.');
    } catch {
      setActionError('Impossible de lancer la phase finale pour le moment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDuplicateOccurrence = async () => {
    if (!tournament || !isOwner) return;
    clearFeedback();
    setBusyAction(true);
    try {
      const nextId = await duplicateNextOccurrence(tournament);
      setActionNotice(formatsText.recurrence.duplicatedNotice);
      if (onOpenTournament) {
        onOpenTournament(nextId);
      }
    } catch {
      setActionError('Impossible de créer l’occurrence suivante pour le moment.');
    } finally {
      setBusyAction(false);
    }
  };

  const activeMatchDoc = useMemo(
    () => (activeMatchId ? matches.find((m) => m.id === activeMatchId) ?? null : null),
    [activeMatchId, matches],
  );

  const urgentMatchCount = useMemo(
    () => matches.filter((m) => !m.isBye && (m.state === 'dispute' || m.adminInterventionNeeded)).length,
    [matches],
  );

  if (loading) {
    return (
      <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] py-12 text-center text-[15px] text-[var(--text-secondary)]">
        {ui.tournaments.loading}
      </div>
    );
  }

  if (loadError || !tournament) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 text-[14px] font-semibold text-[var(--accent-text)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{ui.tournaments.detailBack}</span>
        </button>
        <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-8 text-center">
          <h1 className="text-[28px] font-bold text-[var(--text-primary)]">
            {loadError ? 'Tournoi inaccessible' : 'Tournoi introuvable'}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[15px] text-[var(--text-secondary)]">
            {loadError ?? 'Ce tournoi n’existe pas ou a été retiré par son organisateur.'}
          </p>
        </div>
      </div>
    );
  }

  const game = getGameById(tournament.gameId);
  const transitions = ALLOWED_TOURNAMENT_TRANSITIONS[tournament.status].filter(
    (s) => s !== 'running' && s !== 'cancelled',
  );
  const canLaunchNow =
    isOwner && (tournament.status === 'checkin' || tournament.status === 'seeding');
  const canSelfRegister =
    tournament.status === 'registration' &&
    tournament.visibility !== 'invite_only' &&
    (!myParticipant || myParticipant.status === 'withdrawn');
  const canSelfCheckIn =
    Boolean(myParticipant) &&
    myParticipant?.status === 'registered' &&
    (tournament.status === 'checkin' || tournament.status === 'registration');
  const canSelfWithdraw =
    Boolean(myParticipant) &&
    (myParticipant?.status === 'registered' ||
      myParticipant?.status === 'waitlist' ||
      myParticipant?.status === 'checked_in') &&
    tournament.status !== 'running' &&
    tournament.status !== 'completed' &&
    tournament.status !== 'cancelled';

  const canModifyParticipants =
    isOwner && tournament.status !== 'completed' && tournament.status !== 'cancelled';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-2 text-[14px] font-semibold text-[var(--accent-text)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{ui.tournaments.detailBack}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            tournament={tournament}
            participants={participants}
            matches={matches}
            onExported={(msg) => setActionNotice(msg)}
          />
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="ui-motion inline-flex min-h-[42px] items-center gap-2 rounded-[12px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                <span>{ui.tournaments.linkCopied}</span>
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>{ui.tournaments.copyLink}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Tournament header */}
      <header className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <h1 className="text-[30px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
              {tournament.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {game?.name ?? tournament.gameId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {tournament.teamSize}v{tournament.teamSize}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--text-primary)]">
                {ui.tournaments.formats[tournament.format]}
              </span>
              {tournament.recurrence && tournament.recurrence !== 'none' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatsText.recurrence[tournament.recurrence]}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formatUtcInLocalZone(tournament.startsAtUtc)}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{VISIBILITY_LABELS[tournament.visibility]}</span>
            </div>
            {tournament.prizeText && (
              <p className="mt-2 text-[14px] font-semibold text-[#F5B700]">
                {ui.tournaments.prizePrefix} : {tournament.prizeText}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1.5 md:items-end">
            <span className="text-[14px] font-semibold text-[var(--accent-text)]">
              {ui.tournaments.statuses[tournament.status]}
            </span>
            <span className="text-[13px] text-[var(--text-secondary)] tabular-nums">
              {confirmedCount} {ui.tournaments.confirmedSuffix} · {registeredOrConfirmed.length}/{tournament.maxParticipants}{' '}
              {ui.tournaments.placesSuffix}
              {waitlistParticipants.length > 0
                ? ` · ${waitlistParticipants.length} ${ui.tournaments.waitlistSuffix}`
                : ''}
            </span>
          </div>
        </div>

        {tournament.status === 'completed' && tournament.championName && (
          <div className="mt-5 flex items-center gap-3 border-t border-[var(--separator)] pt-4 text-[#F5B700]">
            <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-[var(--text-primary)]">
              {ui.tournaments.officialWinner} : {tournament.championName}
            </span>
          </div>
        )}
      </header>

      {/* Pinned banner: My next match */}
      {myNextMatch && (
        <section
          aria-label={ui.tournaments.pinnedNextMatch}
          className="flex flex-col gap-3 rounded-[20px] border border-[#2563EB]/40 bg-[#0B1E5B] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-white/75">
              {ui.tournaments.pinnedNextMatch}
            </div>
            <div className="mt-0.5 truncate text-[20px] font-bold tracking-tight">
              {myNextMatch.sideA?.name ?? 'TBD'} vs {myNextMatch.sideB?.name ?? 'TBD'}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusIndicator state={myNextMatch.state} dark compact />
            <button
              type="button"
              onClick={() => setActiveMatchId(myNextMatch.id)}
              className="ui-motion min-h-[44px] shrink-0 rounded-[12px] bg-[#F5B700] px-4 py-2 text-[14px] font-bold text-[#070B14] hover:bg-[#eab308]"
            >
              {ui.tournaments.openMatchRoom}
            </button>
          </div>
        </section>
      )}

      {/* Action feedback */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[14px] border border-[#FB7185]/40 bg-[#FB7185]/10 px-4 py-3 text-[14px] text-[#FDA4AF]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}
      {actionNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[14px] border border-[#34D399]/40 bg-[#34D399]/10 px-4 py-3 text-[14px] text-[#6EE7B7]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium text-[var(--text-primary)]">{actionNotice}</span>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Tournament sections"
        className="flex gap-1 overflow-x-auto border-b border-[var(--separator)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bracket'}
          onClick={() => setActiveTab('bracket')}
          className={`ui-motion min-h-[46px] shrink-0 whitespace-nowrap border-b-2 px-4 text-[14px] font-semibold ${
            activeTab === 'bracket'
              ? 'border-[var(--accent-text)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {ui.tournaments.tabBracket}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'participants'}
          onClick={() => setActiveTab('participants')}
          className={`ui-motion min-h-[46px] shrink-0 whitespace-nowrap border-b-2 px-4 text-[14px] font-semibold ${
            activeTab === 'participants'
              ? 'border-[var(--accent-text)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {ui.tournaments.tabParticipants} ({activeParticipants.length})
        </button>
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'control_room'}
            onClick={() => setActiveTab('control_room')}
            className={`ui-motion min-h-[46px] shrink-0 whitespace-nowrap border-b-2 px-4 text-[14px] font-semibold ${
              activeTab === 'control_room'
                ? 'border-[var(--accent-text)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {ui.tournaments.tabControlRoom}
            {urgentMatchCount > 0 ? ` (${urgentMatchCount})` : ''}
          </button>
        )}
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            onClick={() => setActiveTab('controls')}
            className={`ui-motion min-h-[46px] shrink-0 whitespace-nowrap border-b-2 px-4 text-[14px] font-semibold ${
              activeTab === 'controls'
                ? 'border-[var(--accent-text)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {ui.tournaments.tabOrganization}
          </button>
        )}
      </div>

      {/* Tab: Bracket / Standings / Groups */}
      {activeTab === 'bracket' && (
        <div className="space-y-5">
          {tournament.playoffStageEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveStage('main')}
                  className={`ui-motion min-h-[42px] rounded-[12px] border px-4 text-[13px] font-semibold ${
                    activeStage === 'main'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {formatsText.multiStage.mainTab}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStage('playoffs')}
                  className={`ui-motion min-h-[42px] rounded-[12px] border px-4 text-[13px] font-semibold ${
                    activeStage === 'playoffs'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {formatsText.multiStage.playoffsTab}
                </button>
              </div>
              {isOwner && playoffMatches.length === 0 && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleLaunchPlayoffs()}
                  className="ui-motion min-h-[42px] rounded-[12px] bg-[var(--accent)] px-4 text-[13px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {formatsText.multiStage.launchPlayoffsBtn}
                </button>
              )}
            </div>
          )}

          {activeStage === 'playoffs' && tournament.playoffStageEnabled ? (
            playoffBracketMatches.length > 0 ? (
              <TournamentBracketView
                matches={playoffBracketMatches}
                canManage={isOwner}
                onSelectMatch={(m) => setActiveMatchId(m.id)}
              />
            ) : (
              <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-8 text-center">
                <p className="text-[14px] text-[var(--text-secondary)]">
                  {locale === 'en'
                    ? `Playoffs have not started yet. Complete the qualification stage then click "${formatsText.multiStage.launchPlayoffsBtn}".`
                    : `La phase finale n’est pas encore lancée. Terminez la phase de qualification puis cliquez sur « ${formatsText.multiStage.launchPlayoffsBtn} ».`}
                </p>
              </div>
            )
          ) : tournament.format === 'single_elim' ? (
            <TournamentBracketView
              matches={mainBracketMatches}
              canManage={isOwner}
              onSelectMatch={(m) => setActiveMatchId(m.id)}
            />
          ) : (
            <FormatViews
              tournament={tournament}
              matches={mainMatches}
              participants={participants}
              isOwner={isOwner}
              busyAction={busyAction}
              onOpenMatch={(matchId) => setActiveMatchId(matchId)}
              onGenerateNextSwiss={() => void handleGenerateNextSwiss()}
              onAddBrResult={(entry) => void handleAddBrResult(entry)}
            />
          )}
        </div>
      )}

      {/* Tab: Control room (owner only) */}
      {activeTab === 'control_room' && isOwner && user && (
        <ControlRoomPanel
          tournament={tournament}
          matches={matches}
          organizerUid={user.uid}
          onOpenMatch={(matchId) => setActiveMatchId(matchId)}
        />
      )}

      {/* Tab: Participants */}
      {activeTab === 'participants' && (
        <div className="space-y-6">
          {/* Player actions */}
          {(canSelfRegister || canSelfCheckIn || canSelfWithdraw) && (
            <section className="flex flex-col gap-3 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                  {locale === 'en' ? 'My registration' : 'Ma participation'}
                </h2>
                <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                  {myParticipant
                    ? `${locale === 'en' ? 'Current status' : 'Statut actuel'} : ${ui.tournaments.participantStatuses[myParticipant.status]}.`
                    : registeredOrConfirmed.length >= tournament.maxParticipants
                      ? locale === 'en'
                        ? 'This tournament is full. You will be added to the waitlist.'
                        : 'Le tournoi est complet. Vous serez placé en liste d’attente.'
                      : locale === 'en'
                        ? 'Register now and check in before the bracket launches.'
                        : 'Inscrivez-vous puis confirmez votre présence avant le lancement.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canSelfRegister && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSelfRegister()}
                    className="ui-motion min-h-[44px] rounded-[12px] bg-[var(--accent)] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {registeredOrConfirmed.length >= tournament.maxParticipants
                      ? tournamentsText.detail.registerWaitlistButton
                      : tournamentsText.detail.registerButton}
                  </button>
                )}
                {canSelfCheckIn && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSelfStatusChange('checked_in')}
                    className="ui-motion min-h-[44px] rounded-[12px] bg-[#059669] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
                  >
                    {tournamentsText.detail.checkInButton}
                  </button>
                )}
                {canSelfWithdraw && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSelfStatusChange('withdrawn')}
                    className="ui-motion min-h-[44px] rounded-[12px] border border-[#FB7185]/40 bg-[var(--bg-surface-secondary)] px-4 py-2 text-[14px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/15 disabled:opacity-60"
                  >
                    {tournamentsText.detail.withdrawButton}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Manual participant add */}
          {canModifyParticipants && tournament.status !== 'running' && (
            <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
              <h2 className="mb-3 text-[18px] font-bold text-[var(--text-primary)]">
                {tournamentsText.detail.addParticipantTitle}
              </h2>
              <form
                onSubmit={handleAddParticipant}
                className="grid gap-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <label
                    htmlFor="pt-name"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    {tournamentsText.detail.addParticipantName}
                  </label>
                  <input
                    id="pt-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ex. Kossi A."
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="pt-skill"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    {locale === 'en' ? 'Rating' : 'Niveau'}
                  </label>
                  <input
                    id="pt-skill"
                    type="number"
                    min={0}
                    max={5000}
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor="pt-preseed"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    {tournamentsText.detail.addParticipantPreSeed}
                  </label>
                  <input
                    id="pt-preseed"
                    type="number"
                    step={1}
                    value={newPreSeed}
                    onChange={(e) => setNewPreSeed(e.target.value)}
                    placeholder={locale === 'en' ? 'Optional integer' : 'Vide, 0 ou entier'}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="ui-motion inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--accent)] px-4 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tournamentsText.detail.addParticipantBtn}</span>
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)] sm:col-span-12">
                  <input
                    type="checkbox"
                    checked={newCheckInNow}
                    onChange={(e) => setNewCheckInNow(e.target.checked)}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                  <span>
                    {locale === 'en'
                      ? 'Mark as checked in immediately'
                      : 'Marquer directement comme confirmé (check-in effectué)'}
                  </span>
                </label>
              </form>
            </section>
          )}

          {/* Seeding manager */}
          {isOwner &&
            tournament.status !== 'running' &&
            tournament.status !== 'completed' &&
            tournament.status !== 'cancelled' &&
            activeParticipants.length >= 2 && (
              <SeedingManager
                tournamentId={tournament.id}
                participants={participants}
                onSaved={() => setActionNotice(formatsText.seeding.saved)}
                onError={(msg) => setActionError(msg)}
              />
            )}

          {/* Participants list */}
          <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--separator)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                  {locale === 'en' ? 'Registered & waitlist' : 'Inscrits et liste d’attente'}
                </h2>
              </div>
              <span className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                {confirmedCount} {ui.tournaments.confirmedSuffix} / {tournament.minParticipants} min
              </span>
            </div>

            {participants.length === 0 ? (
              <p className="p-6 text-[14px] text-[var(--text-secondary)]">
                {locale === 'en'
                  ? 'No participants registered yet.'
                  : 'Aucun participant inscrit pour le moment.'}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--separator)]">
                {participants.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                          {p.displayName}
                        </span>
                        {p.seed ? (
                          <span className="text-[13px] font-bold text-[var(--text-secondary)] tabular-nums">
                            Seed #{p.seed}
                          </span>
                        ) : p.hasPreSeed && typeof p.preSeed === 'number' ? (
                          <span className="text-[13px] font-bold text-[var(--accent-text)] tabular-nums">
                            Pré-seed {p.preSeed}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                        {ui.tournaments.participantStatuses[p.status]} ·{' '}
                        {locale === 'en' ? 'Rating' : 'Niveau'} {p.skillRating}
                        {p.status === 'waitlist' && p.waitlistOrder
                          ? ` · #${p.waitlistOrder}`
                          : ''}
                      </div>
                    </div>

                    {isOwner && (
                      <div className="flex flex-wrap items-center gap-2">
                        {p.status === 'registered' && tournament.status !== 'running' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleOrganizerParticipantStatus(p, 'checked_in')}
                            className="ui-motion inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[#34D399]/40 bg-[#34D399]/10 px-3 text-[12px] font-semibold text-[#6EE7B7] hover:bg-[#34D399]/20"
                          >
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{locale === 'en' ? 'Check in' : 'Confirmer'}</span>
                          </button>
                        )}
                        {(p.status === 'registered' ||
                          p.status === 'checked_in' ||
                          p.status === 'waitlist') && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void handleOrganizerParticipantStatus(p, 'disqualified')
                            }
                            className="ui-motion inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 text-[12px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                          >
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{locale === 'en' ? 'Disqualify' : 'Disqualifier'}</span>
                          </button>
                        )}
                        {tournament.status !== 'running' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleRemoveParticipant(p)}
                            aria-label={`Remove ${p.displayName}`}
                            className="ui-motion inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[10px] border border-[var(--separator)] text-[var(--text-secondary)] hover:border-[#FB7185] hover:text-[#FDA4AF]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Tab: Organization / lifecycle (owner only) */}
      {activeTab === 'controls' && isOwner && (
        <div className="space-y-6">
          <section className="space-y-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
            <div>
              <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                {locale === 'en' ? 'Tournament lifecycle' : 'Cycle de vie du tournoi'}
              </h2>
              <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                {locale === 'en' ? 'Current stage' : 'Étape actuelle'} :{' '}
                <strong className="text-[var(--text-primary)]">
                  {ui.tournaments.statuses[tournament.status]}
                </strong>
              </p>
            </div>

            {transitions.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {transitions.map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleTransitionStatus(nextStatus)}
                    className="ui-motion min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-5 py-2 text-[14px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-60"
                  >
                    {TRANSITION_LABELS[nextStatus] ?? ui.tournaments.statuses[nextStatus]}
                  </button>
                ))}
              </div>
            )}

            {tournament.status === 'running' && (
              <p className="text-[14px] text-[var(--text-secondary)]">
                {tournament.format === 'single_elim' || tournament.format === 'double_elim'
                  ? `Le tournoi se clôture automatiquement lorsque la finale${
                      tournament.hasThirdPlace && tournament.format === 'single_elim'
                        ? ' et la petite finale sont validées'
                        : ' est validée'
                    }.`
                  : tournament.playoffStageEnabled
                    ? 'Terminez la phase de qualification puis lancez la phase finale depuis l’onglet Tableau.'
                    : 'Enregistrez les résultats des rencontres puis utilisez « Marquer comme terminé » lorsque tout est joué.'}
              </p>
            )}
          </section>

          {/* Recurrence */}
          {tournament.recurrence && tournament.recurrence !== 'none' && (
            <section className="flex flex-col gap-3 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                  {formatsText.recurrence.label}
                </h2>
                <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
                  {locale === 'en' ? 'Schedule' : 'Fréquence configurée'} :{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatsText.recurrence[tournament.recurrence]}
                  </strong>
                  .
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleDuplicateOccurrence()}
                className="ui-motion min-h-[44px] shrink-0 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-5 py-2 text-[14px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-50"
              >
                {formatsText.recurrence.duplicateBtn}
              </button>
            </section>
          )}

          {/* Launch bracket */}
          {(tournament.status === 'draft' ||
            tournament.status === 'published' ||
            tournament.status === 'registration' ||
            tournament.status === 'checkin' ||
            tournament.status === 'seeding') && (
            <section className="space-y-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                    {locale === 'en'
                      ? `Launch tournament (${ui.tournaments.formats[tournament.format]})`
                      : `Lancer le tournoi (${ui.tournaments.formats[tournament.format]})`}
                  </h2>
                  <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                    {locale === 'en'
                      ? 'Only checked-in participants are included in the generated bracket.'
                      : 'Seuls les participants ayant confirmé leur check-in participent au lancement.'}
                  </p>
                </div>
                <span className="text-[18px] font-bold text-[var(--text-primary)] tabular-nums">
                  {confirmedCount} / {tournament.minParticipants} min
                </span>
              </div>
              {tournament.format === 'gsl' && confirmedCount < 4 && (
                <p className="text-[13px] font-medium text-[#FDA4AF]">
                  {locale === 'en'
                    ? 'GSL Groups requires at least 4 checked-in participants.'
                    : 'Le format groupes GSL nécessite au moins 4 participants confirmés.'}
                </p>
              )}

              {!launchGuard.canLaunch && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[14px] border border-[#FB7185]/40 bg-[#FB7185]/10 px-4 py-3 text-[14px] text-[#FDA4AF]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{launchGuard.message}</span>
                </div>
              )}

              {(tournament.format === 'single_elim' || tournament.format === 'double_elim') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[14px] border p-3.5 text-[14px] ${
                      seedingMode === 'competitive'
                        ? 'border-[var(--accent-text)] bg-[#2563EB]/12 text-[var(--text-primary)]'
                        : 'border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="seedingMode"
                      checked={seedingMode === 'competitive'}
                      onChange={() => setSeedingMode('competitive')}
                      className="mt-0.5 h-4 w-4 accent-[#2563EB]"
                    />
                    <span>{tournamentsText.detail.seedingCompetitive}</span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[14px] border p-3.5 text-[14px] ${
                      seedingMode === 'direct'
                        ? 'border-[var(--accent-text)] bg-[#2563EB]/12 text-[var(--text-primary)]'
                        : 'border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="seedingMode"
                      checked={seedingMode === 'direct'}
                      onChange={() => setSeedingMode('direct')}
                      className="mt-0.5 h-4 w-4 accent-[#2563EB]"
                    />
                    <span>{tournamentsText.detail.seedingDirect}</span>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busyAction || !canLaunchNow || !launchGuard.canLaunch}
                  onClick={() => void handleLaunchTournament()}
                  className="ui-motion inline-flex min-h-[46px] items-center gap-2 rounded-[14px] bg-[var(--accent)] px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tournamentsText.detail.launchButton}</span>
                </button>
                {!canLaunchNow && (
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {locale === 'en'
                      ? 'Move the tournament to check-in or seeding first.'
                      : 'Passez d’abord le tournoi en check-in ou en préparation du tableau.'}
                  </span>
                )}
              </div>
            </section>
          )}

          {/* Cancel tournament */}
          {tournament.status !== 'completed' && tournament.status !== 'cancelled' && (
            <section className="rounded-[20px] border border-[#FB7185]/35 bg-[var(--bg-surface)] p-6">
              {!confirmCancel ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                      {locale === 'en' ? 'Cancel tournament' : 'Annuler le tournoi'}
                    </h2>
                    <p className="text-[14px] text-[var(--text-secondary)]">
                      {locale === 'en'
                        ? 'This permanently closes registrations and matches.'
                        : 'Cette action clôture définitivement les inscriptions et les rencontres.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="ui-motion min-h-[44px] shrink-0 rounded-[12px] border border-[#FB7185]/50 bg-[#FB7185]/10 px-5 py-2 text-[14px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                  >
                    {tournamentsText.detail.cancelTournament}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[14px] font-medium text-[#FDA4AF]">
                    {locale === 'en'
                      ? `Permanently cancel "${tournament.name}"?`
                      : `Confirmez-vous l’annulation définitive de « ${tournament.name} » ?`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="ui-motion min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[14px] font-semibold text-[var(--text-primary)]"
                    >
                      {locale === 'en' ? 'Keep' : 'Conserver'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleTransitionStatus('cancelled')}
                      className="ui-motion min-h-[44px] rounded-[12px] bg-[#E11D48] px-5 text-[14px] font-semibold text-white hover:bg-[#BE123C]"
                    >
                      {locale === 'en' ? 'Confirm cancel' : 'Confirmer l’annulation'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Salon de match complet en temps réel */}
      {activeMatchDoc && tournament && (
        <MatchRoomModal
          tournament={tournament}
          match={activeMatchDoc}
          allMatches={matches}
          participants={participants}
          user={user}
          isOwner={isOwner}
          onClose={() => setActiveMatchId(null)}
          onRequireSignIn={onRequireSignIn}
        />
      )}
    </div>
  );
}
