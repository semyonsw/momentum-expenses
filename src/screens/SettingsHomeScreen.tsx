/**
 * SettingsHomeScreen — the look, the money's defaults, the assistant, and the
 * one file that holds everything (3.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ Settings                                     │
 *   │ Appearance                                   │
 *   │ ┌──────────────────────────────────────────┐ │
 *   │ │ ▓▓▓▓▓▓▓▓ Fintech Lime ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │ │  ← the live gradient
 *   │ │  ◉✓    ◉     ◉     ◉                     │ │  ← 4 × 2 presets
 *   │ │  ◉     ◉     ◉     ◉                     │ │
 *   │ │ ●●● Custom colours                     › │ │
 *   │ └──────────────────────────────────────────┘ │
 *   │ General                                      │
 *   │   Currency · Opens on · AI coach · Achievements
 *   │ Backup                                       │
 *   │   Last backup / 2 hours ago                  │
 *   │   (          Back up now          )          │  ← the screen's one primary
 *   │   Auto-backup  · Restore · CSV · Folder      │
 *   │ Reset settings                               │
 *   └──────────────────────────────────────────────┘
 *
 * ── ROWS WITH VALUES, NOT ROWS WITH SENTENCES ─────────────────────────────
 *
 * 3.0 put a kicker over every row and a sentence under it, and three paragraphs
 * of how-it-works under the cards. 3.1 is a settings list: each row says its
 * CURRENT VALUE on the right (`Currency · AMD`), and the words for those values
 * are `lib/settingsHome.ts`. What a row is for is what its name says; what used
 * to be explained here is in the confirm sheets, where it is read at the moment
 * it matters.
 *
 * ── APPEARANCE FIRST, AND WHY ─────────────────────────────────────────────
 *
 * The theme is the one setting that changes every screen at once, and the only
 * one whose effect can be SEEN from here — so it leads, as a preview of itself.
 * A preset is one tap on its swatch; the chosen one is ticked AND ringed, so the
 * state does not rest on colour. `Custom colours` is a row that opens a sheet of
 * its three colours, each opening `ColorPickerSheet`, which writes nothing until
 * `Apply`: a theme change remounts the whole app, and a picker that wrote per
 * tap would close itself under the thumb.
 *
 * ── ONE PRIMARY: BACK UP NOW ──────────────────────────────────────────────
 *
 * 3.0 had `Export everything` in the list AND a ghost floating `Back up now`
 * that did the same write. Now it is one full-width button inside the backup
 * card, under the age of the last copy — the question and its answer together.
 * The floating slot is gone from this screen. The rest of the card is rows:
 * the automatic switch, `Restore from a file` (read, then a danger confirm that
 * says what is in the file and what goes), `Export CSV` (a way to READ the log
 * elsewhere, never a backup — so it has its own sheet that says so), and
 * `Choose backup folder`, which 3.0 only offered as a side effect of the others.
 *
 * The automatic backup stays above the import and export, because it is the
 * thing that makes remembering to export optional (`lib/backup.ts`).
 *
 * ── ONE SWITCH FOR THE GAME LAYER ─────────────────────────────────────────
 *
 * `Achievements` is one switch, off by default (`lib/engagement.ts`). While it is
 * on, its level and badge rows appear under it in the same card.
 *
 * `Reset settings` is last, in coral, and asks first. It resets preferences and
 * touches nothing logged (`settingsStore.resetToDefaults`).
 */

import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';

