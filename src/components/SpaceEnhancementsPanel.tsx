import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import type { SpaceDoc, TicketDoc, TicketStatus, TournamentDoc } from '../domain/types';
import {
  isSafeSponsorUrl,
  parseSponsorLine,
  type SpaceSponsor,
  type SpaceStatsSummary,
} from '../domain/stats';
import { fetchSpaceStats, updateSpaceThemeAndSponsors } from '../firebase/step5Service';
import { subscribeSpaceTickets, updateTicketStatus } from '../firebase/matchRoomService';
import { spaceEnhancementsText } from '../i18n/step5';

export function SpaceStatsPanel({ tournaments }: { tournaments: TournamentDoc[] }) {
  const [stats, setStats] = useState<SpaceStatsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchSpaceStats(tournaments).then((res) => {
      if (active) {
        setStats(res);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [tournaments]);

  if (tournaments.length === 0) {
    return (
      <div className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]">
        {spaceEnhancementsText.statsEmpty}
      </div>
    );
  }

  if (loading || !stats) {
    return <p className="text-sm text-[var(--text-secondary)]">Calcul des statistiques…</p>;
  }

  const cards = [
    { label: spaceEnhancementsText.statsLabels.tournaments, value: String(stats.totalTournaments) },
    { label: spaceEnhancementsText.statsLabels.completed, value: String(stats.completedTournaments) },
    { label: spaceEnhancementsText.statsLabels.registrations, value: String(stats.totalRegistrations) },
    { label: spaceEnhancementsText.statsLabels.checkInRate, value: `${stats.checkInRatePercent} %` },
    { label: spaceEnhancementsText.statsLabels.uniquePlayers, value: String(stats.uniquePlayersCount) },
    { label: spaceEnhancementsText.statsLabels.returningPlayers, value: String(stats.returningPlayersCount) },
    { label: spaceEnhancementsText.statsLabels.forfeits, value: String(stats.forfeitCount) },
    { label: spaceEnhancementsText.statsLabels.disputes, value: String(stats.disputeCount) },
  ];

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
        {spaceEnhancementsText.statsTitle}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">{c.label}</div>
            <div className="font-display mt-1 text-3xl font-bold text-[var(--text-primary)] tabular-nums">
              {c.value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SpaceSponsorsAndThemePanel({
  space,
  tournaments,
  onUpdated,
}: {
  space: SpaceDoc;
  tournaments: TournamentDoc[];
  onUpdated: (next: SpaceDoc) => void;
}) {
  const [primaryColor, setPrimaryColor] = useState(space.primaryColor);
  const [accentColor, setAccentColor] = useState(space.accentColor);
  const [sponsors, setSponsors] = useState<SpaceSponsor[]>(() =>
    (space.sponsors ?? [])
      .map(parseSponsorLine)
      .filter((s): s is SpaceSponsor => s !== null),
  );
  const [spName, setSpName] = useState('');
  const [spUrl, setSpUrl] = useState('');
  const [spTagline, setSpTagline] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleAddSponsor = () => {
    setError(null);
    if (spName.trim().length < 2) {
      setError('Indiquez le nom du partenaire.');
      return;
    }
    if (spUrl.trim() && !isSafeSponsorUrl(spUrl)) {
      setError('Le lien du sponsor doit commencer par https://');
      return;
    }
    setSponsors((prev) => [
      ...prev.slice(0, 11),
      { name: spName.trim(), websiteUrl: spUrl.trim(), tagline: spTagline.trim() },
    ]);
    setSpName('');
    setSpUrl('');
    setSpTagline('');
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await updateSpaceThemeAndSponsors({
        spaceId: space.id,
        primaryColor,
        accentColor,
        sponsors,
      });
      setSaved(true);
      onUpdated({ ...space, primaryColor, accentColor, sponsors: sponsors.map((s) => `${s.name}|${s.websiteUrl}|${s.tagline}`) });
    } catch {
      setError('Impossible d’enregistrer les modifications pour le moment.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEmbed = async (tournamentId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'tournaments');
    url.searchParams.set('tournament', tournamentId);
    url.searchParams.set('embed', '1');
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedId(tournamentId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Impossible de copier le lien.');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
        <div className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            {spaceEnhancementsText.themeTitle}
          </h2>
          <div className="grid max-w-md gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="th-prim" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Couleur principale
              </label>
              <input
                id="th-prim"
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-[44px] w-full cursor-pointer rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-1"
              />
            </div>
            <div>
              <label htmlFor="th-acc" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Couleur d’accent
              </label>
              <input
                id="th-acc"
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-[44px] w-full cursor-pointer rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-1"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--separator)] pt-5">
          <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
            {spaceEnhancementsText.sponsorsTitle}
          </h3>
          {sponsors.length > 0 && (
            <ul className="divide-y divide-[var(--separator)] border border-[var(--separator)]">
              {sponsors.map((s, idx) => (
                <li key={`${s.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">{s.name}</div>
                    {s.tagline && <div className="text-xs text-[var(--text-secondary)]">{s.tagline}</div>}
                    {s.websiteUrl && (
                      <a
                        href={s.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline"
                      >
                        <span>{s.websiteUrl}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSponsors((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`${spaceEnhancementsText.sponsorsRemove} ${s.name}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center border border-[var(--separator)] text-[var(--text-secondary)] hover:border-[#FB7185]/50 hover:text-[#FDA4AF]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <input
              type="text"
              value={spName}
              onChange={(e) => setSpName(e.target.value)}
              placeholder="Nom du sponsor"
              className="min-h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm sm:col-span-3"
            />
            <input
              type="url"
              value={spUrl}
              onChange={(e) => setSpUrl(e.target.value)}
              placeholder="https://site-partenaire.com"
              className="min-h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm sm:col-span-4"
            />
            <input
              type="text"
              value={spTagline}
              onChange={(e) => setSpTagline(e.target.value)}
              placeholder="Accroche courte"
              className="min-h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm sm:col-span-3"
            />
            <button
              type="button"
              onClick={handleAddSponsor}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ajouter</span>
            </button>
          </div>
        </div>

        {error && <p className="text-sm text-[#FDA4AF]">{error}</p>}
        {saved && <p className="text-sm font-medium text-[#6EE7B7]">{spaceEnhancementsText.themeSaved}</p>}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] bg-[var(--accent)] px-6 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
        >
          {saving ? 'Enregistrement…' : spaceEnhancementsText.themeSaveBtn}
        </button>
      </form>

      {tournaments.length > 0 && (
        <section className="space-y-3 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
          <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
            {spaceEnhancementsText.embedTitle}
          </h3>
          <p className="text-sm text-[var(--text-secondary)]">{spaceEnhancementsText.embedHint}</p>
          <ul className="divide-y divide-[var(--separator)]">
            {tournaments.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="font-medium text-[var(--text-primary)]">{t.name}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyEmbed(t.id)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--separator)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
                >
                  {copiedId === t.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                      <span>{spaceEnhancementsText.embedCopied}</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{spaceEnhancementsText.embedCopyBtn}</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function SpaceTicketsPanel({
  spaceId,
  organizerUid,
}: {
  spaceId: string;
  organizerUid: string;
}) {
  const [tickets, setTickets] = useState<TicketDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeSpaceTickets(
      spaceId,
      undefined,
      (rows: TicketDoc[]) => {
        setTickets(rows);
        setLoading(false);
      },
      () => setLoading(false),
    );
    return unsub;
  }, [spaceId]);

  const STATUS_LABELS: Record<TicketStatus, string> = {
    open: 'Ouvert',
    in_progress: 'En cours',
    resolved: 'Résolu',
    closed: 'Clôturé',
  };

  if (loading) {
    return <p className="text-sm text-[var(--text-secondary)]">Chargement…</p>;
  }

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
        {spaceEnhancementsText.ticketsTitle}
      </h2>
      {tickets.length === 0 ? (
        <div className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]">
          {spaceEnhancementsText.ticketsEmpty}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--separator)] rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
          {tickets.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold text-[var(--text-primary)]">{t.subject}</div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.body}</p>
              </div>
              <select
                aria-label={`Statut du ticket ${t.subject}`}
                value={t.status}
                onChange={(e) =>
                  void updateTicketStatus(
                    t.id,
                    e.target.value as TicketStatus,
                    organizerUid,
                  )
                }
                className="min-h-[40px] shrink-0 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold"
              >
                {(Object.keys(STATUS_LABELS) as TicketStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
