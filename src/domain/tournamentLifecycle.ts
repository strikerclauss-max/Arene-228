import { BLUEPRINT_LIMITS, type ParticipantStatus, type TournamentStatus } from './types';

export const ALLOWED_TOURNAMENT_TRANSITIONS: Record<TournamentStatus, TournamentStatus[]> = {
  draft: ['published', 'cancelled'],
  published: ['registration', 'cancelled'],
  registration: ['checkin', 'seeding', 'cancelled'],
  checkin: ['seeding', 'cancelled'],
  seeding: ['running', 'cancelled'],
  running: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export interface LaunchGuardResult {
  canLaunch: boolean;
  confirmedCount: number;
  missingCount: number;
  message?: string;
}

/**
 * Vérifie qu'un nombre suffisant de participants ont confirmé leur check-in avant de lancer.
 */
export function evaluateTournamentLaunchGuard(
  participants: readonly { status: ParticipantStatus }[],
  minParticipants: number,
): LaunchGuardResult {
  const confirmedCount = participants.filter((p) => p.status === 'checked_in').length;
  const missingCount = Math.max(0, minParticipants - confirmedCount);
  if (confirmedCount < minParticipants) {
    return {
      canLaunch: false,
      confirmedCount,
      missingCount,
      message: `Impossible de démarrer : ${confirmedCount} confirmé(s) sur ${minParticipants} requis (il manque ${missingCount} confirmation${missingCount > 1 ? 's' : ''}).`,
    };
  }
  return { canLaunch: true, confirmedCount, missingCount: 0 };
}

/**
 * Détermine si un nouveau participant entre en liste principale ou en liste d'attente.
 */
export function decideRegistrationSlot(
  activeRegisteredCount: number,
  maxParticipants: number,
): 'registered' | 'waitlist' {
  return activeRegisteredCount < maxParticipants ? 'registered' : 'waitlist';
}

/**
 * Sélectionne le prochain participant à promouvoir depuis la liste d'attente.
 */
export function pickNextWaitlistCandidate<
  T extends { id: string; status: ParticipantStatus; waitlistOrder?: number },
>(participants: readonly T[]): T | null {
  const waiting = participants
    .filter((p) => p.status === 'waitlist')
    .sort((a, b) => {
      const orderA = a.waitlistOrder ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.waitlistOrder ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return a.id.localeCompare(b.id);
    });
  return waiting[0] ?? null;
}

export function canTransitionTournamentStatus(
  from: TournamentStatus,
  to: TournamentStatus,
): boolean {
  return ALLOWED_TOURNAMENT_TRANSITIONS[from].includes(to);
}

/**
 * Formate un identifiant URL propre (slug) à partir du nom d'un espace.
 */
export function slugifySpaceName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function validateSpaceInput(input: {
  name: string;
  slug: string;
  description: string;
  primaryColor: string;
  accentColor: string;
}): { valid: boolean; errors: Partial<Record<'name' | 'slug' | 'description' | 'colors', string>> } {
  const errors: Partial<Record<'name' | 'slug' | 'description' | 'colors', string>> = {};
  const name = input.name.trim();
  const slug = input.slug.trim();
  const description = input.description.trim();

  if (name.length < BLUEPRINT_LIMITS.SPACE_NAME_MIN || name.length > BLUEPRINT_LIMITS.SPACE_NAME_MAX) {
    errors.name = `Le nom doit contenir entre ${BLUEPRINT_LIMITS.SPACE_NAME_MIN} et ${BLUEPRINT_LIMITS.SPACE_NAME_MAX} caractères.`;
  }
  if (slug.length < 2 || slug.length > 60 || !BLUEPRINT_LIMITS.SLUG_PATTERN.test(slug)) {
    errors.slug = 'L’identifiant court ne peut contenir que des lettres minuscules, chiffres et tirets.';
  }
  if (description.length > BLUEPRINT_LIMITS.SPACE_DESC_MAX) {
    errors.description = `La description ne peut pas dépasser ${BLUEPRINT_LIMITS.SPACE_DESC_MAX} caractères.`;
  }
  if (
    !BLUEPRINT_LIMITS.HEX_COLOR_PATTERN.test(input.primaryColor) ||
    !BLUEPRINT_LIMITS.HEX_COLOR_PATTERN.test(input.accentColor)
  ) {
    errors.colors = 'Choisissez des couleurs valides au format hexadécimal.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateTournamentInput(input: {
  name: string;
  gameId: string;
  teamSize: number;
  startsAtLocal: string;
  minParticipants: number;
  maxParticipants: number;
  prizeText: string;
  checkInMinutesBefore: number;
  lobbyTimeoutMinutes: number;
  gameTimeoutMinutes: number;
}): {
  valid: boolean;
  errors: Partial<Record<'name' | 'gameId' | 'startsAtLocal' | 'participants' | 'prizeText' | 'timers', string>>;
  startsAtUtc?: Date;
} {
  const errors: Partial<
    Record<'name' | 'gameId' | 'startsAtLocal' | 'participants' | 'prizeText' | 'timers', string>
  > = {};

  const name = input.name.trim();
  if (
    name.length < BLUEPRINT_LIMITS.TOURNAMENT_NAME_MIN ||
    name.length > BLUEPRINT_LIMITS.TOURNAMENT_NAME_MAX
  ) {
    errors.name = `Le nom doit contenir entre ${BLUEPRINT_LIMITS.TOURNAMENT_NAME_MIN} et ${BLUEPRINT_LIMITS.TOURNAMENT_NAME_MAX} caractères.`;
  }
  if (!input.gameId.trim()) {
    errors.gameId = 'Choisissez un jeu.';
  }
  const parsedDate = new Date(input.startsAtLocal);
  if (!input.startsAtLocal || Number.isNaN(parsedDate.getTime())) {
    errors.startsAtLocal = 'Indiquez une date et une heure de début valides.';
  }
  if (
    !Number.isInteger(input.minParticipants) ||
    !Number.isInteger(input.maxParticipants) ||
    input.minParticipants < 2 ||
    input.maxParticipants < input.minParticipants ||
    input.maxParticipants > 512
  ) {
    errors.participants = 'Le minimum doit être au moins 2 et inférieur ou égal au maximum (max 512).';
  }
  if (input.prizeText.trim().length > BLUEPRINT_LIMITS.PRIZE_TEXT_MAX) {
    errors.prizeText = `Le texte de prix ne peut pas dépasser ${BLUEPRINT_LIMITS.PRIZE_TEXT_MAX} caractères.`;
  }
  if (
    input.checkInMinutesBefore < 0 ||
    input.checkInMinutesBefore > 240 ||
    input.lobbyTimeoutMinutes < 1 ||
    input.lobbyTimeoutMinutes > 60 ||
    input.gameTimeoutMinutes < 1 ||
    input.gameTimeoutMinutes > 60
  ) {
    errors.timers = 'Vérifiez les délais (check-in 0–240 min, salon et partie 1–60 min).';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    startsAtUtc: valid ? new Date(parsedDate.toISOString()) : undefined,
  };
}

/**
 * Formate une date UTC dans le fuseau horaire local du visiteur.
 */
export function formatUtcInLocalZone(date: Date): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function getDefaultLocalStartValue(): string {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
