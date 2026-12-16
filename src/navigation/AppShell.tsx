/**
 * AppShell — Expenses, Settings, and a stack.
 *
 *   tab:   Expenses | Settings
 *   stack: moneyHistory · moneyCategory · moneyAmount · moneySettings · budgets
 *          · recurring · goals · wrapped · insights · achievements
 *          · aiSettings · aiChat
 *
 * ── A SECTION IS A LOG, AND ITS PAST IS NOT A SECTION ──────────────────────
 *
 * The money's past is not a root. The section carries a ⟲ in its corner and
 * pushes its own history, so "how has this been going" is one glyph in one
 * place. `More` never came back: Settings is the other root, and it leads with
 * the section's own row.
 *
 * ── THE BAR IS THE ONE WAY BETWEEN THEM ────────────────────────────────────
 *
 * A horizontal swipe used to step along the bar too, with the screen following
 * the finger. It was removed: the finger's offset reached the screen over the
 * JS thread, so the drag trembled whenever anything rendered, and the one thing
 * it saved — a reach to the bottom edge — the bar already does in one tap. The
 * order still lives in `lib/sectionNav.ts`, which is what makes a slide go the
 * way the blob does.
 *
 * Why not a router library: the app has two roots and a dozen pushable screens,
 * none of them deep-linked, none of them needing URL state. `expo-router` would
 * add a dependency, a file-system convention and a navigator config to express
 * a `Route[]` and two functions. When deep links or a native back-stack are
 * actually needed, every screen below this file is already a plain component
 * taking props and callbacks — they port without edits.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { BackHandler, Text, View } from 'react-native';
import { runOnJS, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';

import { BlurGate, Toast, type ToastAction } from '../components/glass';
import { isOverlayOpen } from '../components/overlay';
import { PrimaryButton } from '../components/primitives';
import { NavBar } from '../components/NavBar';
import { SettingsHomeScreen } from '../screens/SettingsHomeScreen';
import { AchievementsScreen } from '../screens/AchievementsScreen';
import { WrappedScreen } from '../screens/WrappedScreen';
import type { WrappedPeriod } from '../lib/wrapped';
import { Hold } from './Hold';
import { ShellStage, TRANSITION_MS, type ShellTransition } from './ShellStage';
import { PushHost } from './PushHost';
import { MoneySettingsScreen } from '../screens/MoneySettingsScreen';
import { BudgetsScreen } from '../screens/BudgetsScreen';
import { RecurringScreen } from '../screens/RecurringScreen';
import { GoalsScreen } from '../screens/GoalsScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { AmountEditorScreen } from '../screens/AmountEditorScreen';
import { CategoryDetailScreen } from '../screens/CategoryDetailScreen';
import { MoneyScreen, type MoneyWindow } from '../screens/MoneyScreen';
import { MoneyHistoryScreen, type MoneyHistoryView } from '../screens/MoneyHistoryScreen';
import { DEFAULT_CATEGORY_FILTER, type CategoryFilter } from '../lib/moneyFilter';
import { AiChatScreen } from '../screens/AiChatScreen';
import { AiSettingsScreen } from '../screens/AiSettingsScreen';
import { applyChanges } from '../state/aiActions';
import { useAi } from '../state/aiStore';
import { useSettings } from '../state/settingsStore';
import { useMoney } from '../state/moneyStore';
import { dayKey } from '../lib/days';
import { useT } from '../hooks/useT';
import { useToday } from '../hooks/useToday';
import { isTransferCategory, type Direction, type Interval } from '../lib/money';
import { quickAddTarget } from '../lib/quickCategory';
import {
  SECTIONS,
  SHELL_ROOT,
  backAction,
  slideDir,
  type SectionTab,
  type ShellRoute,
} from '../lib/sectionNav';
import type { ID } from '../types/models';

/** Screens pushed on top of a tab. */
type Route =
  /* The section's own past, pushed by the ⟲ in its corner. */
  | {
      name: 'moneyHistory';
      accountId: ID;
      day: string;
      /* Absent = the defaults (`Day`, every category this month): the ⟲ opens clean. */
      view?: MoneyHistoryView;
      filter?: CategoryFilter;
    }
  /* X1: a month or a year of the log, pushed from the foot of the history. */
  | { name: 'wrapped'; period: WrappedPeriod }
  /* The section's settings, pushed from the row at the top of Settings. */
  | { name: 'moneySettings' }
  /* Wave 2's money plans, pushed from the row at the foot of Finance. */
  | { name: 'budgets' }
  | { name: 'recurring' }
  | { name: 'goals' }
  /* X2: patterns in the log, from the foot of the history. */
  | { name: 'insights' }
  /* E1: the badge gallery, from Settings and the level sheet while Wave 3's
     switch is on. */
  | { name: 'achievements' }
  /* The window travels with the tap, so the category opens on the one the tile
     was read through rather than resetting to this month. */
  | { name: 'moneyCategory'; categoryId: ID; accountId: ID; interval: Interval; anchor: string }
  /* `day` travels with the tap for the same reason the window does: a category
     tapped while reading the 16th is an amount ON the 16th. */
  | {
      name: 'moneyAmount';
      amountId: ID | null;
      categoryId: ID | null;
      accountId: ID | null;
      direction?: Direction;
      day?: string;
      /* ⇄ — a new transfer out of `accountId`. Editing one needs no flag: the
         amount's own `transferId` says so. */
      transfer?: boolean;
    }
  /* The assistant. Settings is reached from the sparkle when no key is
     connected, and carries the question along so that passing the test lands
     on the chat that was asked for. */
  | { name: 'aiSettings'; fromSection?: boolean; prompt?: string }
  | { name: 'aiChat'; prompt?: string };

