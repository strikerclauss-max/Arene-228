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
import { TournamentBracketView } from '../components/TournamentBracketView';
import { FormatViews } from '../components/FormatViews';
import { SeedingManager } from '../components/SeedingManager';
import { MatchRoomModal } from '../components/MatchRoomModal';
import { ControlRoomPanel } from '../components/ControlRoomPanel';
import { StatusIndicator } from '../components/StatusIndicator';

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
      <div className="py-12 text-center text-sm text-[#4A5878]">
        Chargement du tournoi…
      </div>
    );
  }

  if (loadError || !tournament) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#2447E8] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{tournamentsText.detail.backToList}</span>
        </button>
        <div className="border border-[#D8E0EE] bg-white p-8 text-center">
          <h1 className="font-display text-3xl font-bold text-[#101B3D]">
            {loadError ? 'Tournoi inaccessible' : 'Tournoi introuvable'}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4A5878]">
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
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#2447E8] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{tournamentsText.detail.backToList}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyShareLink()}
          className="inline-flex min-h-[40px] items-center gap-2 border border-[#D8E0EE] bg-white px-3.5 text-xs font-semibold text-[#101B3D] hover:border-[#101B3D]"
        >
          {copiedLink ? (
            <>
              <Check className="h-4 w-4 text-[#0E7C52]" aria-hidden="true" />
              <span>Lien copié</span>
            </>
          ) : (
            <>
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>Copier le lien</span>
            </>
          )}
        </button>
      </div>

      {/* En-tête du tournoi */}
      <header className="border border-[#D8E0EE] bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-bold leading-tight text-[#101B3D]">
              {tournament.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#4A5878]">
              <span className="font-semibold text-[#101B3D]">
                {game?.name ?? tournament.gameId}
              </span>
              <span className="tabular-nums">
                {tournament.teamSize}v{tournament.teamSize}
              </span>
              <span className="font-medium text-[#101B3D]">
                {formatsText.labels[tournament.format]}
              </span>
              {tournament.recurrence && tournament.recurrence !== 'none' && (
                <span>{formatsText.recurrence[tournament.recurrence]}</span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formatUtcInLocalZone(tournament.startsAtUtc)}</span>
              </span>
              <span>{VISIBILITY_LABELS[tournament.visibility]}</span>
            </div>
            {tournament.prizeText && (
              <p className="mt-2 text-sm font-medium text-[#101B3D]">
                Prix : {tournament.prizeText}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
            <span className="text-sm font-semibold text-[#2447E8]">
              {commonText.tournamentStatuses[tournament.status]}
            </span>
            <span className="text-xs text-[#4A5878] tabular-nums">
              {confirmedCount} confirmé(s) · {registeredOrConfirmed.length}/{tournament.maxParticipants} places
              {waitlistParticipants.length > 0
                ? ` · ${waitlistParticipants.length} en attente`
                : ''}
            </span>
          </div>
        </div>

        {tournament.status === 'completed' && tournament.championName && (
          <div className="mt-5 flex items-center gap-3 border-t border-[#D8E0EE] pt-4 text-[#0E7C52]">
            <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#101B3D]">
              Vainqueur officiel : {tournament.championName}
            </span>
          </div>
        )}
      </header>

      {/* Bandeau épinglé : Mon prochain match */}
      {myNextMatch && (
        <section
          aria-label={tournamentsText.detail.pinnedNextMatch}
          className="flex flex-col gap-3 bg-[#101B3D] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-white/75">
              {tournamentsText.detail.pinnedNextMatch}
            </div>
            <div className="font-display mt-0.5 truncate text-2xl font-bold">
              {myNextMatch.sideA?.name ?? 'À déterminer'} vs{' '}
              {myNextMatch.sideB?.name ?? 'À déterminer'}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusIndicator state={myNextMatch.state} dark compact />
            <button
              type="button"
              onClick={() => setActiveMatchId(myNextMatch.id)}
              className="min-h-[44px] shrink-0 bg-[#FFC21A] px-4 py-2 text-sm font-bold text-[#101B3D] hover:bg-[#e5ad12]"
            >
              {tournamentsText.detail.openMatchSheet}
            </button>
          </div>
        </section>
      )}

      {/* Retours d'action */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 border border-[#D1293D]/40 bg-[#D1293D]/6 px-4 py-3 text-sm text-[#D1293D]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}
      {actionNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 border border-[#0E7C52]/40 bg-[#0E7C52]/8 px-4 py-3 text-sm text-[#0E7C52]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium text-[#101B3D]">{actionNotice}</span>
        </div>
      )}

      {/* Onglets */}
      <div
        role="tablist"
        aria-label="Sections du tournoi"
        className="flex gap-1 overflow-x-auto border-b border-[#D8E0EE]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bracket'}
          onClick={() => setActiveTab('bracket')}
          className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
            activeTab === 'bracket'
              ? 'border-[#2447E8] text-[#101B3D]'
              : 'border-transparent text-[#4A5878] hover:text-[#101B3D]'
          }`}
        >
          {tournamentsText.detail.tabs.bracket}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'participants'}
          onClick={() => setActiveTab('participants')}
          className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
            activeTab === 'participants'
              ? 'border-[#2447E8] text-[#101B3D]'
              : 'border-transparent text-[#4A5878] hover:text-[#101B3D]'
          }`}
        >
          {tournamentsText.detail.tabs.participants} ({activeParticipants.length})
        </button>
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'control_room'}
            onClick={() => setActiveTab('control_room')}
            className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
              activeTab === 'control_room'
                ? 'border-[#2447E8] text-[#101B3D]'
                : 'border-transparent text-[#4A5878] hover:text-[#101B3D]'
            }`}
          >
            {matchRoomText.controlRoom.tabLabel}
            {urgentMatchCount > 0 ? ` (${urgentMatchCount})` : ''}
          </button>
        )}
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            onClick={() => setActiveTab('controls')}
            className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
              activeTab === 'controls'
                ? 'border-[#2447E8] text-[#101B3D]'
                : 'border-transparent text-[#4A5878] hover:text-[#101B3D]'
            }`}
          >
            {tournamentsText.detail.tabs.controls}
          </button>
        )}
      </div>

      {/* Onglet : Tableau / Classement / Groupes */}
      {activeTab === 'bracket' && (
        <div className="space-y-5">
          {tournament.playoffStageEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D8E0EE] bg-white p-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveStage('main')}
                  className={`min-h-[40px] border px-4 text-xs font-semibold ${
                    activeStage === 'main'
                      ? 'border-[#101B3D] bg-[#101B3D] text-white'
                      : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#101B3D] hover:border-[#101B3D]'
                  }`}
                >
                  {formatsText.multiStage.mainTab}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStage('playoffs')}
                  className={`min-h-[40px] border px-4 text-xs font-semibold ${
                    activeStage === 'playoffs'
                      ? 'border-[#101B3D] bg-[#101B3D] text-white'
                      : 'border-[#D8E0EE] bg-[#F6F8FC] text-[#101B3D] hover:border-[#101B3D]'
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
                  className="min-h-[40px] bg-[#2447E8] px-4 text-xs font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-50"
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
              <div className="border border-[#D8E0EE] bg-white p-8 text-center">
                <p className="text-sm text-[#4A5878]">
                  La phase finale n’est pas encore lancée. Terminez la phase de qualification puis
                  cliquez sur « {formatsText.multiStage.launchPlayoffsBtn} ».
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

      {/* Onglet : Salle de régie (propriétaire uniquement) */}
      {activeTab === 'control_room' && isOwner && user && (
        <ControlRoomPanel
          tournament={tournament}
          matches={matches}
          organizerUid={user.uid}
          onOpenMatch={(matchId) => setActiveMatchId(matchId)}
        />
      )}

      {/* Onglet : Participants */}
      {activeTab === 'participants' && (
        <div className="space-y-6">
          {/* Actions joueur */}
          {(canSelfRegister || canSelfCheckIn || canSelfWithdraw) && (
            <section className="flex flex-col gap-3 border border-[#D8E0EE] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#101B3D]">
                  Ma participation
                </h2>
                <p className="text-sm text-[#4A5878]">
                  {myParticipant
                    ? `Statut actuel : ${commonText.participantStatuses[myParticipant.status]}.`
                    : registeredOrConfirmed.length >= tournament.maxParticipants
                      ? 'Le tournoi est complet. Vous serez placé en liste d’attente.'
                      : 'Inscrivez-vous puis confirmez votre présence avant le lancement.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canSelfRegister && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSelfRegister()}
                    className="min-h-[44px] bg-[#2447E8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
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
                    className="min-h-[44px] bg-[#0E7C52] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0b6341] disabled:opacity-60"
                  >
                    {tournamentsText.detail.checkInButton}
                  </button>
                )}
                {canSelfWithdraw && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSelfStatusChange('withdrawn')}
                    className="min-h-[44px] border border-[#D1293D]/40 bg-white px-4 py-2 text-sm font-semibold text-[#D1293D] hover:bg-[#D1293D]/5 disabled:opacity-60"
                  >
                    {tournamentsText.detail.withdrawButton}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Ajout manuel par l'organisateur */}
          {canModifyParticipants && tournament.status !== 'running' && (
            <section className="border border-[#D8E0EE] bg-white p-5">
              <h2 className="font-display mb-3 text-xl font-bold text-[#101B3D]">
                {tournamentsText.detail.addParticipantTitle}
              </h2>
              <form
                onSubmit={handleAddParticipant}
                className="grid gap-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <label htmlFor="pt-name" className="mb-1 block text-xs font-medium text-[#4A5878]">
                    {tournamentsText.detail.addParticipantName}
                  </label>
                  <input
                    id="pt-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ex. Kossi A."
                    className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="pt-skill" className="mb-1 block text-xs font-medium text-[#4A5878]">
                    Niveau
                  </label>
                  <input
                    id="pt-skill"
                    type="number"
                    min={0}
                    max={5000}
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="pt-preseed" className="mb-1 block text-xs font-medium text-[#4A5878]">
                    {tournamentsText.detail.addParticipantPreSeed}
                  </label>
                  <input
                    id="pt-preseed"
                    type="number"
                    step={1}
                    value={newPreSeed}
                    onChange={(e) => setNewPreSeed(e.target.value)}
                    placeholder="Vide, 0 ou entier"
                    className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 bg-[#2447E8] px-4 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tournamentsText.detail.addParticipantBtn}</span>
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#4A5878] sm:col-span-12">
                  <input
                    type="checkbox"
                    checked={newCheckInNow}
                    onChange={(e) => setNewCheckInNow(e.target.checked)}
                    className="h-4 w-4 accent-[#2447E8]"
                  />
                  <span>Marquer directement comme confirmé (check-in effectué)</span>
                </label>
              </form>
            </section>
          )}

          {/* Gestion du seeding (pré-seed, verrous, mélange, historique d'annulation) */}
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

          {/* Liste des participants */}
          <section className="border border-[#D8E0EE] bg-white">
            <div className="flex items-center justify-between border-b border-[#D8E0EE] px-5 py-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#4A5878]" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-[#101B3D]">
                  Inscrits et liste d’attente
                </h2>
              </div>
              <span className="text-xs text-[#4A5878] tabular-nums">
                {confirmedCount} confirmé(s) / {tournament.minParticipants} min
              </span>
            </div>

            {participants.length === 0 ? (
              <p className="p-6 text-sm text-[#4A5878]">
                Aucun participant inscrit pour le moment.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEF2F9]">
                {participants.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#101B3D]">{p.displayName}</span>
                        {p.seed ? (
                          <span className="font-display text-sm font-bold text-[#4A5878] tabular-nums">
                            Seed #{p.seed}
                          </span>
                        ) : p.hasPreSeed && typeof p.preSeed === 'number' ? (
                          <span className="font-display text-sm font-bold text-[#2447E8] tabular-nums">
                            Pré-seed {p.preSeed}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-[#4A5878] tabular-nums">
                        {commonText.participantStatuses[p.status]} · Niveau {p.skillRating}
                        {p.status === 'waitlist' && p.waitlistOrder
                          ? ` · File #${p.waitlistOrder}`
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
                            className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#0E7C52]/40 px-3 text-xs font-semibold text-[#0E7C52] hover:bg-[#0E7C52]/8"
                          >
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Confirmer</span>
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
                            className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#D1293D]/40 px-3 text-xs font-semibold text-[#D1293D] hover:bg-[#D1293D]/6"
                          >
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Disqualifier</span>
                          </button>
                        )}
                        {tournament.status !== 'running' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleRemoveParticipant(p)}
                            aria-label={`Supprimer ${p.displayName}`}
                            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-[#D8E0EE] text-[#4A5878] hover:border-[#D1293D] hover:text-[#D1293D]"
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

      {/* Onglet : Organisation (propriétaire uniquement) */}
      {activeTab === 'controls' && isOwner && (
        <div className="space-y-6">
          <section className="border border-[#D8E0EE] bg-white p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                Cycle de vie du tournoi
              </h2>
              <p className="mt-1 text-sm text-[#4A5878]">
                Étape actuelle :{' '}
                <strong className="text-[#101B3D]">
                  {commonText.tournamentStatuses[tournament.status]}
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
                    className="min-h-[44px] border border-[#101B3D]/25 bg-white px-5 py-2 text-sm font-semibold text-[#101B3D] hover:border-[#101B3D] disabled:opacity-60"
                  >
                    {TRANSITION_LABELS[nextStatus] ?? commonText.tournamentStatuses[nextStatus]}
                  </button>
                ))}
              </div>
            )}

            {tournament.status === 'running' && (
              <p className="text-sm text-[#4A5878]">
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

          {/* Récurrence : créer l'occurrence suivante */}
          {tournament.recurrence && tournament.recurrence !== 'none' && (
            <section className="flex flex-col gap-3 border border-[#D8E0EE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#101B3D]">
                  {formatsText.recurrence.label}
                </h2>
                <p className="mt-0.5 text-sm text-[#4A5878]">
                  Fréquence configurée :{' '}
                  <strong className="text-[#101B3D]">
                    {formatsText.recurrence[tournament.recurrence]}
                  </strong>
                  . Le modèle sera dupliqué en brouillon à la date suivante.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleDuplicateOccurrence()}
                className="min-h-[44px] shrink-0 border border-[#101B3D]/25 bg-white px-5 py-2 text-sm font-semibold text-[#101B3D] hover:border-[#101B3D] disabled:opacity-50"
              >
                {formatsText.recurrence.duplicateBtn}
              </button>
            </section>
          )}

          {/* Lancement du tableau */}
          {(tournament.status === 'draft' ||
            tournament.status === 'published' ||
            tournament.status === 'registration' ||
            tournament.status === 'checkin' ||
            tournament.status === 'seeding') && (
            <section className="border border-[#D8E0EE] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                    Lancer le tournoi ({formatsText.labels[tournament.format]})
                  </h2>
                  <p className="mt-1 text-sm text-[#4A5878]">
                    Seuls les participants ayant confirmé leur check-in participent au lancement.
                  </p>
                </div>
                <span className="font-display text-xl font-bold text-[#101B3D] tabular-nums">
                  {confirmedCount} / {tournament.minParticipants} min
                </span>
              </div>
              {tournament.format === 'gsl' && confirmedCount < 4 && (
                <p className="text-xs font-medium text-[#D1293D]">
                  Le format groupes GSL nécessite au moins 4 participants confirmés.
                </p>
              )}

              {!launchGuard.canLaunch && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border border-[#D1293D]/40 bg-[#D1293D]/6 px-4 py-3 text-sm text-[#D1293D]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{launchGuard.message}</span>
                </div>
              )}

              {(tournament.format === 'single_elim' || tournament.format === 'double_elim') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 border p-3.5 text-sm ${
                      seedingMode === 'competitive'
                        ? 'border-[#2447E8] bg-[#2447E8]/5'
                        : 'border-[#D8E0EE]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="seedingMode"
                      checked={seedingMode === 'competitive'}
                      onChange={() => setSeedingMode('competitive')}
                      className="mt-0.5 h-4 w-4 accent-[#2447E8]"
                    />
                    <span>{tournamentsText.detail.seedingCompetitive}</span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 border p-3.5 text-sm ${
                      seedingMode === 'direct'
                        ? 'border-[#2447E8] bg-[#2447E8]/5'
                        : 'border-[#D8E0EE]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="seedingMode"
                      checked={seedingMode === 'direct'}
                      onChange={() => setSeedingMode('direct')}
                      className="mt-0.5 h-4 w-4 accent-[#2447E8]"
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
                  className="inline-flex min-h-[46px] items-center gap-2 bg-[#2447E8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tournamentsText.detail.launchButton}</span>
                </button>
                {!canLaunchNow && (
                  <span className="text-xs text-[#4A5878]">
                    Passez d’abord le tournoi en check-in ou en préparation du tableau.
                  </span>
                )}
              </div>
            </section>
          )}

          {/* Annulation du tournoi */}
          {tournament.status !== 'completed' && tournament.status !== 'cancelled' && (
            <section className="border border-[#D1293D]/35 bg-white p-6">
              {!confirmCancel ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#101B3D]">
                      Annuler le tournoi
                    </h2>
                    <p className="text-sm text-[#4A5878]">
                      Cette action clôture définitivement les inscriptions et les rencontres.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="min-h-[44px] shrink-0 border border-[#D1293D]/50 px-5 py-2 text-sm font-semibold text-[#D1293D] hover:bg-[#D1293D]/5"
                  >
                    {tournamentsText.detail.cancelTournament}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-[#D1293D]">
                    Confirmez-vous l’annulation définitive de « {tournament.name} » ?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="min-h-[44px] border border-[#D8E0EE] px-4 text-sm font-semibold text-[#101B3D]"
                    >
                      Conserver
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleTransitionStatus('cancelled')}
                      className="min-h-[44px] bg-[#D1293D] px-5 text-sm font-semibold text-white hover:bg-[#b52234]"
                    >
                      Confirmer l’annulation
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