import { AiOrb } from '../components/AiOrb';
import { ColorPickerSheet } from '../components/ColorPickerSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/Icon';
import { LevelSheet } from '../components/LevelSheet';
import { Pressable } from '../components/Pressable';
import { SectionTopBar } from '../components/SectionTopBar';
import { Sheet, SheetCancel } from '../components/Sheet';
import { SuccessPopup } from '../components/SuccessPopup';
import { DangerTextButton, PrimaryButton } from '../components/buttons';
import { Lamps, useBarInsets } from '../components/glass';
import { pressedStyle } from '../components/motion';
import { Toggle } from '../components/primitives';
import { Card, ListRow, SectionHeading } from '../components/ui';
import { useBadges, useLevel } from '../hooks/useEngagement';
import { useLanguage, useT } from '../hooks/useT';
import { describeGallery } from '../lib/achievements';
import { describeBackupAge, failureNeedsFolder } from '../lib/autoBackup';
import { describeCounts, parseBackup, type BackupCounts, type BackupEnvelope } from '../lib/backup';
import {
  describeError,
  folderLabel,
  pickFolder,
  pickJsonFile,
  readTextFile,
  saveCsvFile,
} from '../lib/backupFile';
import { csvBaseName } from '../lib/csv';
import { engagementOn, engagementView } from '../lib/engagement';
import { commit, tap } from '../lib/feedback';
import { formatValue } from '../lib/money';
import { describeAiStatus, describeAutoBackup, describeOpensOn, rowsOf } from '../lib/settingsHome';
import { THEME_PRESETS, deriveTheme, themeName, type ThemePreset } from '../lib/theme';
import { describeNextLevel } from '../lib/xp';
import { requestBackup, runBackupNow, type BackupRun } from '../hooks/useAutoBackup';
import { useAi } from '../state/aiStore';
import { applyBackup, exportCsvText, restorableCounts } from '../state/dataTransfer';
import { useSettings } from '../state/settingsStore';
import { fonts, gradientBar, gutter, palette, radius, soft } from '../theme/tokens';

/** A file that has been read and understood, waiting for a yes. */
interface PendingImport {
  file: string;
  envelope: BackupEnvelope;
  counts: BackupCounts;
}

/** The one line under the backup card. `quiet` is "nothing happened", not an alarm. */
interface Status {
  tone: 'ok' | 'quiet';
  text: string;
}

/**
 * What is on this phone right now, counted the same way a file is — what went
 * into a backup, and what a restore would replace.
 *
 * Read at the moment it is needed rather than subscribed to: it is only ever used
 * inside a sentence about something the user just did, and a count that re-rendered
 * this screen on every amount would be a subscription bought for nothing.
 */
function onThisPhone(): BackupCounts {
  return restorableCounts();
}

interface SettingsHomeScreenProps {
  /** `Finance settings` — the currency, the defaults the section opens on. */
  onOpenMoneySettings: () => void;
  /** `AI coach` — the key, the model, the test. */
  onOpenAiSettings: () => void;
  /** E1: the badge gallery. Only reachable while the Wave 3 switch is on. */
  onOpenAchievements: () => void;
}

