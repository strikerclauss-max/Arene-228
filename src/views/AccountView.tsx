import { useEffect, useState, type FormEvent } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  LayoutGrid,
  Lock,
  LogOut,
  Users,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase/config';
import { ensureAndLoadUserProfiles, updatePublicUserProfile } from '../firebase/userService';
import type {
  PreferredRole,
  PrivateUserProfile,
  PublicUserProfile,
  SkillLevel,
} from '../domain/types';
import { validateProfileInput } from '../domain/validation';
import { authText } from '../i18n/auth';
import type { AppRoute } from '../components/AppShell';

interface AccountViewProps {
  authReady: boolean;
  user: User | null;
  onNavigate?: (route: AppRoute) => void;
}

const SHORTCUT_ITEMS: {
  id: AppRoute;
  label: string;
  meta?: string;
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'spaces', label: 'Mes espaces', Icon: LayoutGrid },
  { id: 'rankings', label: 'Classements', Icon: Award },
  { id: 'organizers', label: 'Organisateurs', Icon: Users },
  { id: 'payments', label: 'Paiements', meta: 'Bientôt disponible', Icon: CreditCard },
];

export function AccountView({ authReady, user, onNavigate }: AccountViewProps) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [publicProfile, setPublicProfile] = useState<PublicUserProfile | null>(null);
  const [privateProfile, setPrivateProfile] = useState<PrivateUserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('intermediaire');
  const [preferredRole, setPreferredRole] = useState<PreferredRole>('les_deux');
  const [rawGameAccounts, setRawGameAccounts] = useState('');
  const [bio, setBio] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!authReady || !user) {
      setPublicProfile(null);
      setPrivateProfile(null);
      setProfileError(null);
      return;
    }

    let cancelled = false;
    setLoadingProfile(true);
    setProfileError(null);

    ensureAndLoadUserProfiles(user)
      .then((loaded) => {
        if (cancelled) return;
        setPublicProfile(loaded.publicProfile);
        setPrivateProfile(loaded.privateProfile);
        setDisplayName(loaded.publicProfile.displayName);
        setHandle(loaded.publicProfile.handle);
        setSkillLevel(loaded.publicProfile.skillLevel);
        setPreferredRole(loaded.publicProfile.preferredRole);
        setRawGameAccounts((loaded.publicProfile.gameAccounts ?? []).join(', '));
        setBio(loaded.publicProfile.bio ?? '');
      })
      .catch(() => {
        if (cancelled) return;
        setProfileError(authText.saveError);
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user') {
        setAuthError(authText.popupBlocked);
      } else {
        setAuthError(authText.genericAuthError);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setSavedMessage(null);
    await signOut(auth);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSavedMessage(null);
    setProfileError(null);

    const validation = validateProfileInput({
      displayName,
      handle,
      skillLevel,
      preferredRole,
      bio,
      rawGameAccounts,
    });

    if (!validation.valid || !validation.sanitized) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await updatePublicUserProfile(user.uid, validation.sanitized);
      setPublicProfile((prev) => (prev ? { ...prev, ...validation.sanitized } : prev));
      setSavedMessage(authText.savedSuccess);
    } catch {
      setProfileError(authText.saveError);
    } finally {
      setSaving(false);
    }
  };

  const initialLetter = (displayName || user?.displayName || user?.email || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="space-y-6 lg:space-y-8">
      <header className="px-1">
        <h1 className="text-[34px] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)]">
          Profil
        </h1>
      </header>

      {!authReady ? (
        <div className="rounded-[22px] bg-[var(--bg-surface)] p-6 text-[17px] text-[var(--text-secondary)]">
          {authText.loading}
        </div>
      ) : !user ? (
        <div className="space-y-6">
          <section className="rounded-[22px] bg-[var(--bg-surface)] p-6 sm:p-8">
            <h2 className="text-[22px] font-bold text-[var(--text-primary)]">
              {authText.signedOutTitle}
            </h2>
            <p className="mt-2 max-w-xl text-[17px] leading-[1.45] text-[var(--text-secondary)]">
              {authText.signedOutBody}
            </p>

            {authError && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[14px] border border-[var(--danger)]/40 px-4 py-3 text-[15px] text-[var(--danger)]"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </p>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="ui-motion mt-6 inline-flex min-h-[50px] w-full items-center justify-center rounded-[14px] bg-[#0071EC] px-6 text-[17px] font-semibold text-white hover:bg-[#005EC4] disabled:opacity-60 sm:w-auto"
            >
              {signingIn ? authText.loading : authText.signInButton}
            </button>
          </section>

          {onNavigate && (
            <section aria-labelledby="shortcuts-heading" className="space-y-2">
              <h2
                id="shortcuts-heading"
                className="px-4 text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Plus
              </h2>
              <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
                {SHORTCUT_ITEMS.map(({ id, label, meta, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(id)}
                      className="ui-motion flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-[var(--bg-surface-secondary)]/55"
                    >
                      <span className="flex items-center gap-3 text-[17px] text-[var(--text-primary)]">
                        <Icon className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[14px] text-[var(--text-secondary)]">
                        {meta && <span className="hidden sm:inline">{meta}</span>}
                        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* En-tête identité compact */}
          <section className="flex items-center gap-4 rounded-[22px] bg-[var(--bg-surface)] p-5 sm:p-6">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B1E5B] text-[24px] font-bold text-white">
              {user.photoURL && !avatarFailed ? (
                <img
                  src={user.photoURL}
                  alt={displayName || user.displayName || 'Photo de profil'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span aria-hidden="true">{initialLetter}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[20px] font-bold text-[var(--text-primary)]">
                {displayName || user.displayName || 'Joueur'}
              </div>
              <div className="truncate text-[15px] text-[var(--text-secondary)]">
                {handle ? `@${handle.replace(/^@/, '')}` : user.email ?? ''}
              </div>
            </div>
          </section>

          {/* Liste groupée éditable façon Réglages */}
          {loadingProfile ? (
            <div className="rounded-[22px] bg-[var(--bg-surface)] p-6 text-[17px] text-[var(--text-secondary)]">
              {authText.loading}
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-2">
                <h2 className="px-4 text-[13px] font-medium text-[var(--text-secondary)]">
                  {authText.publicProfileTitle}
                </h2>
                <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-displayName"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {authText.fields.displayName}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-displayName"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="min-h-[44px] w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 text-[17px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                      />
                      {fieldErrors.displayName && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.displayName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-handle"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {authText.fields.handle}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-handle"
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="min-h-[44px] w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 text-[17px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                      />
                      {fieldErrors.handle && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.handle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-skill"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {authText.fields.skillLevel}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <select
                        id="profile-skill"
                        value={skillLevel}
                        onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
                        className="min-h-[44px] w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 text-[17px] text-[var(--text-primary)]"
                      >
                        {Object.entries(authText.skillLevels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-role"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {authText.fields.preferredRole}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <select
                        id="profile-role"
                        value={preferredRole}
                        onChange={(e) => setPreferredRole(e.target.value as PreferredRole)}
                        className="min-h-[44px] w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 text-[17px] text-[var(--text-primary)]"
                      >
                        {Object.entries(authText.preferredRoles).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-games"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      Comptes de jeu
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-games"
                        type="text"
                        value={rawGameAccounts}
                        onChange={(e) => setRawGameAccounts(e.target.value)}
                        placeholder="Pseudo#1234, identifiant"
                        className="min-h-[44px] w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 text-[17px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                      />
                      {fieldErrors.gameAccounts && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.gameAccounts}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 sm:grid sm:grid-cols-12 sm:items-start sm:gap-4">
                    <label
                      htmlFor="profile-bio"
                      className="block text-[15px] font-medium text-[var(--text-primary)] sm:col-span-4 sm:pt-2.5"
                    >
                      Présentation
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <textarea
                        id="profile-bio"
                        rows={3}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Quelques mots sur votre parcours"
                        className="w-full rounded-[14px] bg-[var(--bg-canvas)] px-4 py-3 text-[17px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                      />
                      {fieldErrors.bio && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">{fieldErrors.bio}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {profileError && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-[14px] border border-[var(--danger)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[15px] text-[var(--danger)]"
                >
                  <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{profileError}</span>
                </p>
              )}

              {savedMessage && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-[14px] border border-[var(--success)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[15px] font-medium text-[var(--success)]"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{savedMessage}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={saving || !publicProfile}
                className="ui-motion inline-flex min-h-[50px] w-full items-center justify-center rounded-[14px] bg-[#0071EC] px-8 text-[17px] font-semibold text-white hover:bg-[#005EC4] disabled:opacity-60 sm:w-auto sm:min-w-[180px]"
              >
                {saving ? authText.saving : authText.saveButton}
              </button>
            </form>
          )}

          {/* Mes informations privées (liste groupée) */}
          <section className="space-y-2">
            <h2 className="flex items-center gap-1.5 px-4 text-[13px] font-medium text-[var(--text-secondary)]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{authText.privateProfileTitle}</span>
            </h2>
            <dl className="divide-y divide-[var(--separator)] overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
              <div className="flex min-h-[52px] flex-col justify-center px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="text-[15px] font-medium text-[var(--text-primary)]">
                  {authText.fields.email}
                </dt>
                <dd className="truncate text-[15px] text-[var(--text-secondary)]">
                  {privateProfile?.email ?? user.email ?? '–'}
                </dd>
              </div>
              <div className="flex min-h-[52px] flex-col justify-center px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="text-[15px] font-medium text-[var(--text-primary)]">
                  {authText.fields.timezone}
                </dt>
                <dd className="text-[15px] text-[var(--text-secondary)] tabular-nums">
                  {privateProfile?.timezone ?? 'UTC'}
                </dd>
              </div>
            </dl>
            <p className="px-4 text-[12px] text-[var(--text-secondary)]">
              {authText.privateProfileNotice}
            </p>
          </section>

          {/* Raccourcis vers les autres sections */}
          {onNavigate && (
            <section className="space-y-2">
              <h2 className="px-4 text-[13px] font-medium text-[var(--text-secondary)]">Plus</h2>
              <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
                {SHORTCUT_ITEMS.map(({ id, label, meta, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(id)}
                      className="ui-motion flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-[var(--bg-surface-secondary)]/55"
                    >
                      <span className="flex items-center gap-3 text-[17px] text-[var(--text-primary)]">
                        <Icon
                          className="h-5 w-5 shrink-0 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[14px] text-[var(--text-secondary)]">
                        {meta && <span className="hidden sm:inline">{meta}</span>}
                        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Session / Déconnexion */}
          <section className="overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={handleSignOut}
              className="ui-motion flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-[17px] font-medium text-[var(--danger)] hover:bg-[var(--bg-surface-secondary)]/55"
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{authText.signOutButton}</span>
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
