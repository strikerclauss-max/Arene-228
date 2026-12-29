export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  HANDLE_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  HEX_COLOR_PATTERN: /^#[0-9A-Fa-f]{6}$/,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 60,
  HANDLE_MIN: 2,
  HANDLE_MAX: 32,
  BIO_MAX: 280,
  GAME_ACCOUNTS_MAX: 8,
  ROSTER_MAX: 10,
  SUBSTITUTES_MAX: 5,
  SPACE_NAME_MIN: 2,
  SPACE_NAME_MAX: 80,
  SPACE_DESC_MAX: 400,
  TOURNAMENT_NAME_MIN: 3,
  TOURNAMENT_NAME_MAX: 100,
  PRIZE_TEXT_MAX: 120,
  TICKET_SUBJECT_MIN: 4,
  TICKET_SUBJECT_MAX: 120,
  TICKET_BODY_MIN: 8,
  TICKET_BODY_MAX: 1500,
} as const;

export type SkillLevel = 'debutant' | 'intermediaire' | 'confirme' | 'expert';
export type PreferredRole = 'joueur' | 'organisateur' | 'les_deux';
export type SpaceRole = 'owner' | 'admin' | 'moderator' | 'player';
export type SpaceVisibility = 'public' | 'unlisted';
export type TournamentVisibility = 'public' | 'unlisted' | 'invite_only';
export type TournamentFormat =
  | 'single_elim'
  | 'double_elim'
  | 'round_robin'
  | 'swiss'
  | 'gsl'
  | 'battle_royale';

export type TournamentStatus =
  | 'draft'
  | 'published'
  | 'registration'
  | 'checkin'
  | 'seeding'
  | 'running'
  | 'completed'
  | 'cancelled';

export type ParticipantStatus =
  | 'registered'
  | 'waitlist'
  | 'checked_in'
  | 'disqualified'
  | 'withdrawn';

export type MatchState = 'waiting' | 'ready' | 'ongoing' | 'dispute' | 'completed' | 'cancelled';
export type SeedingMode = 'competitive' | 'direct';