export function SettingsHomeScreen({
  onOpenMoneySettings,
  onOpenAiSettings,
  onOpenAchievements,
}: SettingsHomeScreenProps) {
  const settings = useSettings();
  const t = useT();
  const language = useLanguage();
  const bars = useBarInsets();

  const [status, setStatus] = useState<Status | null>(null);
  /**
   * The same news as `status`, in the middle of the screen for three seconds.
   * The status line sits at the foot of the scroll, under the reset box, and an
   * export that landed while the button's owner was looking at the top of the
   * screen was an export they did again. See `components/SuccessPopup.tsx`.
   */
  const [popup, setPopup] = useState<{ title: string; detail: string } | null>(null);
  const succeed = (title: string, text: string) => {
    setStatus({ tone: 'ok', text });
    setPopup({ title, detail: text });
  };
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  /* The level sheet: a row of the card its switch is on. */
  const [levelOpen, setLevelOpen] = useState(false);
  const level = useLevel();
  /** Which of Custom's three dots has its picker open. */
  const [picking, setPicking] = useState<0 | 1 | 2 | null>(null);
  /** The spreadsheet export's sheet. */
  const [choosingCsv, setChoosingCsv] = useState(false);
  /** A picker is open or a file is being read. Stops a second tap racing it. */
  const [busy, setBusy] = useState(false);
  /** The custom colours' sheet: the three colours, and `Use custom colours`. */
  const [customOpen, setCustomOpen] = useState(false);

  /**
   * EXPORT and `Back up now` — the same write, into the folder granted ONCE.
   *
   * Both used to be different: the export opened the folder picker on every tap
   * and wrote a new timestamped file each time. Now there is one backup file
   * (`momentum-expenses-backup-<day>.json`, `lib/autoBackup.ts`) and one place it goes, so
   * both buttons write that file straight away through `runBackupNow`, the path
   * the automatic backup uses.
   *
   * THE PICKER OPENS ONLY WHEN IT CAN FIX SOMETHING: no folder has been granted
   * yet, or Android says the grant is gone (`failureNeedsFolder`). A launch still
   * loading its data is not fixed by a folder, and asking for one the app already has is the app not paying
   * attention. A folder picked here becomes the automatic backup's folder; the
   * switch is left as the user set it.
   */
  const saveBackup = async (successTitle: string) => {
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      let result: BackupRun = await runBackupNow(true);
      let adopted = false;
      if (!result.ok && failureNeedsFolder(result.reason)) {
        const picked = await pickFolder();
        if (!picked) {
          setStatus({
            tone: 'quiet',
            text:
              result.reason === 'access'
                ? t('Could not write to that folder. Pick it again to re-grant access.')
                : t('No folder picked, so nothing was saved.'),
          });
          return;
        }
        adopted = useSettings.getState().autoBackupFolderUri == null;
        useSettings.getState().setAutoBackupFolder(picked);
        result = await runBackupNow(true);
      }
      if (!result.ok) {
        setStatus({ tone: 'quiet', text: describeFailure(result) });
        return;
      }
      commit();
      const automatic = adopted && useSettings.getState().autoBackupEnabled;
      succeed(
        successTitle,
        `${t('Backed up {name} to {folder} — {counts}.', {
          name: result.name,
          folder: folderLabel(result.folderUri, language),
          counts: describeCounts(onThisPhone(), language),
        })}${automatic ? ` ${t('Automatic backups will go to that folder from now on.')}` : ''}`,
      );
    } finally {
      setBusy(false);
    }
  };

  /** A failed run, as the one sentence that says what would fix it. */
  const describeFailure = (result: Extract<BackupRun, { ok: false }>): string => {
    switch (result.reason) {
      case 'not-ready':
        return t('Your data is still loading. Try again in a moment.');
      case 'access':
        return t('Could not write to that folder. Pick it again to re-grant access.');
      case 'no-folder':
        return t('No folder picked, so nothing was saved.');
      default:
        return describeError(result.error, language);
    }
  };

  /**
   * The switch. Turned ON with no folder, it asks for one right then — the single
   * moment the app asks for access, so turning it on is never a promise with
   * nowhere to keep it. Turned on with a folder, it writes soon, so the file
   * exists from that moment rather than from the next change.
   */
  const setAutomatic = async (next: boolean) => {
    tap();
    settings.setAutoBackupEnabled(next);
    if (!next) return;
    if (useSettings.getState().autoBackupFolderUri) {
      requestBackup();
      return;
    }
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const picked = await pickFolder();
      if (!picked) {
        setStatus({ tone: 'quiet', text: t('No folder picked, so nothing was saved.') });
        return;
      }
      useSettings.getState().setAutoBackupFolder(picked);
      requestBackup();
    } finally {
      setBusy(false);
    }
  };

  /**
   * A SPREADSHEET — the amounts as CSV (`lib/csv.ts`), through the folder picker.
   *
   * Not a backup, so none of the backup's bookkeeping: the picker every time
   * rather than the granted folder, no replacing earlier files, no `lastBackupAt`, no adopting the folder for automatic copies. Saying
   * "backed up" over a file that cannot be restored would be the one lie this
   * screen must not tell.
   */
  const exportCsv = async () => {
    setChoosingCsv(false);
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      const outcome = await saveCsvFile(csvBaseName(), exportCsvText(), language);
      if (!outcome.saved) {
        setStatus({ tone: 'quiet', text: t('No folder picked, so nothing was saved.') });
        return;
      }
      commit();
      succeed(
        t('Export successful'),
        t('Saved {name} to {where}.', { name: outcome.name, where: outcome.where }),
      );
    } catch (error) {
      setStatus({ tone: 'quiet', text: describeError(error, language) });
    } finally {
      setBusy(false);
    }
  };

  /**
   * IMPORT — the phone's own file browser, then a question.
   *
   * Reading the file and APPLYING it are deliberately two steps: this is the only
   * irreversible action in the app that isn't a delete, so the sheet gets to state
   * what is in the file and what is on the phone before anything is replaced.
   */
  const importEverything = async () => {
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      const file = await pickJsonFile();
      if (!file) {
        setStatus({ tone: 'quiet', text: t('No file picked.') });
        return;
      }
      const result = parseBackup(await readTextFile(file.uri), language);
      if (!result.ok) {
        setStatus({ tone: 'quiet', text: `${file.name}: ${result.error}` });
        return;
      }
      setPending({ file: file.name, envelope: result.envelope, counts: result.counts });
    } catch (error) {
      setStatus({ tone: 'quiet', text: describeError(error, language) });
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    let applied: ReturnType<typeof applyBackup>;
    try {
      applied = applyBackup(pending.envelope);
    } catch (error) {
      // A throw out of a press handler is a crash in a release build; this says
      // what went wrong instead, and the log step runs first so nothing changed.
      setPending(null);
      setStatus({ tone: 'quiet', text: describeError(error, language) });
      return;
    }
    commit();
    setPending(null);
    succeed(
      t('Import successful'),
      // What LANDED, not what the file claimed: rows that fail validation are
      // dropped on the way in, and a restore that reports the file's own numbers
      // is how someone learns not to trust the feature.
      applied.settingsApplied
        ? t('Restored {counts}, and your settings.', { counts: describeCounts(applied, language) })
        : t('Restored {counts}.', { counts: describeCounts(applied, language) }),
    );
  };

  /**
   * `Choose backup folder` — the grant on its own, for someone who wants the
   * copies somewhere else. 3.0 only asked for a folder as a side effect of a
   * backup that had nowhere to go. A new folder takes over from the old one; if
   * the automatic backup is on, it writes there soon.
   */
  const chooseFolder = async () => {
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      const picked = await pickFolder();
      if (!picked) {
        setStatus({ tone: 'quiet', text: t('No folder picked.') });
        return;
      }
      useSettings.getState().setAutoBackupFolder(picked);
      if (useSettings.getState().autoBackupEnabled) requestBackup();
      setStatus({
        tone: 'ok',
        text: t('Backups will go to {folder}.', { folder: folderLabel(picked, language) }),
      });
    } finally {
      setBusy(false);
    }
  };

  const asking = pending != null || confirmingReset || picking != null || choosingCsv || customOpen;
  const folder =
    settings.autoBackupFolderUri == null
      ? null
      : folderLabel(settings.autoBackupFolderUri, language);

  return (
    <View className="flex-1 bg-bg">
      <Lamps section="Settings" />
      <View className="flex-1" style={asking ? { opacity: 0.28 } : undefined}>
        <StatusBar style="light" />
        <SectionTopBar title={t('Settings')} />

        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            paddingTop: bars.top + 8,
            // Clears the 76 dp nav bar and the toast slot above it.
            paddingBottom: bars.bottom,
            paddingHorizontal: gutter,
          }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!asking}
        >
          {/* APPEARANCE — see the file header for why it leads. */}
          <SectionHeading title={t('Appearance')} />
          <Card padding={14} style={{ gap: 12 }}>
            <ThemePreview name={t(themeName(settings.themeId))} />
            <View accessibilityRole="radiogroup" accessibilityLabel={t('Theme')} style={{ gap: 6 }}>
              {rowsOf(THEME_PRESETS, 4).map((row) => (
                <View key={row[0].id} style={{ flexDirection: 'row', gap: 6 }}>
                  {row.map((preset) => (
                    <PresetSwatch
                      key={preset.id}
                      preset={preset}
                      selected={settings.themeId === preset.id}
                      onPress={() => {
                        if (settings.themeId === preset.id) return;
                        tap();
                        settings.setTheme(preset.id);
                      }}
                    />
                  ))}
                </View>
              ))}
            </View>
            <View style={{ borderTopWidth: 1, borderTopColor: palette.hairline }}>
              <ListRow
                title={t('Custom colours')}
                leading={<ColourDots colors={settings.customColors} />}
                value={settings.themeId === 'custom' ? t('In use') : undefined}
                valueTone="accent"
                divider={false}
                onPress={() => {
                  tap();
                  setCustomOpen(true);
                }}
              />
            </View>
          </Card>

          {/* GENERAL — every row says its current value. */}
          <SectionHeading title={t('General')} style={{ marginTop: 24 }} />
          <GeneralCard
            onOpenMoneySettings={onOpenMoneySettings}
            onOpenAiSettings={onOpenAiSettings}
            onOpenAchievements={onOpenAchievements}
            onOpenLevel={() => setLevelOpen(true)}
          />

          {/* BACKUP — the age of the last copy, the button that makes a new one,
              and the rows that manage where and how. */}
          <SectionHeading title={t('Backup')} style={{ marginTop: 24 }} />
          <Card padding={14} style={{ paddingBottom: 0 }}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: palette.inkMuted,
              }}
            >
              {t('Last backup')}
            </Text>
            {/* A phrase rather than a date: "is it recent enough" is the one
                question this answers, and "Never" and "Today" are answers too. */}
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              style={{
                fontFamily: fonts.numBold,
                fontSize: 22,
                lineHeight: 26,
                color: palette.ink,
                fontVariant: ['tabular-nums'],
              }}
            >
              {describeBackupAge(settings.lastBackupAt, undefined, language)}
            </Text>
            <View style={{ marginTop: 12, marginBottom: 8 }}>
              <PrimaryButton
                label={t('Back up now')}
                accessibilityHint={
                  folder == null ? t('Asks for a folder first') : t('Saves to {folder}', { folder })
                }
                disabled={busy}
                onPress={() => void saveBackup(t('Backup saved'))}
              />
            </View>
            <ListRow
              title={t('Auto-backup')}
              subtitle={describeAutoBackup(settings.autoBackupEnabled, folder)}
              right={
                <SwitchWithState
                  value={settings.autoBackupEnabled}
                  label={t('Auto-backup')}
                  onChange={(next) => void setAutomatic(next)}
                />
              }
            />
            <ListRow title={t('Restore from a file')} onPress={() => void importEverything()} />
            <ListRow
              title={t('Export CSV')}
              onPress={() => {
                tap();
                setChoosingCsv(true);
              }}
            />
            <ListRow
              title={t('Choose backup folder')}
              value={folder ?? t('None yet')}
              valueTone="muted"
              divider={false}
              onPress={() => void chooseFolder()}
            />
          </Card>

          {status ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                marginTop: 10,
                fontFamily: fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: status.tone === 'ok' ? palette.acc : palette.inkMuted,
              }}
            >
              {status.text}
            </Text>
          ) : (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                marginTop: 10,
                fontFamily: fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: palette.inkMuted,
              }}
            >
              {t('One plain JSON file with everything except the AI key.')}
            </Text>
          )}

          {/* THE FOOT OF THE SCREEN: the one action here that cannot be undone
              is the last thing on the page, and it asks in the danger sheet. */}
          <View style={{ marginTop: 20 }}>
            <DangerTextButton
              label={t('Reset settings')}
              accessibilityHint={t('Nothing you have logged is touched.')}
              onPress={() => setConfirmingReset(true)}
            />
          </View>
        </ScrollView>
      </View>

      {levelOpen && level ? (
        <LevelSheet
          progress={level.progress}
          lines={level.lines}
          onOpenBadges={() => {
            setLevelOpen(false);
            onOpenAchievements();
          }}
          onDismiss={() => setLevelOpen(false)}
        />
      ) : null}

      {pending ? (
        <ConfirmSheet
          tone="danger"
          title={t('Replace everything with this file?')}
          body={[
            t('{file} holds {counts}.', {
              file: pending.file,
              counts: describeCounts(pending.counts, language),
            }),
            t('This phone has {counts}, and all of it goes.', {
              counts: describeCounts(onThisPhone(), language),
            }),
            t('This cannot be undone.'),
          ].join(' ')}
          confirmLabel={t('Import it')}
          cancelLabel={t('Keep what I have')}
          onConfirm={confirmImport}
          onCancel={() => setPending(null)}
        />
      ) : null}

      {confirmingReset ? (
        <ConfirmSheet
          tone="danger"
          title={t('Reset every setting?')}
          body={t(
            'Every default in this app goes back to how it shipped, the currency label included. Your accounts and amounts are untouched.',
          )}
          confirmLabel={t('Reset settings')}
          cancelLabel={t('Keep mine')}
          onConfirm={() => {
            settings.resetToDefaults();
            setConfirmingReset(false);
            setStatus({ tone: 'ok', text: t('Every setting is back to its default.') });
          }}
          onCancel={() => setConfirmingReset(false)}
        />
      ) : null}

      {choosingCsv ? (
        <Sheet title={t('Export CSV')} onDismiss={() => setChoosingCsv(false)}>
          <ListRow
            title={t('Export amounts (CSV)')}
            subtitle={t('One row per amount. Not a backup: it cannot be restored.')}
            divider={false}
            onPress={() => void exportCsv()}
          />
          <SheetCancel label={t('Cancel')} onDismiss={() => setChoosingCsv(false)} />
        </Sheet>
      ) : null}

      {customOpen ? (
        <Sheet title={t('Custom colours')} onDismiss={() => setCustomOpen(false)}>
          {([0, 1, 2] as const).map((index) => (
            <ListRow
              key={index}
              title={t('Colour {n}', { n: index + 1 })}
              leading={<Swatch color={settings.customColors[index]} />}
              value={settings.customColors[index].toUpperCase()}
              valueTone="muted"
              divider={index < 2}
              accessibilityHint={t('Opens the colour picker')}
              onPress={() => {
                tap();
                setCustomOpen(false);
                setPicking(index);
              }}
            />
          ))}
          <View style={{ marginTop: 16 }}>
            {settings.themeId === 'custom' ? (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{
                  fontFamily: fonts.ui,
                  fontSize: 13,
                  lineHeight: 18,
                  color: palette.inkMuted,
                  marginBottom: 4,
                }}
              >
                {t('These colours are in use.')}
              </Text>
            ) : (
              <PrimaryButton
                label={t('Use custom colours')}
                onPress={() => {
                  tap();
                  settings.setTheme('custom');
                  setCustomOpen(false);
                }}
              />
            )}
            <SheetCancel label={t('Close')} onDismiss={() => setCustomOpen(false)} />
          </View>
        </Sheet>
      ) : null}

      {picking != null ? (
        <ColorPickerSheet
          index={picking}
          colors={settings.customColors}
          onDismiss={() => setPicking(null)}
          onDone={(hex) => {
            const index = picking;
            setPicking(null);
            // The one write, and it remounts the app: see `ColorPickerSheet`.
            useSettings.getState().setCustomColor(index, hex);
          }}
        />
      ) : null}

      {popup ? (
        <SuccessPopup title={popup.title} detail={popup.detail} onDone={() => setPopup(null)} />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Appearance                                                          */
/* ------------------------------------------------------------------ */

/** The live theme as a strip: the 90° gradient with its name on it. */
function ThemePreview({ name }: { name: string }) {
  return (
    <View
      accessibilityLabel={name}
      style={{ height: 36, borderRadius: radius.inner, overflow: 'hidden' }}
    >
      <LinearGradient
        {...gradientBar()}
        style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 12 }}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}
          style={{
            fontFamily: fonts.uiSemibold,
            fontSize: 13,
            lineHeight: 18,
            color: palette.onAcc,
          }}
        >
          {name}
        </Text>
      </LinearGradient>
    </View>
  );
}