/**
 * Where the shell was standing, outside React. The tree remounts when the theme
 * changes (`App.tsx`), and this is what lands it back on the same screen rather
 * than on Expenses — see `route` in the shell.
 */
const remembered: { route: ShellRoute } = { route: SHELL_ROOT };

/** How long a toast with an Undo stays: long enough to read and reach. */
const UNDO_TOAST_MS = 4500;

/**
 * The expenses window as entering the section puts it: today, in the default
 * interval and direction, on whichever subsection it was on. The SAME object
 * when it already stands there, so a re-seed that changes nothing re-renders
 * nothing.
 */
function seedMoneyWindow(current: MoneyWindow): MoneyWindow {
  const settings = useSettings.getState();
  const anchor = dayKey(new Date());
  if (
    current.anchor === anchor &&
    current.interval === settings.moneyDefaultInterval &&
    current.direction === settings.moneyDefaultDirection
  ) {
    return current;
  }
  return {
    ...current,
    anchor,
    interval: settings.moneyDefaultInterval,
    direction: settings.moneyDefaultDirection,
  };
}

export function AppShell() {
  const t = useT();
  /**
   * What the last commit said, for about two seconds.
   *
   * It lives HERE and not in the screen that raised it, because the whole point
   * of it is that it appears over the screen you land BACK on: the keypad is
   * gone by the time the amount exists, and a toast rendered by a component
   * that has just unmounted is a toast nobody sees.
   */
  const [toast, setToastState] = useState<{
    text: string;
    key: number;
    action?: ToastAction;
  } | null>(null);
  /* Keyed, so a second toast with the same words still replays its entrance. */
  const setToast = useCallback(
    (text: string, action?: ToastAction) => setToastState({ text, key: Date.now(), action }),
    [],
  );
  useEffect(() => {
    if (toast == null) return undefined;
    const timer = setTimeout(() => setToastState(null), toast.action ? UNDO_TOAST_MS : 1900);
    return () => clearTimeout(timer);
  }, [toast]);
  /**
   * Where the shell is: Expenses or Settings.
   *
   * Seeded from module scope rather than a constant, because the tree under
   * `App.tsx` REMOUNTS when the theme changes — and a theme is chosen in
   * Settings, where the user should still be standing when the colours land.
   */
  const [route, setRoute] = useState<ShellRoute>(() => remembered.route);
  const tab: SectionTab = route;
  useEffect(() => {
    remembered.route = route;
  }, [route]);
  const [transition, setTransition] = useState<ShellTransition | null>(null);
  const progress = useSharedValue(0);
  const covered = useSharedValue(0);
  const [rootsVisible, setRootsVisible] = useState(true);
  /* STATE, not `dayKey(new Date())` inline: "follow the clock" only follows it
     if something re-renders when the date turns. See `hooks/useToday.ts`. */
  const today = useToday();
  /**
   * What the expenses section is reading: the subsection, the window and the
   * direction.
   *
   * Lifted here because a pushed route replaces the tab root: opening the ⟲
   * from July and coming back re-mounted `MoneyScreen` and re-seeded its anchor
   * from the clock. The window you were reading is a place you walked to inside
   * the section, and a detour into that section's own past must not lose it.
   *
   * `navigate` below re-seeds it on the way back in from Settings, so the old
   * behaviour — leave the section, come back to this month — is preserved.
   */
  const [moneyWindow, setMoneyWindow] = useState<MoneyWindow>(() => ({
    accountId: null,
    interval: useSettings.getState().moneyDefaultInterval,
    anchor: dayKey(new Date()),
    direction: useSettings.getState().moneyDefaultDirection,
  }));
  const changeMoneyWindow = useCallback(
    (patch: Partial<MoneyWindow>) => setMoneyWindow((current) => ({ ...current, ...patch })),
    [],
  );
  /*
   * Past midnight, a window that was reading TODAY moves on to the new today.
   * One that was walked somewhere else stays where it was put.
   */
  const previousToday = useRef(today);
  useEffect(() => {
    const was = previousToday.current;
    previousToday.current = today;
    if (was === today) return;
    setMoneyWindow((current) => (current.anchor === was ? { ...current, anchor: today } : current));
  }, [today]);
  /*
   * The same re-seed once the section has been LEFT and the slide is over. The
   * stage builds the next Expenses ahead of time (`navigation/ShellStage.tsx`),
   * from the window as it stands then — so it has to stand where the way in
   * would put it, or the re-seed on arrival would roll every total on screen
   * from the old window's numbers, where a mount at arrival just showed them.
   * And again when a default is edited in Settings, which is next door, for the
   * same reason. The way-in re-seed stays as the backstop, a no-op otherwise.
   */
  const moneyDefaultInterval = useSettings((s) => s.moneyDefaultInterval);
  const moneyDefaultDirection = useSettings((s) => s.moneyDefaultDirection);
  useEffect(() => {
    if (transition == null && tab !== 'Expenses') setMoneyWindow(seedMoneyWindow);
  }, [moneyDefaultDirection, moneyDefaultInterval, tab, transition]);

  const [stack, setStack] = useState<Route[]>([]);

  /* The assistant: whether a key has passed its test. */
  const aiReady = useAi((s) => s.status) === 'ready';

  /* Read here rather than in the screens only where a PUSHED route needs to
     resolve its subject — the tab roots read the store themselves. */
  const moneyAccounts = useMoney((s) => s.accounts);
  const categories = useMoney((s) => s.categories);
  const amounts = useMoney((s) => s.amounts);

  const push = useCallback((next: Route) => setStack((s) => [...s, next]), []);
  /**
   * Swap the top of the stack for another route — the history stepping its day
   * or its view, the AI settings handing over to the chat it was opened for.
   */
  const replaceTop = useCallback(
    (next: Route) => setStack((s) => (s.length === 0 ? [next] : [...s.slice(0, -1), next])),
    [],
  );
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);

  /**
   * Changing root, by the bar or back — the one path, so neither can leave
   * different state behind.
   *
   * Coming back to Expenses re-seeds its window from the settings as they are
   * NOW: the window is somewhere you walked to inside the section, not somewhere
   * the app should still be standing next time it is opened. Pushing a screen —
   * the history, a category, the keypad — is not leaving, so the window
   * survives the trip that needed it.
   */
  const navigate = useCallback(
    (next: ShellRoute) => {
      if (next === route) return;
      if (next === 'Expenses') setMoneyWindow(seedMoneyWindow);
      /* The way the bar's blob goes. */
      setTransition({ kind: 'slide', from: route, to: next, dir: slideDir(SECTIONS, route, next) });
      setRoute(next);
    },
    [route],
  );
  /*
   * The transition starts when it is ON STAGE, not when it is asked for: a
   * clock started in `navigate` would run while the incoming section rendered,
   * and a slow render (Money) ate the first part of the 640 ms.
   */
  useLayoutEffect(() => {
    if (!transition) return;
    progress.value = 0;
    progress.value = withTiming(
      1,
      { duration: TRANSITION_MS, easing: Easing.linear },
      (finished) => {
        if (finished) runOnJS(setTransition)(null);
      },
    );
  }, [progress, transition]);

  /** X1: Wrapped goes on top of wherever it was opened, and ✕ / Back come back there. */
  const openWrapped = useCallback(
    (period: WrappedPeriod) => push({ name: 'wrapped', period }),
    [push],
  );
  const openInsights = useCallback(() => push({ name: 'insights' }), [push]);

  /*
   * THE NAV BAR'S `Add` (3.1) — the old floating `+`, moved into the bar. It
   * opens the keypad where that button did: the money window's account and
   * direction, the day the window means, on Food (`quickAddTarget`). Read from
   * the stores at the press rather than subscribed, so the bar does not
   * re-render on every saved amount.
   */
  const openAdd = useCallback(() => {
    const { accounts, categories } = useMoney.getState();
    const target = quickAddTarget(moneyWindow, accounts, categories, dayKey(new Date()));
    if (!target) return;
    push({ name: 'moneyAmount', amountId: null, ...target });
  }, [moneyWindow, push]);

  /**
   * Leaving the top screen, by either route out of it.
   *
   * Declared before the back handler so hardware back and the `‹` chevron go
   * through the SAME path — otherwise the two gestures leave different state
   * behind, which is the kind of difference nobody finds until it has already lost
   * something.
   */
  const leaveTop = useRef<() => void>(pop);
  leaveTop.current = () => {
    pop();
  };

  /*
   * ANDROID BACK, in the design's order (`lib/sectionNav.backAction`): a sheet
   * closes itself — overlays register their own handler, later and so first —
   * then a pushed screen pops, then Settings goes back to Expenses, and Expenses
   * asks for a second press within two seconds before it lets the app go.
   *
   * Registered ONCE, at mount, so it is always the earliest listener and every
   * sheet registered after it gets the press first.
   */
  const exitArmedAt = useRef<number | null>(null);
  const backState = useRef({ depth: stack.length, route });
  backState.current = { depth: stack.length, route };
  const goRootRef = useRef<() => void>(() => {});
  goRootRef.current = () => navigate(SHELL_ROOT);
  const armExitRef = useRef<() => void>(() => {});
  armExitRef.current = () => setToast(t('Press back again to exit'));
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const action = backAction({
        sheetOpen: isOverlayOpen(),
        stackDepth: backState.current.depth,
        route: backState.current.route,
        root: SHELL_ROOT,
        exitArmedAt: exitArmedAt.current,
        now: Date.now(),
      });
      if (action === 'closeSheet') return true;
      if (action === 'pop') leaveTop.current();
      else if (action === 'root') goRootRef.current();
      else if (action === 'armExit') {
        exitArmedAt.current = Date.now();
        armExitRef.current();
      } else {
        BackHandler.exitApp();
      }
      return true;
    });
    return () => sub.remove();
  }, []);

  /**
   * The sparkle or a chip. With a key that passed its test it opens the chat —
   * asking the chip's question, if a chip was tapped. Without one it opens the
   * AI settings, carrying the question along, so the test's ready screen can
   * finish the trip the user started.
   */
  const openAi = useCallback(
    (prompt?: string) => {
      if (useAi.getState().status === 'ready') push({ name: 'aiChat', prompt });
      else push({ name: 'aiSettings', fromSection: true, prompt });
    },
    [push],
  );

  /* ------------------------------------------------------------------ */
  /* Pushed screens                                                      */
  /* ------------------------------------------------------------------ */

  /*
   * One route, as its screen. A function rather than early returns, because
   * the stack is drawn OVER the roots (`PushHost`) and the screen under the
   * top one is rendered too while it peeks out of a push or an edge drag.
   */
  const renderPushed = (top: Route | null): ReactNode => {
    if (top?.name === 'wrapped') {
      return <WrappedScreen period={top.period} onClose={pop} />;
    }

    if (top?.name === 'aiSettings') {
      const route = top;
      return (
        <AiSettingsScreen
          fromSection={route.fromSection}
          onBack={pop}
          /* The ready screen's button: the settings screen is REPLACED by the
             chat, so back from the chat lands where the trip began. */
          onOpenChat={() => replaceTop({ name: 'aiChat', prompt: route.prompt })}
        />
      );
    }

    if (top?.name === 'aiChat') {
      const route = top;
      return (
        <View className="flex-1">
          <AiChatScreen
            prompt={route.prompt}
            /* Dropped from the route once sent, so coming back does not ask it a
               second time. */
            onPromptSent={() => replaceTop({ name: 'aiChat' })}
            onBack={pop}
            onApplyChanges={(messageId) => {
              const applied = applyChanges(messageId);
              if (applied) setToast(applied.message, { label: t('Undo'), onPress: applied.undo });
            }}
            onToast={setToast}
          />
          {toast ? (
            <Toast key={toast.key} label={toast.text} action={toast.action} bottom={132} />
          ) : null}
        </View>
      );
    }

    if (top?.name === 'moneySettings') {
      return <MoneySettingsScreen onBack={pop} />;
    }

    if (top?.name === 'budgets') {
      return <BudgetsScreen onBack={pop} />;
    }

    if (top?.name === 'recurring') {
      return <RecurringScreen onBack={pop} onToast={setToast} />;
    }

    if (top?.name === 'insights') {
      return <InsightsScreen onBack={pop} />;
    }

    if (top?.name === 'achievements') {
      return <AchievementsScreen onBack={pop} />;
    }

    if (top?.name === 'goals') {
      return <GoalsScreen onBack={pop} />;
    }

    if (top?.name === 'moneyCategory') {
      const category = categories.find((row) => row.id === top.categoryId);
      const account = moneyAccounts.find((row) => row.id === top.accountId);
      if (!category || !account) return <Fallback onBack={pop} />;
      return (
        <View className="flex-1">
          <CategoryDetailScreen
            category={category}
            account={account}
            interval={top.interval}
            anchor={top.anchor}
            /* The category's own side now, not the grid's: a category is only
               ever one of the two. */
            direction={category.direction}
            onBack={pop}
            onOpenAmount={(amountId) =>
              push({ name: 'moneyAmount', amountId, categoryId: null, accountId: null })
            }
            /* The window this screen was opened with decides the day, exactly as the
             tile that opened it does. */
            onAddAmount={(day) =>
              push({
                name: 'moneyAmount',
                amountId: null,
                categoryId: category.id,
                accountId: account.id,
                direction: category.direction,
                day,
                // `+` under the Transfer tile is a new transfer, never a lone half.
                transfer: isTransferCategory(category.id),
              })
            }
          />
          {/* The keypad pops back HERE when it was opened from this screen, and the
            toast the tab root renders is not on screen to say so. */}
          {toast ? <Toast key={toast.key} label={toast.text} /> : null}
        </View>
      );
    }

    if (top?.name === 'moneyAmount') {
      const amount = top.amountId ? (amounts.find((row) => row.id === top.amountId) ?? null) : null;
      if (top.amountId && !amount) return <Fallback onBack={pop} />;
      return (
        <AmountEditorScreen
          amount={amount}
          categoryId={top.categoryId}
          accountId={top.accountId}
          direction={top.direction}
          day={top.day}
          transfer={top.transfer || Boolean(amount?.transferId)}
          onBack={(saved, summary) => {
            pop();
            if (saved) setToast(summary ?? (amount ? t('Saved') : t('Written down')));
          }}
        />
      );
    }

    if (top?.name === 'moneyHistory') {
      const account = moneyAccounts.find((row) => row.id === top.accountId);
      if (!account) return <Fallback onBack={pop} />;
      return (
        <View className="flex-1">
          <MoneyHistoryScreen
            account={account}
            /* The day the money screen was reading when the ⟲ was tapped. */
            day={top.day}
            /* On the route rather than in the screen, so a trip into the editor and
             back returns to the day the list had stepped to. */
            onChangeDay={(day, view) => replaceTop({ ...top, day, view: view ?? top.view })}
            /* The tab and the categories filter, on the route for the same reason. */
            view={top.view ?? 'day'}
            onChangeView={(view) => replaceTop({ ...top, view })}
            filter={top.filter ?? DEFAULT_CATEGORY_FILTER}
            onChangeFilter={(filter) => replaceTop({ ...top, filter })}
            onBack={pop}
            /* A row of the day list is an amount, and the editor is where an amount
             is read and corrected — the same route the category screen pushes. */
            onOpenAmount={(amountId) =>
              push({ name: 'moneyAmount', amountId, categoryId: null, accountId: null })
            }
            onOpenSettings={() => push({ name: 'moneySettings' })}
            onOpenWrapped={openWrapped}
            onOpenInsights={openInsights}
          />
          {/* Same: an amount corrected from the day list lands back here. */}
          {toast ? <Toast key={toast.key} label={toast.text} /> : null}
        </View>
      );
    }

    return null;
  };

  /* ------------------------------------------------------------------ */
  /* Tab roots                                                           */
  /* ------------------------------------------------------------------ */

  const renderRoot = (r: ShellRoute): ReactElement => {
    if (r === 'Expenses') {
      return (
        <MoneyScreen
          /* The window lives here so a trip into the section's own past
                 comes back to the day it left from. See `moneyWindow`. */
          window={moneyWindow}
          onChangeWindow={changeMoneyWindow}
          onOpenCategory={(categoryId, accountId, interval, anchor) =>
            push({ name: 'moneyCategory', categoryId, accountId, interval, anchor })
          }
          onAddAmount={(categoryId, accountId, direction, day) =>
            push({
              name: 'moneyAmount',
              amountId: null,
              categoryId,
              accountId,
              direction,
              day,
            })
          }
          onOpenHistory={(accountId, anchor) =>
            push({ name: 'moneyHistory', accountId, day: anchor })
          }
          onOpenBudgets={() => push({ name: 'budgets' })}
          onOpenRecurring={() => push({ name: 'recurring' })}
          onOpenGoals={() => push({ name: 'goals' })}
          onToast={setToast}
          onTransfer={(accountId, day) =>
            push({
              name: 'moneyAmount',
              amountId: null,
              categoryId: null,
              accountId,
              day,
              transfer: true,
            })
          }
          aiReady={aiReady}
          onOpenAi={openAi}
        />
      );
    }
    return (
      <SettingsHomeScreen
        onOpenMoneySettings={() => push({ name: 'moneySettings' })}
        onOpenAiSettings={() => push({ name: 'aiSettings' })}
        onOpenAchievements={() => push({ name: 'achievements' })}
      />
    );
  };

  const top = stack[stack.length - 1] ?? null;
  const pushed = renderPushed(top);
  const beneath = () => renderPushed(stack[stack.length - 2] ?? null);
  const topKey = top ? `${stack.length}:${top.name}` : 'none';
  /* Nothing of the roots is on screen: a pushed screen covers them at rest. */
  const rootsCovered = !rootsVisible && stack.length > 0;
  /* The key the screen under the top has, or had, as the top itself. */
  const beneathKey =
    stack.length >= 2 ? `${stack.length - 1}:${stack[stack.length - 2].name}` : 'none';

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />

      {/* `collapsable={false}` is load-bearing. The stage's layers carry
          zIndex 0–3, and zIndex only orders siblings — so this view is what
          keeps them BELOW the nav pill. Without it the new architecture
          flattens a layout-only view away, the layers become siblings of the
          pill, and the section paints over it. (The swipe's responder view
          used to do this by accident; removing it hid the bar in 2.0.8.) */}
      <View collapsable={false} style={{ flex: 1, display: rootsCovered ? 'none' : 'flex' }}>
        {/* Covered roots also let go of their blurs — see `BlurGate`. */}
        <BlurGate.Provider value={!rootsCovered}>
          <Hold frozen={rootsCovered}>
            <ShellStage
              sections={SECTIONS}
              route={route}
              transition={transition}
              progress={progress}
              covered={covered}
              render={renderRoot}
            />
          </Hold>
        </BlurGate.Provider>
      </View>

      <NavBar
        sections={SECTIONS}
        active={tab}
        /* A sheet being up hides it as well; the pill subscribes to that
           itself, so a sheet opening does not re-render the shell. */
        visible={stack.length === 0}
        onSelect={navigate}
        onAdd={openAdd}
      />

      <PushHost
        depth={stack.length}
        topKey={topKey}
        beneathKey={beneathKey}
        top={pushed}
        renderBeneath={beneath}
        covered={covered}
        onRootsVisible={setRootsVisible}
        onBack={() => leaveTop.current()}
      />

      {/* Last child, over the nav pill, and non-interactive: pressing the
          floating action twice in a row must still work while it is up. The
          pushed screens that raise toasts render their own. */}
      {toast && stack.length === 0 ? (
        <Toast key={toast.key} label={toast.text} action={toast.action} />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * A pushed screen whose subject is gone — an amount or a category deleted
 * while it was open. That deserves a sentence and a button, not a flicker.
 */
function Fallback({ onBack }: { onBack: () => void }) {
  const t = useT();
  return (
    <View className="flex-1 items-center justify-center bg-bg px-xl">
      <Text className="text-title font-medium text-ink">{t('It is gone')}</Text>
      <Text className="mt-sm text-center text-body text-ink-muted">
        {t('This was deleted while you were looking at it.')}
      </Text>
      <View className="mt-xl w-full">
        <PrimaryButton label={t('Back')} variant="ghost" onPress={onBack} />
      </View>
    </View>
  );
}
