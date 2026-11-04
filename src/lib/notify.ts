/**
 * Notifications — the one thing this app says on the phone's shade: a budget
 * nearing or passing its limit (`hooks/useBudgetAlerts.ts`).
 *
 * ── ONE CHANNEL ───────────────────────────────────────────────────────────
 *
 * On Android 8+ every notification goes through a channel, and a channel is
 * what the phone's notification settings list under the app — so there is
 * exactly one, `reminders`, with a description that says what arrives on it.
 * It is `DEFAULT` importance and carries NO custom sound: it uses whatever the
 * phone's own notification tone is, which is what somebody's muscle memory
 * already reads as "something wants me later".
 *
 * Its id is the one Momentum gave its reminder channel (`reminders-v3`), so an
 * install that already has it keeps the user's tuning of it. A channel's sound
 * and importance are FROZEN once Android has seen it; its name and description
 * are not, which is why `ensureChannels` rewrites them when the language
 * changes.
 *
 * Everything here can fail and none of it may throw: no permission, or no
 * module in this build, leaves the app working exactly as it does without
 * alerts — the budget screen says what the alert would have said.
 */

import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { t, type Language } from './i18n';

const CHANNEL_REMINDER = 'reminders-v3';

/** Channels from earlier versions, deleted so the system UI stays honest. */
const RETIRED_CHANNELS = [
  'timers',
  'timer-go-v1',
  'timer-getset-v1',
  'timer-go-v2',
  'timer-getset-v2',
  'reminders-v2',
];

/**
 * The channel as it was last written, and the language it was written in.
 *
 * A PROMISE rather than a flag, so a caller that arrives while the write is
 * still in flight awaits the same write rather than posting to a channel
 * Android has not created yet — a notification posted to a channel that does
 * not exist is DROPPED on Android 8+, silently.
 */
let channels: { lang: Language; ready: Promise<boolean> } | null = null;

async function writeChannels(lang: Language): Promise<boolean> {
  try {
    for (const id of RETIRED_CHANNELS) {
      await Notifications.deleteNotificationChannelAsync(id).catch(() => {});
    }
    await Notifications.setNotificationChannelAsync(CHANNEL_REMINDER, {
      name: t('Reminders', lang),
      description: t('A budget nearing or passing its limit.', lang),
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 200],
      enableVibrate: true,
      bypassDnd: false,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Create the channel, or rename it into `lang`. Cheap to call again: a call in
 * the language it was last written in awaits that write and returns.
 */
export async function ensureChannels(lang?: Language): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (channels && (lang === undefined || lang === channels.lang)) {
    if (await channels.ready) return;
  }
  const target = lang ?? channels?.lang ?? 'en';
  const ready = writeChannels(target);
  channels = { lang: target, ready };
  if (!(await ready) && channels?.ready === ready) channels = null; // let a later call try again
}

/** Whether the app may post at all right now. Never asks. */
export async function notificationsGranted(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    return current.granted === true;
  } catch {
    return false;
  }
}

/** Ask for permission. Silent on refusal — the app works fine without it. */
export async function requestNotificationPermission(): Promise<void> {
  await ensureNotificationPermission();
}

/**
 * Ask, and say how it went: `blocked` is the answer the system will not let the
 * app ask again, which only the phone's own settings can undo.
 */
export async function ensureNotificationPermission(): Promise<'granted' | 'denied' | 'blocked'> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (current.canAskAgain === false) return 'blocked';
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.granted) return 'granted';
    return asked.canAskAgain === false ? 'blocked' : 'denied';
  } catch {
    return 'denied';
  }
}

/** The app's own page in the phone's Settings, where a blocked permission lives. */
export async function openNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // No settings app to open. Nothing else can grant it.
  }
}

/** `data.kind` on a budget alert (M1). */
export const BUDGET_KIND = 'budget';

/**
 * A budget crossed 80% or 100% — said NOW, once (`lib/budgets.ts` decides when).
 *
 * Presented immediately rather than scheduled: the crossing happens at a save,
 * so the moment is already here. Never asks for the permission (the budget's
 * switch did that when it was turned on) and never throws.
 */
export async function presentBudgetAlert(
  title: string,
  body: string,
  lang: Language = 'en',
): Promise<void> {
  try {
    if (!(await notificationsGranted())) return;
    await ensureChannels(lang);
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { kind: BUDGET_KIND },
        ...(Platform.OS === 'android' ? { channelId: CHANNEL_REMINDER } : {}),
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_REMINDER } : null,
    });
  } catch {
    // No permission, or no module in this build: the budget screen still says it.
  }
}