/** How far the selection ring stands off the swatch: page colour, then ink. */
const RING_GAP = 2;
const RING = 2;
const SWATCH = 28;

/**
 * One preset: its own gradient in a circle (not the live theme's — that is the
 * point of a swatch) and its name under it. Selected is a tick on the swatch
 * AND a ring round it AND the name in ink at semibold — three cues, so no theme
 * can make the choice invisible.
 */
function PresetSwatch({
  preset,
  selected,
  onPress,
}: {
  preset: ThemePreset;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const name = t(preset.name);
  const outer = SWATCH + (RING_GAP + RING) * 2;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={name}
      style={(state) => [
        pressedStyle(state),
        { flex: 1, minWidth: 0, minHeight: 64, alignItems: 'center', gap: 4, paddingTop: 2 },
      ]}
    >
      <View
        style={{
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          borderWidth: RING,
          borderColor: selected ? palette.ink : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <LinearGradient
          colors={[...preset.colors]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: SWATCH,
            height: SWATCH,
            borderRadius: SWATCH / 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? (
            <Icon name="check" size={16} color={deriveTheme(preset.colors).onAcc} />
          ) : null}
        </LinearGradient>
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={2}
        style={{
          fontFamily: selected ? fonts.uiSemibold : fonts.uiMedium,
          fontSize: 12.5,
          lineHeight: 14,
          textAlign: 'center',
          color: selected ? palette.ink : palette.inkMuted,
        }}
      >
        {name}
      </Text>
    </Pressable>
  );
}

/** Custom's three colours as overlapping dots — the row's leading mark. */
function ColourDots({ colors }: { colors: readonly [string, string, string] }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width: 40, flexDirection: 'row', alignItems: 'center' }}
    >
      {colors.map((color, index) => (
        <View
          key={index}
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            marginLeft: index === 0 ? 0 : -4,
            backgroundColor: color,
            borderWidth: 1,
            borderColor: palette.bg,
          }}
        />
      ))}
    </View>
  );
}

