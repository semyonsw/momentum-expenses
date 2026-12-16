/**
 * App entry — providers, the boundary, the notification handler, and the shell.
 *
 * Everything about WHICH screen is showing lives in `src/navigation/AppShell`;
 * everything about WHAT the data is lives in the stores under `src/state` (the
 * money, the settings, the assistant).
 *
 * The side effects set up here are all "make the phone able to reach the user",
 * and every one of them is allowed to fail:
 *
 *   • the notification handler, which decides what a budget alert does when it
 *     arrives with the app already on screen
 *   • the Android notification channel, without which an alert on Android 8+
 *     has no vibration and nothing the user can tune
 *   • the BUDGET ALERTS, which say when a category crosses 80% or 100% of its
 *     month. Here rather than in a screen, because an amount saved anywhere —
 *     the keypad, a confirmed recurring payment — can be the one that crosses.
 *   • the AUTOMATIC BACKUP, which rewrites the day's backup file in the folder the
 *     user granted once, two seconds after any change to the data it carries (and
 *     at once when the app goes to the background with a write still waiting).
 *     Here because it must watch the stores whichever screen is open, and silent
 *     because a backup that cannot write must not become a modal in front of
 *     somebody who opened the app to write down a coffee — the Settings hero
 *     reports the age of the last copy instead. `hooks/useAutoBackup.ts` has the
 *     rest.
 *
 * ── AND THE LAUNCH SCREEN ─────────────────────────────────────────────────
 *
 * `components/LaunchScreen.tsx`, drawn OVER everything else on a cold start: it
 * opens on the native splash's own picture — the green ✓ on the page colour — so
 * the handover from Android's splash to JS is not a cut, and it leaves once the
 * stores have really loaded (2.3 s at the least, 6 s at the most;
 * `lib/launchReady.ts`). The app renders UNDER it from the first frame, so by
 * the time it dissolves the screen behind it is already there. It is keyed to
 * this JS process, not to the app coming to the foreground: a resume never shows
 * it.
 *
 * ── AND THE TWO FACES (3.1) ───────────────────────────────────────────────
 *
 * Inter and Manrope (`theme/tokens.fonts`) are bundled and registered here with
 * `useFonts`, and the shell is not drawn until they are in — or have failed, in
 * which case it draws in the platform face rather than not at all. A screen
 * drawn before its font arrives draws once in Roboto and again in Inter, and
 * that jump is exactly what the launch screen is in front of to hide. Only the
 * weights the type scale uses are imported, each from its own subpath: the
 * packages' index pulls in all eighteen cuts, ~5 MB of APK for nothing.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { vars } from 'nativewind';

import './global.css';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { LaunchScreen } from './src/components/LaunchScreen';
import { AppShell } from './src/navigation/AppShell';
import { useSettingsHydrated } from './src/hooks/useHydrated';
import { reportRootHeight } from './src/hooks/useKeyboard';
import { useSettings } from './src/state/settingsStore';
import { rgbChannels, themeColors } from './src/lib/theme';
import { applyTheme } from './src/theme/tokens';
import { ensureChannels, requestNotificationPermission } from './src/lib/notify';
import { useAutoBackup } from './src/hooks/useAutoBackup';
import { useBudgetAlerts } from './src/hooks/useBudgetAlerts';

/*
 * A budget alert is a message the user asked for, raised by a save made in the
 * app — so it always shows, whatever is in front: banner, list entry, sound.
 *
 * Wrapped because this runs at module scope, before any boundary exists. A throw
 * here would be a crash on launch with no screen to report it on.
 */
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
} catch {
  // Alerts will be absent. Nothing on screen depends on them.
}

/**
 * Whether the launch screen has already played in this JS process. Module scope,
 * so a remount of `App` — a fast refresh, an error boundary recovering — cannot
 * replay it; only a cold start, which is a new process, can.
 */
let launchPlayed = false;

