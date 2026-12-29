import { BLUEPRINT_LIMITS, PreferredRole, SkillLevel } from './types';

export interface ProfileValidationResult {
  valid: boolean;
  errors: Partial<Record<'displayName' | 'handle' | 'bio' | 'gameAccounts', string>>;
  sanitized?: {
    displayName: string;
    handle: string;
    skillLevel: SkillLevel;
    preferredRole: PreferredRole;
    bio: string;
    gameAccounts: string[];
  };
}

export function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && BLUEPRINT_LIMITS.ID_PATTERN.test(value);
}

export function validateProfileInput(input: {
  displayName: string;
  handle: string;
  skillLevel: SkillLevel;
  preferredRole: PreferredRole;
  bio: string;
  rawGameAccounts: string;
}): ProfileValidationResult {
  const errors: ProfileValidationResult['errors'] = {};
  const displayName = input.displayName.trim();
  const handle = input.handle.trim();
  const bio = input.bio.trim();

  if (displayName.length < BLUEPRINT_LIMITS.DISPLAY_NAME_MIN || displayName.length > BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) {
    errors.displayName = `Le nom doit contenir entre ${BLUEPRINT_LIMITS.DISPLAY_NAME_MIN} et ${BLUEPRINT_LIMITS.DISPLAY_NAME_MAX} caractères.`;
  }

  if (
    handle.length < BLUEPRINT_LIMITS.HANDLE_MIN ||
    handle.length > BLUEPRINT_LIMITS.HANDLE_MAX ||
    !BLUEPRINT_LIMITS.HANDLE_PATTERN.test(handle)
  ) {
    errors.handle = `Le pseudonyme doit contenir entre ${BLUEPRINT_LIMITS.HANDLE_MIN} et ${BLUEPRINT_LIMITS.HANDLE_MAX} caractères (lettres, chiffres, - ou _).`;
  }

  if (bio.length > BLUEPRINT_LIMITS.BIO_MAX) {
    errors.bio = `La présentation ne peut pas dépasser ${BLUEPRINT_LIMITS.BIO_MAX} caractères.`;
  }

  const gameAccounts = input.rawGameAccounts
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => entry.slice(0, 64));

  if (gameAccounts.length > BLUEPRINT_LIMITS.GAME_ACCOUNTS_MAX) {
    errors.gameAccounts = `Maximum ${BLUEPRINT_LIMITS.GAME_ACCOUNTS_MAX} comptes de jeu autorisés.`;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    sanitized: valid
      ? {
          displayName,
          handle,
          skillLevel: input.skillLevel,
          preferredRole: input.preferredRole,
          bio,
          gameAccounts,
        }
      : undefined,
  };
}