/** One colour in a 40 dp tile — the custom sheet's leading mark. */
function Swatch({ color }: { color: string }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.inner,
        backgroundColor: color,
        borderWidth: 1,
        borderColor: soft.outline,
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* General                                                             */
/* ------------------------------------------------------------------ */

/**
 * `On` / `Off` in words beside the switch: the switch's position is a shape, the
 * word is the state, and on a theme whose c1 is close to the off wash the shape
 * alone was hard to read.
 */
function SwitchWithState({
  value,
  label,
  onChange,
}: {
  value: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text
        maxFontSizeMultiplier={1.3}
        importantForAccessibility="no"
        style={{
          fontFamily: value ? fonts.uiSemibold : fonts.ui,
          fontSize: 14,
          lineHeight: 18,
          color: value ? palette.acc : palette.inkMuted,
        }}
      >
        {value ? t('On') : t('Off')}
      </Text>
      <Toggle value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/**
 * The four general rows, and the game layer's two doors while its switch is
 * on. The level and badge counts are worked out only then (`useLevel`,
 * `useBadges` compute nothing with the switch off).
 */
function GeneralCard({
  onOpenMoneySettings,
  onOpenAiSettings,
  onOpenAchievements,
  onOpenLevel,
}: {
  onOpenMoneySettings: () => void;
  onOpenAiSettings: () => void;
  onOpenAchievements: () => void;
  onOpenLevel: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const currency = useSettings((s) => s.currencyCode);
  const interval = useSettings((s) => s.moneyDefaultInterval);
  const direction = useSettings((s) => s.moneyDefaultDirection);
  const on = useSettings((s) => engagementOn(s));
  const setEngagement = useSettings((s) => s.setEngagement);
  const aiStatus = describeAiStatus(useAi((s) => s.status));
  const view = engagementView(on);
  const badges = useBadges();
  const level = useLevel();
  const showLevel = view.level && level != null;
  return (
    <Card padding={14} style={{ paddingVertical: 2 }}>
      <ListRow title={t('Currency')} icon="wallet" value={currency} onPress={onOpenMoneySettings} />
      <ListRow
        title={t('Opens on')}
        icon="calendar"
        value={describeOpensOn(interval, direction)}
        valueTone="muted"
        onPress={onOpenMoneySettings}
      />
      {/* The AI's own mark, never the theme's — see `AiOrb`. */}
      <ListRow
        title={t('AI coach')}
        leading={<AiOrb size={40} glyph={18} />}
        value={aiStatus.text}
        valueTone={aiStatus.tone}
        onPress={onOpenAiSettings}
      />
      <ListRow
        title={t('Achievements')}
        icon="flame"
        divider={showLevel || view.badges}
        right={<SwitchWithState value={on} label={t('Achievements')} onChange={setEngagement} />}
      />
      {showLevel && level ? (
        <ListRow
          title={t('Level {n}', { n: level.progress.level })}
          subtitle={`${formatValue(level.progress.xp)} ${describeNextLevel(level.progress, lang)}`}
          divider={view.badges}
          onPress={onOpenLevel}
        />
      ) : null}
      {view.badges ? (
        <ListRow
          title={t('Badges')}
          subtitle={describeGallery(badges, lang)}
          divider={false}
          onPress={onOpenAchievements}
        />
      ) : null}
    </Card>
  );
}