export interface PublicUserProfile {
  uid: string;
  displayName: string;
  handle: string;
  skillLevel: SkillLevel;
  preferredRole: PreferredRole;
  gameAccounts: string[];
  bio: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUserProfile {
  uid: string;
  email: string;
  emailVerified: boolean;
  timezone: string;
  demoWalletCents: number;
  updatedAt?: unknown;
}

export interface SpaceDoc {
  id: string;
  name: string;
  slug: string;
  description: string;
  ownerId: string;
  visibility: SpaceVisibility;
  primaryColor: string;
  accentColor: string;
  sponsors?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LadderDoc {
  id: string;
  spaceId: string;
  gameId: string;
  name: string;
  season: string;
  initialElo: number;
  kFactor: number;
  status: 'active' | 'archived';
  historySeasons?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LadderMatchDoc {
  id: string;
  ladderId: string;
  playerAId: string;
  playerAName: string;
  playerBId: string;
  playerBName: string;
  winner: 'A' | 'B' | 'draw';
  deltaA: number;
  deltaB: number;
  season: string;
  createdAt?: Date;
}

export interface SpaceMemberDoc {
  id: string;
  spaceId: string;
  userId: string;
  role: SpaceRole;
  displayName: string;
  joinedAt?: unknown;
}

export interface TournamentDoc {
  id: string;
  spaceId: string;
  gameId: string;
  ownerId: string;
  name: string;
  teamSize: number;
  format: TournamentFormat;
  status: TournamentStatus;
  visibility: TournamentVisibility;
  minParticipants: number;
  maxParticipants: number;
  hasThirdPlace: boolean;
  allowSubstitutes: boolean;
  allowCoaches: boolean;
  captainConfirms: boolean;
  publicChat: boolean;
  prizeText: string;
  checkInMinutesBefore: number;
  lobbyTimeoutMinutes: number;
  gameTimeoutMinutes: number;
  autoRun: boolean;
  autoStartMatches: boolean;
  startsAtUtc: Date;
  championName?: string;
  recurrence?: 'none' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  playoffStageEnabled?: boolean;
  qualifyCount?: number;
  currentStage?: 'main' | 'playoffs';
  brKillPoints?: number;
  brPlacementPoints?: number[];
  brResults?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParticipantDoc {
  id: string;
  tournamentId: string;
  userId: string;
  displayName: string;
  status: ParticipantStatus;
  hasPreSeed: boolean;
  preSeed?: number;
  locked: boolean;
  seed?: number;
  skillRating: number;
  checkedInAt?: unknown;
  waitlistOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersistedMatchDoc {
  id: string;
  tournamentId: string;
  stageId: string;
  round: number;
  position: number;
  bestOf: number;
  state: MatchState;
  scoreA: number;
  scoreB: number;
  sideAId?: string;
  sideAName?: string;
  sideASeed?: number;
  sideBId?: string;
  sideBName?: string;
  sideBSeed?: number;
  winnerId?: string;
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  loserNextMatchId?: string;
  loserNextMatchSlot?: 'A' | 'B';
  isThirdPlace?: boolean;
  isBye: boolean;
  disputeReason?: string;
  readyA?: boolean;
  readyB?: boolean;
  gameCode?: string;
  scheduledAtUtc?: Date;
  lobbyDeadlineUtc?: Date;
  autoValidateAtUtc?: Date;
  firstReportSide?: 'A' | 'B';
  vetoEnabled?: boolean;
  vetoPool?: string[];
  vetoBans?: string[];
  vetoTurn?: 'A' | 'B';
  vetoComplete?: boolean;
  adminInterventionNeeded?: boolean;
  forfeitWinnerId?: string;
  resolutionLog?: string[];
  bracketSide?: 'winners' | 'losers' | 'grand_final' | 'group' | 'swiss' | 'round_robin';
  groupIndex?: number;
  matchRole?: string;
  updatedAt?: unknown;
}

export interface MatchReportDoc {
  id: string;
  tournamentId: string;
  matchId: string;
  authorId: string;
  side: 'A' | 'B';
  scoreA: number;
  scoreB: number;
  claimedWinnerId: string;
  proofUrl?: string;
  note?: string;
  createdAt?: Date;
}

export interface MatchMessageDoc {
  id: string;
  tournamentId: string;
  matchId: string;
  authorId: string;
  authorName: string;
  authorRole: 'player' | 'organizer' | 'system';
  body: string;
  createdAt?: Date;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface TicketDoc {
  id: string;
  spaceId: string;
  tournamentId?: string;
  matchId?: string;
  authorId: string;
  assigneeId?: string;
  subject: string;
  body: string;
  status: TicketStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CompetitionParticipant {
  id: string;
  name: string;
  skillRating: number;
  preSeed?: number | null;
  locked?: boolean;
}

export interface SeededParticipant extends CompetitionParticipant {
  seed: number;
  hasPreSeed: boolean;
}

export interface BracketMatch {
  id: string;
  round: number;
  position: number;
  bestOf: number;
  state: MatchState;
  sideA: SeededParticipant | null;
  sideB: SeededParticipant | null;
  scoreA: number;
  scoreB: number;
  winnerId: string | null;
  nextMatchId: string | null;
  nextMatchSlot: 'A' | 'B' | null;
  loserNextMatchId?: string | null;
  loserNextMatchSlot?: 'A' | 'B' | null;
  isThirdPlace?: boolean;
  isBye: boolean;
  disputeReason?: string;
}

export interface MatchReportInput {
  authorId: string;
  side: 'A' | 'B';
  scoreA: number;
  scoreB: number;
  claimedWinnerId: string;
}

export type ReportResolution =
  | { status: 'awaiting_opponent'; submittedBy: 'A' | 'B' }
  | { status: 'validated'; scoreA: number; scoreB: number; winnerId: string }
  | { status: 'dispute'; reason: string };

export type CheckInOutcome =
  | { status: 'ready' }
  | { status: 'forfeit'; winnerSide: 'A' | 'B'; reason: string }
  | { status: 'admin_needed'; reason: string };
