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
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
import type { AppRoute } from '../components/AppShell';

interface AccountViewProps {
  authReady: boolean;
  user: User | null;
  onNavigate?: (route: AppRoute) => void;
}

export function AccountView({ authReady, user, onNavigate }: AccountViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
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

  const shortcutItems: {
    id: AppRoute;
    label: string;
    meta?: string;
    Icon: typeof LayoutGrid;
  }[] = [
    { id: 'spaces', label: ui.nav.spaces, Icon: LayoutGrid },
    { id: 'rankings', label: ui.nav.rankings, Icon: Award },
    { id: 'organizers', label: ui.nav.organizers, Icon: Users },
    { id: 'payments', label: ui.nav.payments, meta: ui.profile.paymentsSoon, Icon: CreditCard },
  ];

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
        setProfileError(ui.profile.saveError);
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, ui.profile.saveError]);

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
      setSavedMessage(ui.profile.saved);
    } catch {
      setProfileError(ui.profile.saveError);
    } finally {
      setSaving(false);
    }
  };

  const initialLetter = (displayName || user?.displayName || user?.email || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-3xl space-y-6 lg:space-y-8">
      <header className="px-1">
        <h1 className="text-[32px] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
          {ui.profile.title}
        </h1>
      </header>

      {!authReady ? (
        <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-[15px] text-[var(--text-secondary)]">
          {ui.profile.loading}
        </div>
      ) : !user ? (
        <div className="space-y-6">
          <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:p-8">
            <h2 className="text-[22px] font-bold text-[var(--text-primary)]">
              {ui.profile.signedOutTitle}
            </h2>
            <p className="mt-2 max-w-xl text-[16px] leading-[1.5] text-[var(--text-secondary)]">
              {ui.profile.signedOutBody}
            </p>

            {authError && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[14px] border border-[var(--danger)]/40 px-4 py-3 text-[14px] text-[var(--danger)]"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </p>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="ui-motion mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[var(--accent)] px-6 text-[16px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:w-auto"
            >
              {signingIn ? ui.profile.loading : ui.profile.signInBtn}
            </button>
          </section>

          {onNavigate && (
            <section aria-labelledby="shortcuts-heading" className="space-y-2">
              <h2
                id="shortcuts-heading"
                className="px-2 text-[13px] font-semibold text-[var(--text-secondary)]"
              >
                {ui.nav.more}
              </h2>
              <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {shortcutItems.map(({ id, label, meta, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(id)}
                      className="ui-motion flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-[var(--bg-surface-secondary)]"
                    >
                      <span className="flex items-center gap-3 text-[16px] font-medium text-[var(--text-primary)]">
                        <Icon
                          className="h-5 w-5 shrink-0 text-[var(--accent-text)]"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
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
          <section className="flex items-center gap-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5 sm:p-6">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--separator-strong)] bg-[#0B1E5B] text-[24px] font-bold text-white">
              {user.photoURL && !avatarFailed ? (
                <img
                  src={user.photoURL}
                  alt={displayName || user.displayName || 'Avatar'}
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
                {displayName || user.displayName || 'Player'}
              </div>
              <div className="truncate text-[14px] text-[var(--text-secondary)]">
                {handle ? `@${handle.replace(/^@/, '')}` : user.email ?? ''}
              </div>
            </div>
          </section>

          {loadingProfile ? (
            <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-[15px] text-[var(--text-secondary)]">
              {ui.profile.loading}
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-2">
                <h2 className="px-2 text-[13px] font-semibold text-[var(--text-secondary)]">
                  {ui.profile.publicTitle}
                </h2>
                <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-displayName"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {ui.profile.fields.displayName}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-displayName"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[15px] text-[var(--text-primary)]"
                      />
                      {fieldErrors.displayName && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.displayName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-handle"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {ui.profile.fields.handle}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-handle"
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[15px] text-[var(--text-primary)]"
                      />
                      {fieldErrors.handle && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.handle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-skill"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {ui.profile.fields.skillLevel}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <select
                        id="profile-skill"
                        value={skillLevel}
                        onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[15px] text-[var(--text-primary)]"
                      >
                        {Object.entries(authText.skillLevels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-role"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {ui.profile.fields.preferredRole}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <select
                        id="profile-role"
                        value={preferredRole}
                        onChange={(e) => setPreferredRole(e.target.value as PreferredRole)}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[15px] text-[var(--text-primary)]"
                      >
                        {Object.entries(authText.preferredRoles).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                    <label
                      htmlFor="profile-games"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4"
                    >
                      {ui.profile.fields.gameAccounts}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <input
                        id="profile-games"
                        type="text"
                        value={rawGameAccounts}
                        onChange={(e) => setRawGameAccounts(e.target.value)}
                        placeholder={ui.profile.fields.gameAccountsPlaceholder}
                        className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                      />
                      {fieldErrors.gameAccounts && (
                        <p className="mt-1 text-[13px] text-[var(--danger)]">
                          {fieldErrors.gameAccounts}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 sm:grid sm:grid-cols-12 sm:items-start sm:gap-4">
                    <label
                      htmlFor="profile-bio"
                      className="block text-[14px] font-medium text-[var(--text-primary)] sm:col-span-4 sm:pt-2.5"
                    >
                      {ui.profile.fields.bio}
                    </label>
                    <div className="mt-1 sm:col-span-8 sm:mt-0">
                      <textarea
                        id="profile-bio"
                        rows={3}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder={ui.profile.fields.bioPlaceholder}
                        className="w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 py-3 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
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
                  className="flex items-center gap-2 rounded-[14px] border border-[var(--danger)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[14px] text-[var(--danger)]"
                >
                  <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{profileError}</span>
                </p>
              )}

              {savedMessage && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-[14px] border border-[var(--success)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[14px] font-medium text-[var(--success)]"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{savedMessage}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={saving || !publicProfile}
                className="ui-motion inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[var(--accent)] px-8 text-[16px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:w-auto sm:min-w-[180px]"
              >
                {saving ? ui.profile.saving : ui.profile.saveBtn}
              </button>
            </form>
          )}

          <section className="space-y-2">
            <h2 className="flex items-center gap-1.5 px-2 text-[13px] font-semibold text-[var(--text-secondary)]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{ui.profile.privateTitle}</span>
            </h2>
            <dl className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
              <div className="flex min-h-[52px] flex-col justify-center px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="text-[14px] font-medium text-[var(--text-primary)]">
                  {ui.profile.fields.email}
                </dt>
                <dd className="truncate text-[14px] text-[var(--text-secondary)]">
                  {privateProfile?.email ?? user.email ?? '–'}
                </dd>
              </div>
              <div className="flex min-h-[52px] flex-col justify-center px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="text-[14px] font-medium text-[var(--text-primary)]">
                  {ui.profile.fields.timezone}
                </dt>
                <dd className="text-[14px] text-[var(--text-secondary)] tabular-nums">
                  {privateProfile?.timezone ?? 'UTC'}
                </dd>
              </div>
            </dl>
            <p className="px-2 text-[12px] text-[var(--text-secondary)]">
              {ui.profile.privateNotice}
            </p>
          </section>

          {onNavigate && (
            <section className="space-y-2">
              <h2 className="px-2 text-[13px] font-semibold text-[var(--text-secondary)]">
                {ui.nav.more}
              </h2>
              <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {shortcutItems.map(({ id, label, meta, Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(id)}
                      className="ui-motion flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-[var(--bg-surface-secondary)]"
                    >
                      <span className="flex items-center gap-3 text-[16px] font-medium text-[var(--text-primary)]">
                        <Icon
                          className="h-5 w-5 shrink-0 text-[var(--accent-text)]"
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                        {meta && <span className="hidden sm:inline">{meta}</span>}
                        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={handleSignOut}
              className="ui-motion flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-[16px] font-semibold text-[var(--danger)] hover:bg-[var(--bg-surface-secondary)]"
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{ui.profile.signOutBtn}</span>
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