export default function App() {
  const [launching, setLaunching] = useState(() => !launchPlayed);
  useEffect(() => {
    launchPlayed = true;
  }, []);

  /*
   * Mounted here, at the top, rather than inside a screen: it watches the stores
   * for the whole session, on the days the user never opens Settings, which is
   * all of them.
   */
  useAutoBackup();

  useEffect(() => {
    void requestNotificationPermission();
    void ensureChannels();
  }, []);

  return (
    <SafeAreaProvider>
      <BudgetAlerts />
      <Themed>
        {(themeKey) => (
          <>
            {/*
              Inside the provider, outside the shell: a crash in any screen lands on a
              readable error with a way out, instead of taking the process down — see
              `ErrorBoundary`.

              KEYED ON THE THEME. Every colour in the app is read from the tokens at
              render time (`theme/tokens.ts`), so a new theme is a remount of the
              tree under this line and nothing else. The launch is outside the key,
              so the one moment the theme changes on its own — settings hydrating
              under the launch mark — does not restart the mark.
            */}
            <View
              key={themeKey}
              className="flex-1"
              onLayout={(event) => reportRootHeight(event.nativeEvent.layout.height)}
            >
              <ErrorBoundary>
                <Root />
              </ErrorBoundary>
            </View>
            {launching ? <LaunchScreen onDone={() => setLaunching(false)} /> : null}
          </>
        )}
      </Themed>
    </SafeAreaProvider>
  );
}

/**
 * The theme, poured into the two places colour is read from: the token getters
 * (`applyTheme`) and NativeWind's CSS variables (`vars`), so `text-green-bright`
 * and `palette.greenBright` can never disagree about what the accent is.
 *
 * `applyTheme` runs during render, inside the memo, on purpose: it has to have
 * happened before any child reads a token, and an effect would run after.
 */
function Themed({ children }: { children: (themeKey: string) => ReactNode }) {
  const themeId = useSettings((s) => s.themeId);
  const customColors = useSettings((s) => s.customColors);
  const { themeKey, cssVars } = useMemo(() => {
    const colors = themeColors(themeId, customColors);
    const theme = applyTheme(colors);
    return {
      themeKey: `${themeId}:${colors.join(',')}`,
      cssVars: vars({
        '--green-wash': rgbChannels(theme.wash),
        '--green-dim': rgbChannels(theme.dim),
        '--green': rgbChannels(theme.c2),
        '--green-bright': rgbChannels(theme.acc),
        '--acc': rgbChannels(theme.acc),
        '--on-acc': rgbChannels(theme.onAcc),
        '--c1': rgbChannels(theme.c1),
        '--c2': rgbChannels(theme.c2),
        '--c3': rgbChannels(theme.c3),
      }),
    };
  }, [themeId, customColors]);
  return (
    <View className="flex-1 bg-bg" style={cssVars}>
      {children(themeKey)}
    </View>
  );
}

/**
 * The family names are the keys `theme/tokens.fonts` and the Tailwind
 * `font-ui*` / `font-num*` classes use; change one, change all three.
 */
const FONTS = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
};

/**
 * The shell, once the settings have been read and the faces are in.
 *
 * NOTHING until then: a bare page for those few frames is the app's own colour,
 * and the launch screen is over it on a cold start anyway. The settings wait is
 * `useSettingsHydrated` (a shell drawn from the defaults repaints in the user's
 * theme a moment later); the font wait is the file header's. A font that FAILS
 * to load is not a reason to show nothing — the shell draws in the platform face.
 *
 * (3.0 asked its first-launch language question here. English is the only
 * language since 3.1, and the question went with Russian — `lib/i18n.ts`.)
 */
function Root() {
  const hydrated = useSettingsHydrated();
  const [fontsLoaded, fontError] = useFonts(FONTS);
  if (!hydrated || !(fontsLoaded || fontError)) return <View className="flex-1 bg-bg" />;
  return <AppShell />;
}

/**
 * The budget alerts (M1), mounted with `App` because an amount saved anywhere —
 * the keypad, a confirmed recurring payment — can be the one that crosses 80%.
 * Off unless a budget opted in. A sibling rendering nothing rather than a hook
 * in `App`, because it subscribes to the money — and in `App` every saved
 * amount would re-render the whole tree, shell and all.
 */
function BudgetAlerts() {
  useBudgetAlerts();
  return null;
}
