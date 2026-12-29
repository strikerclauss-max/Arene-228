import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, LayoutGrid, Plus, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SpaceDoc, SpaceMemberDoc, SpaceVisibility, TournamentDoc } from '../domain/types';
import {
  formatUtcInLocalZone,
  slugifySpaceName,
  validateSpaceInput,
} from '../domain/tournamentLifecycle';
import {
  createSpace,
  listOwnedSpaces,
  listPublicSpaces,
  listSpaceMembers,
  listSpaceTournaments,
} from '../firebase/arenaService';
import { getGameById } from '../data/gamesCatalog';
import { parseSponsorLine, type SpaceSponsor } from '../domain/stats';
import { spacesText } from '../i18n/spaces';
import { spaceEnhancementsText } from '../i18n/step5';
import { commonText } from '../i18n/common';
import type { AppRoute } from '../components/AppShell';
import {
  SpaceSponsorsAndThemePanel,
  SpaceStatsPanel,
  SpaceTicketsPanel,
} from '../components/SpaceEnhancementsPanel';

interface SpacesViewProps {
  user: User | null;
  onNavigate: (route: AppRoute) => void;
  onOpenTournament: (tournamentId: string) => void;
  onCreateTournamentForSpace: (spaceId: string) => void;
  autoOpenCreate?: boolean;
  onConsumeAutoCreate?: () => void;
}

