import { useState, type FormEvent } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { GAMES_CATALOG } from '../data/gamesCatalog';
import {
  DEFAULT_BR_KILL_POINTS,
  DEFAULT_BR_PLACEMENT_POINTS,
  type RecurrenceFrequency,
} from '../domain/formats';
import type { SpaceDoc, TournamentFormat, TournamentVisibility } from '../domain/types';
import {
  getDefaultLocalStartValue,
  validateTournamentInput,
} from '../domain/tournamentLifecycle';
import { createTournament } from '../firebase/arenaService';
import { formatsText } from '../i18n/formats';
import { tournamentsText } from '../i18n/tournaments';

interface CreateTournamentModalProps {
  ownerId: string;
  spaces: SpaceDoc[];
  defaultSpaceId?: string;
  onClose: () => void;
  onCreated: (tournamentId: string) => void;
  onNeedSpace: () => void;
}

export function CreateTournamentModal({
  ownerId,
  spaces,
  defaultSpaceId,
  onClose,
  onCreated,
  onNeedSpace,
}: CreateTournamentModalProps) {
  const [spaceId, setSpaceId] = useState(defaultSpaceId || spaces[0]?.id || '');
  const [gameId, setGameId] = useState(GAMES_CATALOG[0].id);
  const [name, setName] = useState('');
  const [teamSize, setTeamSize] = useState(1);
  const [startsAtLocal, setStartsAtLocal] = useState(getDefaultLocalStartValue);

  // Réglages avancés repliés
  const [format, setFormat] = useState<TournamentFormat>('single_elim');
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('none');
  const [playoffStageEnabled, setPlayoffStageEnabled] = useState(false);
  const [qualifyCount, setQualifyCount] = useState(4);
  const [brKillPoints, setBrKillPoints] = useState(DEFAULT_BR_KILL_POINTS);
  const [brPlacementInput, setBrPlacementInput] = useState(
    DEFAULT_BR_PLACEMENT_POINTS.join(', '),
  );
  const [hasThirdPlace, setHasThirdPlace] = useState(false);
  const [minParticipants, setMinParticipants] = useState(2);
  const [maxParticipants, setMaxParticipants] = useState(16);
  const [allowSubstitutes, setAllowSubstitutes] = useState(false);
  const [allowCoaches, setAllowCoaches] = useState(false);
  const [captainConfirms, setCaptainConfirms] = useState(true);
  const [publicChat, setPublicChat] = useState(true);
  const [visibility, setVisibility] = useState<TournamentVisibility>('public');
  const [prizeText, setPrizeText] = useState('');
  const [autoRun, setAutoRun] = useState(false);
  const [autoStartMatches, setAutoStartMatches] = useState(false);
  const [checkInMinutesBefore, setCheckInMinutesBefore] = useState(30);
  const [lobbyTimeoutMinutes, setLobbyTimeoutMinutes] = useState(10);
  const [gameTimeoutMinutes, setGameTimeoutMinutes] = useState(10);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    if (!spaceId) {
      setSubmitError(tournamentsText.wizard.noSpaceNotice);
      return;
    }

    const validation = validateTournamentInput({
      name,
      gameId,
      teamSize,
      startsAtLocal,
      minParticipants,
      maxParticipants,
      prizeText,
      checkInMinutesBefore,
      lobbyTimeoutMinutes,
      gameTimeoutMinutes,
    });

    if (!validation.valid || !validation.startsAtUtc) {
      setErrors(validation.errors as Record<string, string>);
      return;
    }

    const supportsPlayoffs = format !== 'single_elim' && format !== 'double_elim';
    let parsedPlacementPoints: number[] = [...DEFAULT_BR_PLACEMENT_POINTS];
    if (format === 'battle_royale') {
      const nums = brPlacementInput
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0);
      if (nums.length === 0) {
        setErrors({ brScoring: 'Indiquez au moins une valeur entière de points par rang.' });
        return;
      }
      if (!Number.isInteger(brKillPoints) || brKillPoints < 0) {
        setErrors({ brScoring: 'Les points par élimination doivent être un entier positif ou nul.' });
        return;
      }
      parsedPlacementPoints = nums;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const id = await createTournament({
        spaceId,
        gameId,
        ownerId,
        name,
        teamSize,
        startsAtUtc: validation.startsAtUtc,
        minParticipants,
        maxParticipants,
        hasThirdPlace,
        allowSubstitutes,
        allowCoaches,
        captainConfirms,
        publicChat,
        visibility,
        prizeText,
        checkInMinutesBefore,
        lobbyTimeoutMinutes,
        gameTimeoutMinutes,
        autoRun,
        autoStartMatches,
        format,
        recurrence,
        playoffStageEnabled: supportsPlayoffs ? playoffStageEnabled : false,
        qualifyCount: supportsPlayoffs && playoffStageEnabled ? Math.max(2, Math.min(64, Math.round(qualifyCount))) : undefined,
        brKillPoints: format === 'battle_royale' ? brKillPoints : undefined,
        brPlacementPoints: format === 'battle_royale' ? parsedPlacementPoints : undefined,
      });
      onCreated(id);
    } catch {
      setSubmitError('La création du tournoi a échoué. Vérifiez les champs puis réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/75 backdrop-blur-sm p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[var(--separator)] pb-4">
          <div>
            <h2 id="wizard-title" className="font-display text-3xl font-bold">
              {tournamentsText.wizard.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{tournamentsText.wizard.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tournamentsText.wizard.cancel}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border border-[var(--separator)] hover:bg-[var(--bg-surface-secondary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {spaces.length === 0 ? (
          <div className="space-y-4 py-4">
            <p className="text-sm text-[var(--text-secondary)]">{tournamentsText.wizard.noSpaceNotice}</p>
            <button
              type="button"
              onClick={onNeedSpace}
              className="min-h-[46px] bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {tournamentsText.wizard.goCreateSpace}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {spaces.length > 1 && (
              <div>
                <label htmlFor="wz-space" className="mb-1 block text-sm font-medium">
                  {tournamentsText.wizard.spaceLabel}
                </label>
                <select
                  id="wz-space"
                  value={spaceId}
                  onChange={(e) => setSpaceId(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 4 champs essentiels */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="wz-game" className="mb-1 block text-sm font-medium">
                  {tournamentsText.wizard.gameLabel}
                </label>
                <select
                  id="wz-game"
                  value={gameId}
                  onChange={(e) => setGameId(e.target.value)}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                >
                  {GAMES_CATALOG.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
                {errors.gameId && <p className="mt-1 text-xs text-[#FDA4AF]">{errors.gameId}</p>}
              </div>

              <div>
                <label htmlFor="wz-team-size" className="mb-1 block text-sm font-medium">
                  {tournamentsText.wizard.teamSizeLabel}
                </label>
                <select
                  id="wz-team-size"
                  value={teamSize}
                  onChange={(e) => setTeamSize(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                >
                  {[1, 2, 3, 4, 5].map((size) => (
                    <option key={size} value={size}>
                      {size}v{size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="wz-name" className="mb-1 block text-sm font-medium">
                {tournamentsText.wizard.nameLabel}
              </label>
              <input
                id="wz-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tournamentsText.wizard.namePlaceholder}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
              />
              {errors.name && <p className="mt-1 text-xs text-[#FDA4AF]">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="wz-date" className="mb-1 block text-sm font-medium">
                {tournamentsText.wizard.startDateLabel}
              </label>
              <input
                id="wz-date"
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
              />
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{tournamentsText.wizard.timezoneNote}</p>
              {errors.startsAtLocal && (
                <p className="mt-1 text-xs text-[#FDA4AF]">{errors.startsAtLocal}</p>
              )}
            </div>

            {/* Réglages avancés repliés */}
            <details className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)]">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
                <span>{tournamentsText.wizard.advancedToggle}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              </summary>

              <div className="space-y-4 border-t border-[var(--separator)] bg-[var(--bg-surface)] p-4 text-sm">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wz-format" className="mb-1 block font-medium">
                      {tournamentsText.wizard.formatLabel}
                    </label>
                    <select
                      id="wz-format"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                    >
                      {(Object.keys(formatsText.labels) as TournamentFormat[]).map((key) => (
                        <option key={key} value={key}>
                          {formatsText.labels[key]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wz-recurrence" className="mb-1 block font-medium">
                      {formatsText.recurrence.label}
                    </label>
                    <select
                      id="wz-recurrence"
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                    >
                      {(['none', 'hourly', 'daily', 'weekly', 'monthly'] as RecurrenceFrequency[]).map(
                        (freq) => (
                          <option key={freq} value={freq}>
                            {formatsText.recurrence[freq]}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>

                {format !== 'single_elim' && format !== 'double_elim' && (
                  <div className="space-y-3 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-3.5">
                    <label className="flex min-h-[36px] items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={playoffStageEnabled}
                        onChange={(e) => setPlayoffStageEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#2563EB]"
                      />
                      <span>{formatsText.multiStage.enableLabel}</span>
                    </label>
                    {playoffStageEnabled && (
                      <div className="max-w-[200px]">
                        <label
                          htmlFor="wz-qualify"
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          {formatsText.multiStage.qualifyCountLabel}
                        </label>
                        <input
                          id="wz-qualify"
                          type="number"
                          min={2}
                          max={64}
                          value={qualifyCount}
                          onChange={(e) => setQualifyCount(Number(e.target.value))}
                          className="min-h-[40px] w-full rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                )}

                {format === 'battle_royale' && (
                  <div className="space-y-3 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] p-3.5">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {formatsText.br.scoringTitle}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="wz-br-kill"
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          {formatsText.br.killPointsLabel}
                        </label>
                        <input
                          id="wz-br-kill"
                          type="number"
                          min={0}
                          step={1}
                          value={brKillPoints}
                          onChange={(e) => setBrKillPoints(Number(e.target.value))}
                          className="min-h-[40px] w-full rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="wz-br-placement"
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          {formatsText.br.placementPointsLabel}
                        </label>
                        <input
                          id="wz-br-placement"
                          type="text"
                          value={brPlacementInput}
                          onChange={(e) => setBrPlacementInput(e.target.value)}
                          placeholder="12, 9, 8, 7, 6, 5, 4, 3, 2, 1"
                          className="min-h-[40px] w-full rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    {errors.brScoring && (
                      <p className="text-xs text-[#FDA4AF]">{errors.brScoring}</p>
                    )}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wz-min" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      {tournamentsText.wizard.minLabel}
                    </label>
                    <input
                      id="wz-min"
                      type="number"
                      min={2}
                      max={256}
                      value={minParticipants}
                      onChange={(e) => setMinParticipants(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="wz-max" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      {tournamentsText.wizard.maxLabel}
                    </label>
                    <input
                      id="wz-max"
                      type="number"
                      min={2}
                      max={512}
                      value={maxParticipants}
                      onChange={(e) => setMaxParticipants(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>
                {errors.participants && (
                  <p className="text-xs text-[#FDA4AF]">{errors.participants}</p>
                )}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="wz-checkin" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      {tournamentsText.wizard.checkInWindowLabel}
                    </label>
                    <input
                      id="wz-checkin"
                      type="number"
                      min={0}
                      max={240}
                      value={checkInMinutesBefore}
                      onChange={(e) => setCheckInMinutesBefore(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="wz-lobby" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      {tournamentsText.wizard.lobbyTimeoutLabel}
                    </label>
                    <input
                      id="wz-lobby"
                      type="number"
                      min={1}
                      max={60}
                      value={lobbyTimeoutMinutes}
                      onChange={(e) => setLobbyTimeoutMinutes(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="wz-game-to" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      {tournamentsText.wizard.gameTimeoutLabel}
                    </label>
                    <input
                      id="wz-game-to"
                      type="number"
                      min={1}
                      max={60}
                      value={gameTimeoutMinutes}
                      onChange={(e) => setGameTimeoutMinutes(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>
                {errors.timers && <p className="text-xs text-[#FDA4AF]">{errors.timers}</p>}

                <div>
                  <label htmlFor="wz-visibility" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {tournamentsText.wizard.visibilityLabel}
                  </label>
                  <select
                    id="wz-visibility"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as TournamentVisibility)}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                  >
                    <option value="public">{tournamentsText.wizard.visibilityPublic}</option>
                    <option value="unlisted">{tournamentsText.wizard.visibilityUnlisted}</option>
                    <option value="invite_only">{tournamentsText.wizard.visibilityInvite}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="wz-prize" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {tournamentsText.wizard.prizeTextLabel}
                  </label>
                  <input
                    id="wz-prize"
                    type="text"
                    value={prizeText}
                    onChange={(e) => setPrizeText(e.target.value)}
                    placeholder={tournamentsText.wizard.prizeTextPlaceholder}
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-sm"
                  />
                  {errors.prizeText && (
                    <p className="mt-1 text-xs text-[#FDA4AF]">{errors.prizeText}</p>
                  )}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[
                    { checked: hasThirdPlace, set: setHasThirdPlace, label: tournamentsText.wizard.thirdPlaceLabel },
                    { checked: allowSubstitutes, set: setAllowSubstitutes, label: tournamentsText.wizard.subsLabel },
                    { checked: allowCoaches, set: setAllowCoaches, label: tournamentsText.wizard.coachesLabel },
                    { checked: captainConfirms, set: setCaptainConfirms, label: tournamentsText.wizard.captainConfirmsLabel },
                    { checked: publicChat, set: setPublicChat, label: tournamentsText.wizard.publicChatLabel },
                    { checked: autoRun, set: setAutoRun, label: tournamentsText.wizard.autoRunLabel },
                    { checked: autoStartMatches, set: setAutoStartMatches, label: tournamentsText.wizard.autoStartLabel },
                  ].map((opt) => (
                    <label key={opt.label} className="flex min-h-[38px] items-center gap-2.5 text-xs text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={opt.checked}
                        onChange={(e) => opt.set(e.target.checked)}
                        className="h-4 w-4 accent-[#2563EB]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </details>

            {submitError && (
              <p role="alert" className="border border-[#FB7185]/40 bg-[#FB7185]/10 px-4 py-3 text-sm text-[#FDA4AF]">
                {submitError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] border border-[var(--separator)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
              >
                {tournamentsText.wizard.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submitting ? tournamentsText.wizard.submitting : tournamentsText.wizard.submit}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
