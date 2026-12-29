import type { ParticipantDoc, PersistedMatchDoc, TournamentDoc } from './types';

export interface SpaceSponsor {
  name: string;
  websiteUrl: string;
  tagline: string;
}

export interface SpaceStatsSummary {
  totalTournaments: number;
  completedTournaments: number;
  totalRegistrations: number;
  checkedInCount: number;
  checkInRatePercent: number;
  forfeitCount: number;
  disputeCount: number;
  uniquePlayersCount: number;
  returningPlayersCount: number;
}

export function isSafeSponsorUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseSponsorLine(line: string): SpaceSponsor | null {
  const parts = line.split('|');
  const name = (parts[0] ?? '').trim();
  if (name.length < 2) return null;
  const websiteUrl = (parts[1] ?? '').trim();
  const tagline = (parts[2] ?? '').trim().slice(0, 80);
  if (websiteUrl && !isSafeSponsorUrl(websiteUrl)) return null;
  return {
    name: name.slice(0, 50),
    websiteUrl: websiteUrl.slice(0, 200),
    tagline,
  };
}

export function serializeSponsorLine(sponsor: SpaceSponsor): string {
  const cleanName = sponsor.name.replace(/\|/g, ' ').trim().slice(0, 50);
  const cleanUrl = sponsor.websiteUrl.replace(/\|/g, '').trim().slice(0, 200);
  const cleanTagline = sponsor.tagline.replace(/\|/g, ' ').trim().slice(0, 80);
  return `${cleanName}|${cleanUrl}|${cleanTagline}`;
}

export function computeSpaceStats(
  tournaments: readonly TournamentDoc[],
  participantsByTournament: readonly (readonly ParticipantDoc[])[],
  matchesByTournament: readonly (readonly PersistedMatchDoc[])[],
): SpaceStatsSummary {
  const totalTournaments = tournaments.length;
  const completedTournaments = tournaments.filter((t) => t.status === 'completed').length;

  let totalRegistrations = 0;
  let checkedInCount = 0;
  const playerAppearances = new Map<string, number>();

  for (const list of participantsByTournament) {
    const seenInTournament = new Set<string>();
    for (const p of list) {
      if (p.status === 'withdrawn') continue;
      totalRegistrations += 1;
      if (p.status === 'checked_in') {
        checkedInCount += 1;
      }
      const key = p.userId || p.id;
      if (!seenInTournament.has(key)) {
        seenInTournament.add(key);
        playerAppearances.set(key, (playerAppearances.get(key) ?? 0) + 1);
      }
    }
  }

  let forfeitCount = 0;
  let disputeCount = 0;
  for (const list of matchesByTournament) {
    for (const m of list) {
      if (m.forfeitWinnerId) forfeitCount += 1;
      if (m.state === 'dispute') disputeCount += 1;
    }
  }

  const uniquePlayersCount = playerAppearances.size;
  let returningPlayersCount = 0;
  for (const count of playerAppearances.values()) {
    if (count >= 2) returningPlayersCount += 1;
  }

  const checkInRatePercent =
    totalRegistrations > 0 ? Math.round((checkedInCount / totalRegistrations) * 100) : 0;

  return {
    totalTournaments,
    completedTournaments,
    totalRegistrations,
    checkedInCount,
    checkInRatePercent,
    forfeitCount,
    disputeCount,
    uniquePlayersCount,
    returningPlayersCount,
  };
}