export function SpacesView({
  user,
  onNavigate,
  onOpenTournament,
  onCreateTournamentForSpace,
  autoOpenCreate = false,
  onConsumeAutoCreate,
}: SpacesViewProps) {
  const [publicSpaces, setPublicSpaces] = useState<SpaceDoc[]>([]);
  const [ownedSpaces, setOwnedSpaces] = useState<SpaceDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(autoOpenCreate);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<SpaceVisibility>('public');
  const [primaryColor, setPrimaryColor] = useState('#101B3D');
  const [accentColor, setAccentColor] = useState('#2447E8');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);

  const [selectedSpace, setSelectedSpace] = useState<SpaceDoc | null>(null);
  const [spaceTab, setSpaceTab] = useState<'tournaments' | 'stats' | 'sponsors' | 'tickets'>('tournaments');
  const [spaceTournaments, setSpaceTournaments] = useState<TournamentDoc[]>([]);
  const [spaceMembers, setSpaceMembers] = useState<SpaceMemberDoc[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (autoOpenCreate) {
      setShowCreate(true);
      onConsumeAutoCreate?.();
    }
  }, [autoOpenCreate, onConsumeAutoCreate]);

  const loadSpaces = async () => {
    setLoading(true);
    setError(null);
    try {
      const pub = await listPublicSpaces();
      setPublicSpaces(pub);
      if (user) {
        const own = await listOwnedSpaces(user.uid);
        setOwnedSpaces(own);
      } else {
        setOwnedSpaces([]);
      }
    } catch {
      setError('Impossible de charger les espaces. Réessayez dans un instant.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSpaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const openSpace = async (space: SpaceDoc) => {
    setSelectedSpace(space);
    setSpaceTab('tournaments');
    setLoadingDetail(true);
    try {
      const [tours, members] = await Promise.all([
        listSpaceTournaments(space.id, user?.uid ?? null),
        user?.uid === space.ownerId ? listSpaceMembers(space.id) : Promise.resolve([]),
      ]);
      setSpaceTournaments(tours);
      setSpaceMembers(members);
    } catch {
      setSpaceTournaments([]);
      setSpaceMembers([]);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const computedSlug = slug.trim() || slugifySpaceName(name);
    const validation = validateSpaceInput({
      name,
      slug: computedSlug,
      description,
      primaryColor,
      accentColor,
    });
    if (!validation.valid) {
      setFormErrors(validation.errors as Record<string, string>);
      return;
    }

    setFormErrors({});
    setCreating(true);
    try {
      const id = await createSpace({
        ownerId: user.uid,
        ownerDisplayName: user.displayName || 'Organisateur',
        name,
        slug: computedSlug,
        description,
        visibility,
        primaryColor,
        accentColor,
      });
      setName('');
      setSlug('');
      setDescription('');
      setShowCreate(false);
      await loadSpaces();
      const created: SpaceDoc = {
        id,
        name: name.trim(),
        slug: computedSlug,
        description: description.trim(),
        ownerId: user.uid,
        visibility,
        primaryColor,
        accentColor,
      };
      void openSpace(created);
    } catch {
      setFormErrors({ name: 'La création de l’espace a échoué. Vérifiez les informations.' });
    } finally {
      setCreating(false);
    }
  };

  if (selectedSpace) {
    const isOwner = user?.uid === selectedSpace.ownerId;
    return (
      <div className="space-y-8">
        <button
          type="button"
          onClick={() => setSelectedSpace(null)}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[var(--accent-text)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{spacesText.detail.backToSpaces}</span>
        </button>

        <section className="overflow-hidden rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
          <div className="h-3 w-full" style={{ backgroundColor: selectedSpace.primaryColor }} />
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div
                className="font-display flex h-14 w-14 shrink-0 items-center justify-center text-2xl font-bold text-white"
                style={{ backgroundColor: selectedSpace.accentColor }}
              >
                {selectedSpace.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h1 className="font-display text-4xl font-bold text-[var(--text-primary)]">
                  {selectedSpace.name}
                </h1>
                {selectedSpace.description && (
                  <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
                    {selectedSpace.description}
                  </p>
                )}
              </div>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={() => onCreateTournamentForSpace(selectedSpace.id)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{spacesText.detail.createTournament}</span>
              </button>
            )}
          </div>
        </section>

        {/* Sponsors publics de l'espace */}
        {(() => {
          const parsedSponsors = (selectedSpace.sponsors ?? [])
            .map(parseSponsorLine)
            .filter((s): s is SpaceSponsor => s !== null);
          if (parsedSponsors.length === 0) return null;
          return (
            <section className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                {spaceEnhancementsText.sponsorsTitle}
              </div>
              <div className="flex flex-wrap gap-3">
                {parsedSponsors.map((s, idx) =>
                  s.websiteUrl ? (
                    <a
                      key={`${s.name}-${idx}`}
                      href={s.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 py-2 text-sm hover:border-[var(--accent-text)]"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">{s.name}</span>
                      {s.tagline && <span className="ml-2 text-xs text-[var(--text-secondary)]">{s.tagline}</span>}
                    </a>
                  ) : (
                    <div
                      key={`${s.name}-${idx}`}
                      className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 py-2 text-sm"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">{s.name}</span>
                      {s.tagline && <span className="ml-2 text-xs text-[var(--text-secondary)]">{s.tagline}</span>}
                    </div>
                  ),
                )}
              </div>
            </section>
          );
        })()}

        {/* Onglets organisateur */}
        {isOwner && (
          <div className="flex gap-1 overflow-x-auto border-b border-[var(--separator)]" role="tablist">
            {(
              [
                { id: 'tournaments', label: spaceEnhancementsText.tabs.tournaments },
                { id: 'stats', label: spaceEnhancementsText.tabs.stats },
                { id: 'sponsors', label: spaceEnhancementsText.tabs.sponsors },
                { id: 'tickets', label: spaceEnhancementsText.tabs.tickets },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={spaceTab === tab.id}
                onClick={() => setSpaceTab(tab.id)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
                  spaceTab === tab.id
                    ? 'border-[var(--accent-text)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {isOwner && spaceTab === 'stats' ? (
          <SpaceStatsPanel tournaments={spaceTournaments} />
        ) : isOwner && spaceTab === 'sponsors' ? (
          <SpaceSponsorsAndThemePanel
            space={selectedSpace}
            tournaments={spaceTournaments}
            onUpdated={(next) => {
              setSelectedSpace(next);
              void loadSpaces();
            }}
          />
        ) : isOwner && spaceTab === 'tickets' && user ? (
          <SpaceTicketsPanel spaceId={selectedSpace.id} organizerUid={user.uid} />
        ) : (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            {spacesText.detail.tournamentsTitle}
          </h2>
          {loadingDetail ? (
            <p className="text-sm text-[var(--text-secondary)]">Chargement…</p>
          ) : spaceTournaments.length === 0 ? (
            <div className="flex flex-col gap-4 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {spacesText.detail.noTournamentsTitle}
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {spacesText.detail.noTournamentsDescription}
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => onCreateTournamentForSpace(selectedSpace.id)}
                  className="min-h-[44px] shrink-0 bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  {spacesText.detail.createTournament}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--separator)] rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
              {spaceTournaments.map((t) => {
                const game = getGameById(t.gameId);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenTournament(t.id)}
                    className="flex w-full flex-col gap-1 px-5 py-4 text-left transition-colors hover:bg-[var(--bg-surface-secondary)] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{t.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {game?.name ?? t.gameId} · {t.teamSize}v{t.teamSize} ·{' '}
                        {formatUtcInLocalZone(t.startsAtUtc)}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--accent-text)]">
                      {commonText.tournamentStatuses[t.status]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        )}

        {isOwner && spaceTab === 'tournaments' && spaceMembers.length > 0 && (
          <section className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {spacesText.detail.membersTitle}
              </h2>
            </div>
            <ul className="divide-y divide-[var(--separator)] text-sm">
              {spaceMembers.map((member) => (
                <li key={member.id} className="flex items-center justify-between py-2.5">
                  <span className="font-medium text-[var(--text-primary)]">{member.displayName}</span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {spacesText.detail.roles[member.role]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const allUniquePublic = publicSpaces.filter(
    (sp) => !ownedSpaces.some((own) => own.id === sp.id),
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[var(--separator)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-[var(--text-primary)]">{spacesText.title}</h1>
          <p className="mt-2 max-w-2xl text-base text-[var(--text-secondary)]">{spacesText.subtitle}</p>
        </div>
        {(user || ownedSpaces.length > 0 || allUniquePublic.length > 0) && (
          <button
            type="button"
            onClick={() => (user ? setShowCreate((v) => !v) : onNavigate('account'))}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            {user && <Plus className="h-4 w-4" aria-hidden="true" />}
            <span>{user ? spacesText.createButton : spacesText.signInToCreate}</span>
          </button>
        )}
      </header>

      {showCreate && user && (
        <section className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-display mb-4 text-2xl font-bold text-[var(--text-primary)]">
            {spacesText.form.title}
          </h2>
          <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sp-name" className="mb-1 block text-sm font-medium">
                  {spacesText.form.nameLabel}
                </label>
                <input
                  id="sp-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slug) setSlug(slugifySpaceName(e.target.value));
                  }}
                  placeholder={spacesText.form.namePlaceholder}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                />
                {formErrors.name && (
                  <p className="mt-1 text-xs text-[#FDA4AF]">{formErrors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="sp-slug" className="mb-1 block text-sm font-medium">
                  {spacesText.form.slugLabel}
                </label>
                <input
                  id="sp-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(slugifySpaceName(e.target.value))}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                />
                {formErrors.slug && (
                  <p className="mt-1 text-xs text-[#FDA4AF]">{formErrors.slug}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="sp-desc" className="mb-1 block text-sm font-medium">
                {spacesText.form.descLabel}
              </label>
              <textarea
                id="sp-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={spacesText.form.descPlaceholder}
                className="w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-3 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="sp-vis" className="mb-1 block text-sm font-medium">
                  {spacesText.form.visibilityLabel}
                </label>
                <select
                  id="sp-vis"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as SpaceVisibility)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                >
                  <option value="public">{spacesText.form.visibilityPublic}</option>
                  <option value="unlisted">{spacesText.form.visibilityUnlisted}</option>
                </select>
              </div>
              <div>
                <label htmlFor="sp-primary" className="mb-1 block text-sm font-medium">
                  {spacesText.form.primaryColorLabel}
                </label>
                <input
                  id="sp-primary"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-[44px] w-full cursor-pointer rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-1"
                />
              </div>
              <div>
                <label htmlFor="sp-accent" className="mb-1 block text-sm font-medium">
                  {spacesText.form.accentColorLabel}
                </label>
                <input
                  id="sp-accent"
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-[44px] w-full cursor-pointer rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-1"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[44px] border border-[var(--separator)] px-5 py-2 text-sm font-semibold hover:border-[var(--separator)]"
              >
                {spacesText.form.cancel}
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {creating ? spacesText.form.submitting : spacesText.form.submit}
              </button>
            </div>
          </form>
        </section>
      )}

      {error && (
        <p role="alert" className="border border-[#FB7185]/40 bg-[var(--bg-surface)] p-4 text-sm text-[#FDA4AF]">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-[var(--text-secondary)]">Chargement…</p>
      ) : ownedSpaces.length === 0 && allUniquePublic.length === 0 ? (
        <section className="flex flex-col gap-4 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <LayoutGrid className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {spacesText.emptyTitle}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{spacesText.emptyDescription}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (user ? setShowCreate(true) : onNavigate('account'))}
            className="min-h-[44px] shrink-0 bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            {user ? spacesText.createButton : spacesText.signInToCreate}
          </button>
        </section>
      ) : (
        <div className="space-y-8">
          {ownedSpaces.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {spacesText.mineSectionTitle}
              </h2>
              <div className="divide-y divide-[var(--separator)] rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {ownedSpaces.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => void openSpace(sp)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)]"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="font-display flex h-10 w-10 shrink-0 items-center justify-center text-base font-bold text-white"
                        style={{ backgroundColor: sp.accentColor }}
                      >
                        {sp.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">{sp.name}</div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {sp.visibility === 'public'
                            ? spacesText.form.visibilityPublic
                            : spacesText.form.visibilityUnlisted}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--accent-text)]">Ouvrir</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {allUniquePublic.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {spacesText.publicSectionTitle}
              </h2>
              <div className="divide-y divide-[var(--separator)] rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {allUniquePublic.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => void openSpace(sp)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)]"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="font-display flex h-10 w-10 shrink-0 items-center justify-center text-base font-bold text-white"
                        style={{ backgroundColor: sp.primaryColor }}
                      >
                        {sp.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">{sp.name}</div>
                        {sp.description && (
                          <div className="text-xs text-[var(--text-secondary)]">{sp.description}</div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--accent-text)]">Voir</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
