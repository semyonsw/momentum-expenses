/**
 * MoneyScreen — the Finance home: one account's balance, the four things you
 * come here to do, the window, and where the money went.
 *
 *   Finance                                  (⟲ History)
 *   ( Cash )( Online )( + Account )
 *   Cash balance                             Set balance
 *   9,020 AMD
 *   +7,230 this month
 *   ≈ 212,400 AMD on 31 December · estimate
 *    (+)        (↑)        (⇄)        (✦)
 *   Expense    Income    Transfer    Ask AI
 *   ╭ ‹        December 2026 ⌄        › ╮
 *   │ [ Spent 28,970 ] [ Earned 36,200 ]  │
 *   │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬ │   ← the side's share, top three + rest
 *   ╰─────────────────────────────────────╯
 *   Where it went                  December 2026
 *   [🚌] Transport            10,300  ›
 *        ▬▬▬▬▬▬▬───────────  36% of spent
 *   [+]  Add expense category          ›
 *   Plans: Budgets · Recurring payments · Savings goals · Accounts   ›
 *
 * ── ONE ACCOUNT AT A TIME ─────────────────────────────────────────────────
 *
 * `Cash` and `Online` are two different piles of money and neither is the sum.
 * The chips pick ONE, and everything under them is that one's. Nothing here adds
 * accounts up: "how much do I have" is only answerable about a pocket. The
 * selected chip is the filled light pill (`Chip`), the shared "this is chosen".
 *
 * Editing an account (name, glyph, `Archive`) used to hide behind a hold on its
 * chip and a `⋯` on the selected one. 3.1 has no hold-only actions, so it is the
 * `Accounts` row at the foot, with every live account and `Add account` behind
 * it; `+ Account` beside the chips is the short way to the last of those.
 *
 * ── THE BALANCE IS ALL-TIME, AND IT IS A BUTTON ───────────────────────────
 *
 * The biggest number on the screen is the one it is about, and "what do I have"
 * is not a question about September, so the window does not move it. Tapping it
 * — or the labelled `Set balance` beside its label, which replaced the old
 * permanent "Tap to set…" hint — sets what the account actually holds
 * (`BalanceSheet`): money already in a pocket on install day is not an income.
 *
 * Under it, the calendar month's change (`lib/moneyScreen.ts`, `+7,230 this
 * month`) and the month-end FORECAST when there are two weeks of history to base
 * it on (`lib/forecast.ts`) — with the word `estimate` in the line, never a
 * tooltip. The mockup's 30-day sparkline is not drawn here; the history screen
 * has the balance chart.
 *
 * ── FOUR LABELLED ACTIONS ─────────────────────────────────────────────────
 *
 * Expense and Income open the keypad exactly where the nav bar's `Add` does
 * (`quickAddTarget`: this account, the day the window MEANS, the side's quick
 * category) — only the side is the button's rather than the window's. Transfer
 * opens it in transfer mode out of this account; with one account there is
 * nowhere to move money, so it stays in place, dimmed, and says why to a screen
 * reader instead of vanishing and moving the row. Ask AI opens the chat, or the
 * AI settings while no key is connected (the shell decides). The AI intro card
 * that used to sit here is gone: its suggested questions are on the chat's own
 * empty state, one tap further.
 *
 * ── THE MONTH CARD: THE WINDOW AND THE SIDE ───────────────────────────────
 *
 * `‹ ›` step the window; its name opens the interval sheet (day to all time).
 * `Spent | Earned` is the side every row below is counting — two halves with
 * their totals, the chosen one filled — and the stacked bar under them is that
 * side's split, so "where did it go" has a shape before it has a list.
 *
 * ── A ROW OPENS ITS CATEGORY ──────────────────────────────────────────────
 *
 * 3.0's tiles ADDED on a tap and opened on a hold or a side strip, with a hint
 * line explaining the two zones. The user found that backwards: a row with a `›`
 * that writes something is a row that lies about itself. So a row is a
 * `ListRow` and a tap opens `CategoryDetail`, the window travelling with it;
 * adding to one category is that screen's `Add to this category`, and adding in
 * general is `Expense` / `Income` above or the nav bar's `Add`. The Transfer
 * category opens too — its `+` there is a new transfer, never a lone half.
 *
 * The bar is the budget when there is one — spent against it, the
 * month-elapsed tick, coral only past 100%, `70,640 left` / `200 over` — and the
 * share of the side otherwise (`36% of spent`). Budgets read the month the
 * window's day is in, so they leave on a year or all-time window. Rows keep the
 * user's order and a zero keeps its row: a list that reshuffles on every month
 * step is a list nobody can find a line in, and `Entertainment 0` is a fact.
 *
 * ── DUE TODAY, AND THE PLANS ──────────────────────────────────────────────
 *
 * On a recurring payment's day a card under the actions asks `Confirm` / skip,
 * oldest first, across every account (it names its own). Nothing is recorded
 * until it is answered, and both answers raise the shell's toast with an Undo.
 * Budgets, Recurring payments and Savings goals are rows at the foot — the
 * rare doors under the frequent ones.
 *
 * ── THE BALANCE BUBBLE ────────────────────────────────────────────────────
 *
 * Scroll the balance away (240 dp) and every account's balance follows at the
 * top (`BalanceBubble`) while the hero steps back; a cell switches account.
 *
 * The section is called Finance; the route key and the AI's section id stay
 * `Expenses` — renaming a persisted key buys nothing.
 */

import { useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { BalanceBubble } from '../components/BalanceBubble';
import { BalanceSheet } from '../components/BalanceSheet';
import { useHeroRecede } from '../components/FloatingBubble';
import { RollingNumber } from '../components/RollingNumber';
import { useBubbleOnScroll } from '../hooks/useBubbleOnScroll';
import { useMotionScale } from '../hooks/useMotionScale';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { CategoryEditorSheet } from '../components/CategoryEditorSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { BubblePressable } from '../components/bubbles';
import { Icon, type IconName } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { type ToastAction, Lamps, useBarInsets } from '../components/glass';
import { SectionTopBar } from '../components/SectionTopBar';
import { Sheet } from '../components/Sheet';
import { pressedStyle } from '../components/motion';
import { DangerZone, Separator } from '../components/primitives';
import { GradientFill, PrimaryButton, SecondaryButton, TextButton } from '../components/buttons';
import { Card, Chip, ListRow, ProgressBar, SectionHeading } from '../components/ui';
import { dayKey, formatShortDay, parseDay } from '../lib/days';
import {
  countsFor,
  describeSchedule,
  dueList,
  dueWord,
  skipLabel,
  type DueOccurrence,
  type RecurringPayment,
} from '../lib/recurring';
import { useToday } from '../hooks/useToday';
import { describeForecast, monthEndForecast } from '../lib/forecast';
import { budgetStatus, monthElapsed, visibleBudgets, type BudgetStatus } from '../lib/budgets';
import { canArchiveAccount } from '../lib/discoverability';
import { quickAddTarget } from '../lib/quickCategory';
import {
  describeMonthChange,
  monthChange,
  shareSegments,
  whereItWent,
  type WhereRow,
} from '../lib/moneyScreen';
import { tap } from '../lib/feedback';
import { useLanguage, useT } from '../hooks/useT';
import {
  INTERVALS,
  intervalLabel,
  type Direction,
  type Interval,
  type MoneyAccount,
  balanceOfAccount,
  byCategory,
  categoriesFor,
  describeInterval,
  formatMoney,
  formatValue,
  dayInWindow,
  inAccount,
  shiftAnchor,
  totalsIn,
} from '../lib/money';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import {
  curve,
  danger,
  fonts,
  gutter,
  motion,
  palette,
  soft,
  tint,
  typeScale,
} from '../theme/tokens';
import type { ID } from '../types/models';

interface MoneyScreenProps {
  /**
   * The window travels WITH the tap. The category screen is this screen's row,
   * opened, and landing on a different window from the one you were reading is
   * the kind of small lie that makes a total untrustable.
   *
   * A TAP on a "Where it went" row (3.1) — see the header.
   */
  onOpenCategory: (categoryId: ID, accountId: ID, interval: Interval, anchor: string) => void;
  /**
   * The editor, opened on a category, an account, a direction and a DAY it
   * does not have to be told twice — `Expense` and `Income` (3.1).
   *
   * The day is the one the window means (`dayInWindow`), not today. Stepping
   * back to the 16th and tapping `Expense` is a sentence about the 16th, and
   * the editor used to open on today and quietly file it there — the screen
   * overruling the only thing the user had said.
   */
  onAddAmount: (categoryId: ID | null, accountId: ID, direction: Direction, day: string) => void;
  /**
   * `History` in the corner: the lines, the balance and where it went.
   *
   * The ANCHOR travels with it, for the same reason the window travels with a
   * tap on a row. Stepping back three days and then opening the history to be
   * shown today is the screen forgetting where you were standing — and the day
   * list over there is the one thing on it that answers a question about a
   * particular day rather than about a range.
   */
  onOpenHistory: (accountId: ID, anchor: string) => void;
  /** `Transfer` — a new transfer out of `accountId`, on `day`. See the header. */
  onTransfer: (accountId: ID, day: string) => void;
  /**
   * WHICH SUBSECTION, WHICH WINDOW, WHICH DIRECTION — held by the shell.
   *
   * These were four `useState`s in this file, and that was right until the ⟲
   * started pushing a screen: a pushed route replaces the tab root entirely, so
   * coming back from the expense history re-mounted this screen and re-seeded
   * the anchor from the clock. You walked back to July, opened the history, came
   * back, and the app was showing September as though you had never moved.
   *
   * `navigation/AppShell.tsx` holds them for exactly the reason it already holds
   * the tasks' pinned day, and drops them on the way OUT of the section, so
   * "leave and come back" still lands on this month.
   */
  window: MoneyWindow;
  onChangeWindow: (patch: Partial<MoneyWindow>) => void;
  /** A key has passed its test. `Ask AI` goes to the chat either way; the shell
      sends it to the AI settings while no key is connected. */
  aiReady: boolean;
  /** The money chat (or its settings), asking `prompt` if one is given. */
  onOpenAi: (prompt?: string) => void;
  /** M1 — the budgets overview, from the plans at the foot. */
  onOpenBudgets: () => void;
  /** M2 — the recurring payments, from the same row and from the due card. */
  onOpenRecurring: () => void;
  /** M5 — the savings goals, the third plan row. */
  onOpenGoals: () => void;
  /** The shell's toast — a confirmed or skipped payment, with its Undo. */
  onToast: (text: string, action?: ToastAction) => void;
}

/** What the money section is currently reading. See `MoneyScreenProps.window`. */
export interface MoneyWindow {
  /** Null until a account has been chosen; the first live one is then used. */
  accountId: ID | null;
  interval: Interval;
  anchor: string;
  direction: Direction;
}

export function MoneyScreen({
  onOpenCategory,
  onAddAmount,
  onOpenHistory,
  onTransfer,
  window: view,
  onChangeWindow,
  aiReady,
  onOpenAi,
  onOpenBudgets,
  onOpenRecurring,
  onOpenGoals,
  onToast,
}: MoneyScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const accounts = useMoney((s) => s.accounts);
  const categories = useMoney((s) => s.categories);
  const amounts = useMoney((s) => s.amounts);
  const addCategory = useMoney((s) => s.addCategory);
  const addAccount = useMoney((s) => s.addAccount);
  const updateAccount = useMoney((s) => s.updateAccount);
  const archiveAccount = useMoney((s) => s.archiveAccount);
  const setAccountBalance = useMoney((s) => s.setAccountBalance);
  const pinScale = useMoney((s) => s.pinScale);
  const budgets = useMoney((s) => s.budgets);
  const recurring = useMoney((s) => s.recurring);
  const goalCount = useMoney((s) => s.goals?.length ?? 0);
  const confirmRecurring = useMoney((s) => s.confirmRecurring);
  const skipRecurring = useMoney((s) => s.skipRecurring);
  const undoRecurring = useMoney((s) => s.undoRecurring);
  const today = useToday();

  /*
   * The window, the direction and the account are the SHELL's — see the
   * prop. They start where the settings say; reading the settings live would
   * mean a section that snapped back to the month every time the settings screen
   * was visited, which is not what a default is.
   */
  const bars = useBarInsets();
  const currency = useSettings((s) => s.currencyCode);
  const units = useMoneyScale();
  const { interval, anchor, direction, accountId } = view;
  /* `setWindowInterval` and not `setInterval`: the short name SHADOWS the global
     one inside this component, so the first timer anybody ever adds to this file
     would silently call the window setter and fail in a way that looks like the
     picker misbehaving. */
  const setWindowInterval = (next: Interval) => onChangeWindow({ interval: next });
  const setAnchor = (next: string) => onChangeWindow({ anchor: next });
  const setDirection = (next: Direction) => onChangeWindow({ direction: next });
  const setAccountId = (next: ID | null) => onChangeWindow({ accountId: next });
  const [picking, setPicking] = useState(false);
  const [naming, setNaming] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);
  /** The `Accounts` sheet, from the row at the foot. */
  const [listingAccounts, setListingAccounts] = useState(false);
  /** The account whose `Archive…` is waiting on the danger confirm. */
  const [archivingAccount, setArchivingAccount] = useState<MoneyAccount | null>(null);
  const [renamingAccount, setRenamingAccount] = useState<MoneyAccount | null>(null);
  const [settingBalance, setSettingBalance] = useState(false);

  // Memoised: the balances memo below depends on it, and a new array every
  // render made that a pass over the whole money log on every render.
  const liveAccounts = useMemo(
    () => accounts.filter((account) => account.archivedAt === null),
    [accounts],
  );
  /*
   * The selected one, or the first — which covers both the first render and the
   * one after the selected account has been archived. The store guarantees at
   * least one live account, so this is never undefined in practice; the fallback
   * to `accounts[0]` is what makes that true for the type as well.
   */
  const account =
    liveAccounts.find((row) => row.id === accountId) ?? liveAccounts[0] ?? accounts[0];

  /* Every figure below reads THIS account's amounts and no others. */
  const mine = useMemo(() => inAccount(amounts, account.id), [amounts, account.id]);
  const balance = useMemo(() => balanceOfAccount(account, amounts), [account, amounts]);
  const totals = useMemo(() => totalsIn(mine, interval, anchor), [mine, interval, anchor]);
  const perCategory = useMemo(
    () => byCategory(mine, direction, interval, anchor),
    [mine, direction, interval, anchor],
  );
  /* This tab's categories only — the other direction's are another list. */
  const live = useMemo(() => categoriesFor(categories, direction), [categories, direction]);
  // `All time` has no next or previous window to step to.
  const steppable = interval !== 'all';
  /*
   * The day this window MEANS — where a new amount lands and where the ⟲ opens
   * the day list. Both questions have the same answer, and `lib/money.ts` argues
   * why it is not simply today. Recomputed per render rather than memoised: it
   * reads the clock, and a stale one would file tonight's taxi on yesterday.
   */
  const onDay = dayInWindow(interval, anchor, dayKey(new Date()));

  /*
   * M1 — each expense row's budget, for the MONTH the window's day falls in. A
   * day, a week or a month is read inside one month, so its rows can say how
   * that month's budget stands; a year or all of time has no one month to hold
   * a monthly figure against, so the budgets leave. Every account counts
   * (`lib/budgets.ts`), so a bar can be fuller than this pocket's figure.
   */
  const budgetMonth = parseDay(onDay);
  const budgetYear = budgetMonth?.getFullYear() ?? 0;
  const budgetMonthIndex = budgetMonth?.getMonth() ?? 0;
  const rowBudgets = useMemo(() => {
    const map = new Map<ID, BudgetStatus>();
    if (direction !== 'expense' || interval === 'year' || interval === 'all') return map;
    for (const budget of visibleBudgets(budgets ?? [], categories)) {
      map.set(
        budget.categoryId,
        budgetStatus(budget, amounts, budgetYear, budgetMonthIndex, today),
      );
    }
    return map;
  }, [amounts, budgetMonthIndex, budgetYear, budgets, categories, direction, interval, today]);
  /* The Budgets row: how many budgets are past 100% this month. Keyed on `today`
     (state that turns at midnight), not a clock read inside the memo: that one
     kept last month's count past the 1st until an amount happened to change. */
  const overCount = useMemo(() => {
    const now = parseDay(today) ?? new Date();
    return visibleBudgets(budgets ?? [], categories).filter(
      (budget) => budgetStatus(budget, amounts, now.getFullYear(), now.getMonth(), today).over,
    ).length;
  }, [amounts, budgets, categories, today]);
  const budgetCount = visibleBudgets(budgets ?? [], categories).length;

  /*
   * M2 — what is due, across EVERY account: a payment is a question about
   * the log, not about the pocket on screen, and its card names its own
   * account. Oldest first; the card asks about one at a time. A payment
   * whose account was archived is not asked about — there is nowhere live to
   * record it — until its editor moves it to one that is.
   */
  const due = useMemo(
    () =>
      dueList(
        (recurring ?? []).filter((item) => liveAccounts.some((row) => row.id === item.accountId)),
        today,
      ),
    [liveAccounts, recurring, today],
  );

  /* M3 — this account's month end, or nothing (too little history). */
  const forecast = useMemo(
    () =>
      monthEndForecast({
        accounts,
        amounts,
        recurring: recurring ?? [],
        accountId: account.id,
        today,
      }),
    [account.id, accounts, amounts, recurring, today],
  );
  const nameOfPayment = (item: RecurringPayment) =>
    item.name || categories.find((category) => category.id === item.categoryId)?.name || '';
  const confirmDue = (occurrence: DueOccurrence) => {
    // An amount is about to be written: pin the scale it is in (U25).
    pinScale(units);
    const written = confirmRecurring(occurrence.item.id, occurrence.date);
    if (!written) return;
    const { item, date } = occurrence;
    const amount = formatMoney(item.value, currency, units);
    const when = countsFor(item, date, lang) ?? formatShortDay(date, lang);
    onToast(t('{name} · {amount} recorded · {when}', { name: nameOfPayment(item), amount, when }), {
      label: t('Undo'),
      onPress: () => undoRecurring(item.id, date),
    });
  };
  const skipDue = (occurrence: DueOccurrence) => {
    const { item, date } = occurrence;
    skipRecurring(item.id, date);
    onToast(t('{name} skipped. Nothing was recorded.', { name: nameOfPayment(item) }), {
      label: t('Undo'),
      onPress: () => undoRecurring(item.id, date),
    });
  };

  /* "Where it went": the rows, the stacked bar over them, and the month's change. */
  const elapsed = monthElapsed(budgetYear, budgetMonthIndex, today);
  const rows = useMemo(
    () =>
      whereItWent({
        categories: live,
        totals: perCategory,
        budgets: rowBudgets,
        elapsed,
        direction,
        scale: units,
        lang,
      }),
    [direction, elapsed, lang, live, perCategory, rowBudgets, units],
  );
  const segments = useMemo(() => shareSegments(rows), [rows]);
  const change = useMemo(() => monthChange(mine, today), [mine, today]);

  /* Expense / Income: the nav bar's `Add`, on this account and this side. */
  const addOn = (side: Direction) => {
    const target = quickAddTarget(
      { ...view, accountId: account.id, direction: side },
      accounts,
      categories,
      dayKey(new Date()),
    );
    if (target) onAddAmount(target.categoryId, target.accountId, side, target.day);
  };
  const canTransfer = liveAccounts.length > 1;

  /* The bubble, and the balance card stepping back while it is up. */
  // Finance's own line: 240 is where the balance card has left the top bar, and
  // the 40 below it is the hysteresis every bubble keeps.
  const { visible: bubbleUp, onScroll, scrollRef, scrollToTop } = useBubbleOnScroll(240, 200);
  const heroRecede = useHeroRecede(bubbleUp);
  /* Every live account's balance, for the bubble — one pill each, never a sum. */
  const bubbleAccounts = useMemo(
    () =>
      liveAccounts.map((row) => ({
        id: row.id,
        name: row.name,
        glyph: row.glyph,
        balance: balanceOfAccount(row, amounts),
      })),
    [amounts, liveAccounts],
  );

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section="Expenses" />

      {/* Only `History` beside the title (3.1): the accounts moved to the
          chips' `+ Account` and the `Accounts` row at the foot, the AI coach to
          `Ask AI`. `dayInWindow` rather than the anchor: a month's anchor is its
          1st, and nobody reading September on the 18th means the 1st. */}
      <SectionTopBar
        title={t('Finance')}
        onOpenHistory={() => onOpenHistory(account.id, onDay)}
        historyLabel={t('Finance history')}
      />

      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: bars.top + 8,
          paddingBottom: bars.bottom,
          paddingHorizontal: gutter,
          gap: 18,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* The accounts. WRAPPING, not a horizontal scroll: a chip that runs
            out of room drops to a second line, where it is still visible. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {liveAccounts.map((row) => (
            <Chip
              key={row.id}
              label={row.name}
              selected={row.id === account.id}
              onPress={() => setAccountId(row.id)}
              accessibilityHint={t('Shows this account')}
            />
          ))}
          <Chip
            label={t('Account')}
            variant="dashed"
            onPress={() => setAddingAccount(true)}
            accessibilityLabel={t('Add account')}
          />
        </View>

        {/* THE HERO — the one number the screen is about. See the header. */}
        <Animated.View style={[{ gap: 4 }, heroRecede]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[typeScale.body, { flex: 1, color: palette.inkMuted }]}
            >
              {t('{name} balance', { name: account.name })}
            </Text>
            <TextButton
              label={t('Set balance')}
              align="start"
              onPress={() => setSettingBalance(true)}
              accessibilityLabel={t('Set what you have in {name}', { name: account.name })}
            />
          </View>
          <Pressable
            onPress={() => setSettingBalance(true)}
            accessibilityRole="button"
            accessibilityLabel={`${account.name}. ${formatMoney(balance, currency, units)}. ${t('Set what you have here.')}`}
            style={(state) => [
              pressedStyle(state),
              { flexDirection: 'row', alignItems: 'flex-end', gap: 8, alignSelf: 'flex-start' },
            ]}
          >
            {/* It ROLLS: a saved amount is seen landing on the number it moved. */}
            <RollingNumber
              value={formatValue(balance, units)}
              lineHeight={typeScale.amountHero.lineHeight}
              duration={900}
              style={[typeScale.amountHero, { color: palette.ink }]}
            />
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.uiMedium,
                fontSize: 18,
                lineHeight: 22,
                marginBottom: 8,
                color: palette.inkMuted,
              }}
            >
              {currency}
            </Text>
          </Pressable>
          {change !== null ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                typeScale.body,
                {
                  color: change > 0 ? palette.acc : palette.inkMuted,
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {describeMonthChange(change, units, lang)}
            </Text>
          ) : null}
          {/* M3 — labelled an estimate IN the line: the word is part of the figure. */}
          {forecast ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={[typeScale.label, { color: palette.inkMuted, fontVariant: ['tabular-nums'] }]}
            >
              {describeForecast(forecast, currency, units, lang)}
            </Text>
          ) : null}
        </Animated.View>

        {/* The four things you come here to do, each with its word under it. */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <QuickAction
            label={t('Expense')}
            icon="plus"
            tone="primary"
            onPress={() => addOn('expense')}
            accessibilityLabel={t('Add expense')}
          />
          <QuickAction
            label={t('Income')}
            icon="arrow-up"
            onPress={() => addOn('income')}
            accessibilityLabel={t('Add income')}
          />
          <QuickAction
            label={t('Transfer')}
            icon="transfer"
            disabled={!canTransfer}
            onPress={() => {
              tap();
              onTransfer(account.id, onDay);
            }}
            accessibilityLabel={t('Move money between accounts')}
            accessibilityHint={
              canTransfer ? undefined : t('Add a second account to move money between them')
            }
          />
          <QuickAction
            label={t('Ask AI')}
            icon="sparkle"
            tone="accent"
            onPress={() => onOpenAi()}
            accessibilityLabel={aiReady ? t('Open the AI coach') : t('Set up the AI coach')}
          />
        </View>

        {due.length > 0 ? (
          <DueCard
            occurrence={due[0]}
            name={nameOfPayment(due[0].item)}
            glyph={categories.find((row) => row.id === due[0].item.categoryId)?.glyph ?? '•'}
            accountName={accounts.find((row) => row.id === due[0].item.accountId)?.name ?? ''}
            more={due.length - 1}
            today={today}
            currency={currency}
            onConfirm={() => confirmDue(due[0])}
            onSkip={() => skipDue(due[0])}
            onMore={onOpenRecurring}
          />
        ) : null}

        {/* THE MONTH CARD: which window, which side, and the side's split. */}
        <Card>
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <NudgeChevron
                direction={-1}
                disabled={!steppable}
                onPress={() => setAnchor(shiftAnchor(interval, anchor, -1))}
                accessibilityLabel={t('Previous period')}
              />
              <Pressable
                onPress={() => setPicking(true)}
                accessibilityRole="button"
                accessibilityLabel={`${describeInterval(interval, anchor, lang)}. ${t('Change the time interval.')}`}
                style={(state) => [
                  pressedStyle(state),
                  {
                    flex: 1,
                    minHeight: 44,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.uiSemibold,
                    fontSize: 15,
                    lineHeight: 20,
                    color: palette.ink,
                    flexShrink: 1,
                  }}
                >
                  {describeInterval(interval, anchor, lang)}
                </Text>
                <Icon name="chevron-down" size={14} color={palette.inkMuted} />
              </Pressable>
              <NudgeChevron
                direction={1}
                disabled={!steppable}
                onPress={() => setAnchor(shiftAnchor(interval, anchor, 1))}
                accessibilityLabel={t('Next period')}
              />
            </View>

            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
              <SideHalf
                label={t('Spent')}
                value={totals.expenses}
                selected={direction === 'expense'}
                onPress={() => setDirection('expense')}
              />
              <SideHalf
                label={t('Earned')}
                value={totals.incomes}
                selected={direction === 'income'}
                onPress={() => setDirection('income')}
              />
            </View>

            <ShareBar segments={segments} />
          </View>
        </Card>

        {/* WHERE IT WENT — a row per category; a tap OPENS it (see the header). */}
        <View>
          <SectionHeading
            title={direction === 'expense' ? t('Where it went') : t('Where it came from')}
            caption={describeInterval(interval, anchor, lang)}
          />
          {rows.map((row) => (
            <CategoryRow
              key={row.id}
              row={row}
              currency={currency}
              onPress={() => onOpenCategory(row.id, account.id, interval, anchor)}
            />
          ))}
          <ListRow
            title={t('Add category')}
            accessibilityLabel={
              direction === 'expense' ? t('Add expense category') : t('Add income category')
            }
            icon="plus"
            onPress={() => setNaming(true)}
            divider={false}
          />
        </View>

        {/* THE PLANS — the rare doors, under the frequent ones. */}
        <View>
          <SectionHeading title={t('Plans')} />
          <ListRow
            title={t('Budgets')}
            glyph="◔"
            value={
              overCount > 0
                ? t('{n} over', { n: overCount })
                : budgetCount > 0
                  ? t('{n} set', { n: budgetCount })
                  : undefined
            }
            valueTone={overCount > 0 ? 'coral' : 'muted'}
            subtitle={budgetCount > 0 ? undefined : t('A monthly figure per category')}
            onPress={onOpenBudgets}
          />
          <ListRow
            title={t('Recurring payments')}
            glyph="↻"
            value={
              due.length > 0
                ? t('{n} due', { n: due.length })
                : (recurring ?? []).length > 0
                  ? String((recurring ?? []).length)
                  : undefined
            }
            valueTone={due.length > 0 ? 'accent' : 'muted'}
            subtitle={(recurring ?? []).length > 0 ? undefined : t('Rent, subscriptions')}
            onPress={onOpenRecurring}
          />
          <ListRow
            title={t('Savings goals')}
            glyph="◎"
            value={goalCount > 0 ? String(goalCount) : undefined}
            valueTone="muted"
            subtitle={goalCount > 0 ? undefined : t('A target for an account')}
            onPress={onOpenGoals}
          />
          <ListRow
            title={t('Accounts')}
            icon="accounts"
            value={String(liveAccounts.length)}
            valueTone="muted"
            subtitle={t('Rename, add or archive')}
            onPress={() => setListingAccounts(true)}
            divider={false}
          />
        </View>
      </ScrollView>

      {/* The balance, carried along once the hero has scrolled away. */}
      <BalanceBubble
        visible={bubbleUp}
        accounts={bubbleAccounts}
        selectedId={account.id}
        currency={currency}
        onSelect={(id) => setAccountId(id)}
        onTop={scrollToTop}
      />

      {picking ? (
        <Sheet title={t('Time interval')} onDismiss={() => setPicking(false)}>
          <View className="overflow-hidden rounded-surface bg-surface-alt">
            {INTERVALS.map((option, index) => (
              <View key={option}>
                {index > 0 ? <Separator inset={16} /> : null}
                <IntervalRow
                  label={intervalLabel(option, lang)}
                  detail={describeInterval(option, anchor, lang)}
                  selected={option === interval}
                  onPress={() => {
                    setWindowInterval(option);
                    setPicking(false);
                  }}
                />
              </View>
            ))}
          </View>
          <TextButton label={t('Cancel')} onPress={() => setPicking(false)} />
        </Sheet>
      ) : null}

      {settingBalance ? (
        <BalanceSheet
          title={`${account.glyph}  ${account.name}`}
          balance={balance}
          currency={currency}
          scale={units}
          onSave={(next) => {
            // The first write pins the scale the figure was typed in.
            pinScale(units);
            setAccountBalance(account.id, next);
            setSettingBalance(false);
          }}
          onDismiss={() => setSettingBalance(false)}
        />
      ) : null}

      {addingAccount ? (
        <CategoryEditorSheet
          title={t('Add account')}
          onSave={(name, glyph) => {
            const id = addAccount(name, glyph);
            // Land on what you just made — otherwise the only sign it worked is
            // one more chip in a row of them.
            if (id) setAccountId(id);
            setAddingAccount(false);
          }}
          onDismiss={() => setAddingAccount(false)}
        />
      ) : null}

      {/* THE ACCOUNTS SHEET — the `Accounts` row. Every live account, each
          opening its own edit sheet, and the way to add one. A list rather than
          a new screen: an account is a glyph, a name and a danger zone, and all
          three already fit the edit sheet. */}
      {listingAccounts ? (
        <Sheet title={t('Accounts')} onDismiss={() => setListingAccounts(false)}>
          <View className="overflow-hidden rounded-surface bg-surface-alt">
            {liveAccounts.map((row, index) => (
              <View key={row.id}>
                {index > 0 ? <Separator inset={16} /> : null}
                <SheetRow
                  label={`${row.glyph}  ${row.name}`}
                  detail={formatMoney(balanceOfAccount(row, amounts), currency, units)}
                  onPress={() => {
                    setListingAccounts(false);
                    setRenamingAccount(row);
                  }}
                />
              </View>
            ))}
            <Separator inset={16} />
            <SheetRow
              label={t('Add account')}
              onPress={() => {
                setListingAccounts(false);
                setAddingAccount(true);
              }}
            />
          </View>
          <TextButton label={t('Cancel')} onPress={() => setListingAccounts(false)} />
        </Sheet>
      ) : null}

      {/* The account's OWN surface: its name and glyph, then its danger zone.
          `Archive` only while another account is live — every amount names an
          account, so the last one has nowhere to hand its money to. It asks
          first, like archiving a category. */}
      {renamingAccount ? (
        <CategoryEditorSheet
          title={t('Edit account')}
          name={renamingAccount.name}
          glyph={renamingAccount.glyph}
          onSave={(name, glyph) => {
            updateAccount(renamingAccount.id, { name, glyph });
            setRenamingAccount(null);
          }}
          onDismiss={() => setRenamingAccount(null)}
          footer={
            canArchiveAccount(liveAccounts.length) ? (
              <DangerZone
                onArchive={() => {
                  const held = renamingAccount;
                  setRenamingAccount(null);
                  setArchivingAccount(held);
                }}
              />
            ) : null
          }
        />
      ) : null}

      {archivingAccount ? (
        <ConfirmSheet
          tone="danger"
          title={t('Archive “{name}”?', { name: archivingAccount.name })}
          body={t('It leaves the row. Everything recorded in it stays recorded.')}
          confirmLabel={t('Archive it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            const held = archivingAccount;
            setArchivingAccount(null);
            archiveAccount(held.id);
            if (held.id === accountId) setAccountId(null);
          }}
          onCancel={() => setArchivingAccount(null)}
        />
      ) : null}

      {naming ? (
        <CategoryEditorSheet
          title={direction === 'expense' ? t('Add expense category') : t('Add income category')}
          onSave={(name, glyph) => {
            addCategory(name, glyph, direction);
            setNaming(false);
          }}
          onDismiss={() => setNaming(false)}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * One of the four round actions: a 52 dp circle and its word under it, the
 * whole column the target. `primary` is the gradient (the thing done most),
 * `accent` the tinted AI, the rest the soft fill. A disabled one stays where it
 * is at 40%: a row that loses a member when an account is archived is a row
 * whose buttons move under the thumb.
 */
function QuickAction({
  label,
  icon,
  tone = 'neutral',
  disabled = false,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  icon: IconName;
  tone?: 'primary' | 'neutral' | 'accent';
  disabled?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}) {
  const fg = tone === 'primary' ? palette.onAcc : tone === 'accent' ? palette.acc : palette.ink;
  return (
    <BubblePressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      radius={18}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={(state) => [
        pressedStyle(state),
        {
          flex: 1,
          minWidth: 0,
          alignItems: 'center',
          gap: 6,
          paddingVertical: 2,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor:
            tone === 'accent' ? tint(0.14) : tone === 'neutral' ? soft.fillStrong : undefined,
        }}
      >
        {tone === 'primary' ? <GradientFill radius={26} /> : null}
        <Icon name={icon} size={22} color={fg} />
      </View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={[typeScale.label, { color: palette.inkSoft }]}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * One half of `Spent | Earned`: its word and its total. The chosen half is the
 * filled one (tint with a tint edge, its word in `acc`); the other is flat and
 * muted. Neither side is good or bad — the colour means "the rows are this".
 */
function SideHalf({
  label,
  value,
  selected,
  onPress,
}: {
  label: string;
  value: number;
  selected: boolean;
  onPress: () => void;
}) {
  const units = useMoneyScale();
  const figure = formatValue(value, units);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label} ${figure}`}
      style={(state) => [
        pressedStyle(state),
        {
          flex: 1,
          minHeight: 56,
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderRadius: 14,
          borderWidth: 1,
          backgroundColor: selected ? tint(0.14) : 'transparent',
          borderColor: selected ? tint(0.32) : soft.edge,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={[typeScale.label, { color: selected ? palette.acc : palette.inkMuted }]}
      >
        {label}
      </Text>
      <RollingNumber
        value={figure}
        lineHeight={typeScale.amount.lineHeight}
        duration={800}
        containerStyle={{ marginTop: 2 }}
        style={[typeScale.amount, { color: selected ? palette.ink : palette.inkSoft }]}
      />
    </Pressable>
  );
}

/** The theme's three stops for the three largest categories; the rest is grey. */
function rankColor(rank: number | null): string {
  if (rank === 0) return palette.c1;
  if (rank === 1) return palette.c2;
  if (rank === 2) return palette.c3;
  return 'rgba(236,241,238,0.55)';
}

/**
 * The side's split as one 6 dp bar: the top three in the theme's stops, then
 * the rest. A track alone when nothing was recorded. Decorative to a screen
 * reader — the rows say the same in words.
 */
function ShareBar({ segments }: { segments: ReturnType<typeof shareSegments> }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
        flexDirection: 'row',
        gap: 2,
        backgroundColor: segments.length === 0 ? soft.track : 'transparent',
      }}
    >
      {segments.map((segment) => (
        <View
          key={segment.key}
          style={{
            flex: segment.fraction,
            backgroundColor:
              segment.rank === null ? 'rgba(236,241,238,0.18)' : rankColor(segment.rank),
          }}
        />
      ))}
    </View>
  );
}

/**
 * A "Where it went" row: the category's emoji tile, name and figure, then the
 * bar and its note. The whole row opens the category (the `›` says so).
 */
function CategoryRow({
  row,
  currency,
  onPress,
}: {
  row: WhereRow;
  currency: string;
  onPress: () => void;
}) {
  const t = useT();
  const units = useMoneyScale();
  const noteColor =
    row.noteTone === 'coral' ? danger : row.noteTone === 'accent' ? palette.acc : palette.inkMuted;
  return (
    <ListRow
      title={row.name}
      glyph={row.glyph}
      value={formatValue(row.total, units)}
      valueTone={row.total > 0 ? 'default' : 'muted'}
      onPress={onPress}
      accessibilityLabel={`${row.name}, ${formatMoney(row.total, currency, units)}, ${row.note}`}
      accessibilityHint={t('Opens the category')}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <ProgressBar
            fraction={row.fraction}
            tick={row.tick ?? undefined}
            over={row.over}
            color={row.budgeted ? palette.acc : rankColor(row.rank)}
          />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={[
            typeScale.micro,
            { width: 92, textAlign: 'right', color: noteColor, fontVariant: ['tabular-nums'] },
          ]}
        >
          {row.note}
        </Text>
      </View>
    </ListRow>
  );
}

/**
 * The "Due today" card (M2): one occurrence, oldest first, and the two answers.
 * `Confirm` is the filled one — it is what usually happened — and the skip the
 * outlined one. Neither is destructive and both have an Undo, so neither asks
 * first. A catch-up of several shows `+N more due`, which opens the list.
 */
function DueCard({
  occurrence,
  name,
  glyph,
  accountName,
  more,
  today,
  currency,
  onConfirm,
  onSkip,
  onMore,
}: {
  occurrence: DueOccurrence;
  name: string;
  glyph: string;
  accountName: string;
  more: number;
  today: string;
  currency: string;
  onConfirm: () => void;
  onSkip: () => void;
  onMore: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const units = useMoneyScale();
  const { item, date } = occurrence;
  const detail = [
    accountName,
    describeSchedule(item.schedule, lang).toLowerCase(),
    countsFor(item, date, lang),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card tone="accent">
      <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, { color: palette.acc }]}>
        {dueWord(date, today, lang)}
      </Text>
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={1.3}
        style={[typeScale.h2, { marginTop: 4, color: palette.ink }]}
      >
        {`${glyph} ${name} · ${formatMoney(item.value, currency, units)}`}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        style={[typeScale.label, { marginTop: 2, color: palette.inkMuted }]}
      >
        {detail}
      </Text>
      <View style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton label={t('Confirm')} onPress={onConfirm} />
        </View>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            label={skipLabel(item.schedule, lang)}
            onPress={onSkip}
            size="large"
            fullWidth
          />
        </View>
      </View>
      {more > 0 ? (
        <TextButton label={t('+{n} more due', { n: more })} onPress={onMore} align="start" />
      ) : null}
    </Card>
  );
}

/**
 * A period chevron that nudges 3 dp the way it steps, under the finger — the
 * smallest possible "this moves the window that way". Gone (but still holding
 * its place) on `All time`, which has nowhere to step.
 */
function NudgeChevron({
  direction,
  disabled,
  onPress,
  accessibilityLabel,
}: {
  direction: -1 | 1;
  disabled: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const scale = useMotionScale();
  const nudge = useRef(new Animated.Value(0)).current;
  const to = (value: number) =>
    Animated.timing(nudge, {
      toValue: value,
      duration: motion.press * scale,
      easing: curve(motion.ease),
      useNativeDriver: true,
    }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(direction * 3)}
      onPressOut={() => to(0)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={{ transform: [{ translateX: nudge }] }}>
        {disabled ? null : (
          <Icon
            name={direction < 0 ? 'chevron-left' : 'chevron-right'}
            size={20}
            color={palette.inkMuted}
          />
        )}
      </Animated.View>
    </Pressable>
  );
}

/** A row on the Accounts sheet: a label, a muted line under it, and a `›`. */
function SheetRow({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      style={pressedStyle}
      className="h-row-lg flex-row items-center px-lg"
    >
      <View className="flex-1 pr-md">
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[typeScale.body, { fontFamily: fonts.uiMedium, color: palette.ink }]}
        >
          {label}
        </Text>
        {detail ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[
              typeScale.label,
              { marginTop: 2, color: palette.inkMuted, fontVariant: ['tabular-nums'] },
            ]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-right" size={16} color={palette.inkFaint} />
    </Pressable>
  );
}

/**
 * A row of the interval sheet: the same geometry as `SheetRow`, carrying a
 * CHOICE — a ✓ on the selected one, in a radio group, no `›`. The detail line is
 * what the screen will say once it is chosen, so the sheet is a preview.
 */
function IntervalRow({
  label,
  detail,
  selected,
  onPress,
}: {
  label: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${detail}`}
      style={pressedStyle}
      className="h-row-lg flex-row items-center px-lg"
    >
      <View className="flex-1">
        <Text
          style={[
            typeScale.body,
            {
              fontFamily: selected ? fonts.uiSemibold : fonts.ui,
              color: selected ? palette.acc : palette.ink,
            },
          ]}
        >
          {label}
        </Text>
        <Text style={[typeScale.label, { color: palette.inkMuted, fontVariant: ['tabular-nums'] }]}>
          {detail}
        </Text>
      </View>
      {selected ? <Icon name="check" size={16} color={palette.acc} /> : null}
    </Pressable>
  );
}
