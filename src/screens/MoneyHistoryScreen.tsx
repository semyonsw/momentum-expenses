/**
 * MoneyHistoryScreen — the past of ONE account: a chart, where it went, a day.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                                       │
 *   │ History                                      │
 *   │ Cash                                         │
 *   │ [  Day  |  Calendar  |  Categories  ]        │
 *   │ [ Expenses | Incomes ]                       │
 *   │ ( 1W  1M  3M  1Y  All )                      │
 *   │ ▮ Spent per day   ━ Balance                  │
 *   │  ╱╲    ╱╲  ━━━━━━━━━━●                       │
 *   │ ╱  ╲__╱  ╲___                                │
 *   │ 36,400 spent · 1,213 a day on average        │
 *   │ Top categories                               │
 *   │ 🚌 Transport                10,300           │
 *   │    ▬▬▬▬▬▬▬▬▬▬────────────────────   36%      │
 *   │ 16 December           ‹ 15 Dec   17 Dec ›    │
 *   │ ┌ 🚌 Transport                −400 AMD ›  ┐  │
 *   │ │    taxi to the gym                      │  │
 *   │ └─────────────────────────────────────────┘  │
 *   │ Spent 400 · received 0             [Today]   │
 *   │ 📖 Monthly recap                           › │
 *   │ ✦ Insights                       2 found   › │
 *   │ ⚙ Finance settings                         › │
 *   └──────────────────────────────────────────────┘
 *
 * ── 3.1: ONE CHART, AND THE DAY UNDER IT ──────────────────────────────────
 *
 * 3.0 opened on the day list, then two fixed-width charts each under its own
 * kicker and paragraph, then the shares. The redesign (History.dc.html) reads
 * top-down as a zoom: the shape of the range, which categories made it, then one
 * day of it in full. The two charts became one (`TrendChart`, the reasons are in
 * `lib/moneyHistoryChart.ts`), the two rows of chips became two `Segmented`
 * tracks, and the paragraphs that explained the chart went: the legend names
 * both lines and the summary says the numbers.
 *
 * ── THE DAY CARD IS WHERE A NOTE FINALLY GETS READ ────────────────────────
 *
 * Every amount can carry a sentence saying what it was for, and for three
 * releases the only place one appeared was inside one category's own list. The
 * day card is that Tuesday whole: every category, both directions, in the order
 * the amounts were written down, each with its note on a line of its own.
 *
 * It does NOT follow the Expenses | Incomes switch. That picks which area is
 * drawn; a day is not a direction, and hiding the morning's income behind a
 * switch meant for a chart would make the day's own total unreadable.
 *
 * ── MONEY IN AND OUT, WITHOUT RED AND GREEN ───────────────────────────────
 *
 * 3.0 painted this screen alone in `moneyTone` red and green. 3.1 spends one
 * accent: money out is ink with a minus, money in is the accent with a plus —
 * the sign carries the direction for a colour-blind reading and the accent says
 * "this one is good news" without a second hue. A transfer's halves stay ink
 * even inbound: moving money between your own pockets is neither.
 *
 * ── THE WINDOW AND THE RANGE ARE STILL TWO QUESTIONS ──────────────────────
 *
 * Finance's `‹ September ›` is a FILTER — how much this month — and everything
 * here is a SERIES — is it going up. The account came with the tap, because a
 * chart whose total disagrees with the screen it was opened from is a chart
 * nobody can use. The range is seeded from the setting and then owned here: a
 * glance at the year must not silently change what tomorrow opens on.
 *
 * ── DAY | CALENDAR | CATEGORIES ───────────────────────────────────────────
 *
 * `Calendar` is a month as squares (`components/MoneyCalendar`), and its `Open
 * this day` lands back on `Day` at the day tapped. `Categories` is the hand-
 * picked question: tick categories, pick a period, read what went out and came
 * in. Every rule is `lib/moneyFilter.ts`; this draws it.
 *
 * The view, the day and the filter are held ON THE ROUTE: a row opens the amount
 * editor, a pushed route that replaces this screen, and coming back with every
 * tick reset would undo the question the user had just built.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { BubblePressable } from '../components/bubbles';
import { SecondaryButton, TextButton } from '../components/buttons';
import { DayPicker } from '../components/DayPicker';
import { Icon } from '../components/Icon';
import { MoneyCalendar } from '../components/MoneyCalendar';
import { pressedStyle } from '../components/motion';
import { Pressable } from '../components/Pressable';
import { ScreenHeader } from '../components/ScreenHeader';
import { SettingsFootRow } from '../components/SettingsFootRow';
import { TrendChart, TrendLegend } from '../components/TrendChart';
import { Card, Chip, ListRow, ProgressBar, SectionHeading, Segmented } from '../components/ui';
import { useInsights } from '../hooks/useInsights';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT, type Translate } from '../hooks/useT';
import { useWrapped } from '../hooks/useWrapped';
import { formatLongDay, formatMonth, formatShortDay, shiftDay } from '../lib/days';
import { tap } from '../lib/feedback';
import {
  amountsOnDay,
  describeCount,
  formatMoney,
  formatValue,
  inAccount,
  type Amount,
  type Direction,
  type MoneyAccount,
  type MoneyCategory,
} from '../lib/money';
import {
  defaultCustomPeriod,
  filterableCategories,
  filterAmounts,
  isTicked,
  periodBounds,
  summarizeFiltered,
  toggleTicks,
  type CategoryFilter,
} from '../lib/moneyFilter';
import {
  axisLabel,
  bucketWord,
  dayHeading,
  HISTORY_RANGE_SHORT,
  HISTORY_RANGE_SPOKEN,
  shortDay,
} from '../lib/moneyHistoryChart';
import {
  categoryShares,
  moneyBalanceSeries,
  moneyTrendSeries,
  summarizeMoneyTrend,
} from '../lib/moneyTrends';
import { noteFolds } from '../lib/noteFold';
import { TREND_RANGES, type TrendRange } from '../lib/trends';
import { lastMonth, wrappedEntry, yearlyWrappedOffer, type WrappedPeriod } from '../lib/wrapped';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import { fonts, palette, touchMin, typeScale } from '../theme/tokens';
import type { ID } from '../types/models';

/*
 * Functions rather than constants, because the labels pass through `t()`: the
 * one place every visible string goes, which a test can grep.
 */
function directions(t: Translate) {
  return [
    { value: 'expense' as const, label: t('Expenses') },
    { value: 'income' as const, label: t('Incomes') },
  ];
}

export type MoneyHistoryView = 'day' | 'calendar' | 'categories';

function views(t: Translate) {
  return [
    { value: 'day' as const, label: t('Day') },
    { value: 'calendar' as const, label: t('Calendar') },
    { value: 'categories' as const, label: t('Categories') },
  ];
}

function ranges(t: Translate) {
  return TREND_RANGES.map((range) => ({ value: range, label: t(HISTORY_RANGE_SHORT[range]) }));
}

/** Money out is ink with a minus, money in the accent with a plus — see the header. */
function signed(value: string, direction: Direction): string {
  return direction === 'income' ? `+${value}` : `−${value}`;
}

const MUTED_LINE = {
  fontFamily: fonts.ui,
  fontSize: 13,
  lineHeight: 18,
  color: palette.inkMuted,
  fontVariant: ['tabular-nums' as const],
};

export function MoneyHistoryScreen({
  account,
  day,
  onChangeDay,
  view,
  onChangeView,
  filter,
  onChangeFilter,
  onBack,
  onOpenAmount,
  onOpenSettings,
  onOpenWrapped,
  onOpenInsights,
}: {
  /** The account the history was opened for. Every line here is drawn from it alone. */
  account: MoneyAccount;
  /**
   * The day the money screen was anchored on. Not `today`: stepping back three
   * days and then opening the history is a question about THOSE three days ago.
   */
  day: string;
  /**
   * The day card moved. HELD BY THE SHELL, on this screen's route: a row opens
   * the amount editor, which replaces this screen, so a `useState` here would
   * re-seed the day from Finance on the way back.
   *
   * `view` moves the tab in the SAME route write: the calendar's `Open this day`
   * changes both, and two writes from one render would each start from the old
   * route, so the second would put the day back.
   */
  onChangeDay: (day: string, view?: MoneyHistoryView) => void;
  /** Day | Calendar | Categories — on the route, for the reason `day` is. */
  view: MoneyHistoryView;
  onChangeView: (view: MoneyHistoryView) => void;
  /** The categories view's ticks and period — on the route, the same way. */
  filter: CategoryFilter;
  onChangeFilter: (filter: CategoryFilter) => void;
  onBack: () => void;
  /** A row of the day card, opened in the editor it was written in. */
  onOpenAmount: (amountId: ID) => void;
  /** `Finance settings ›` at the foot (U24). */
  onOpenSettings?: () => void;
  /** X1: open a Wrapped. Absent = no recap row at the foot. */
  onOpenWrapped?: (period: WrappedPeriod) => void;
  /** X2: Insights, at the foot under the recap. */
  onOpenInsights?: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const categories = useMoney((s) => s.categories);
  const all = useMoney((s) => s.amounts);
  const amounts = useMemo(() => inAccount(all, account.id), [all, account.id]);
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();
  const opensOn = useSettings((s) => s.moneyTrendRange);
  const [range, setRange] = useState<TrendRange>(opensOn);
  const [direction, setDirection] = useState<Direction>(
    () => useSettings.getState().moneyDefaultDirection,
  );
  /* State that turns at midnight, so `Today` and the chart's right edge move too. */
  const today = useToday();

  const dayRows = useMemo(() => amountsOnDay(amounts, day), [amounts, day]);
  const dayTotals = useMemo(
    () =>
      dayRows.reduce(
        (sums, row) => ({
          spent: sums.spent + (row.direction === 'expense' ? row.value : 0),
          received: sums.received + (row.direction === 'income' ? row.value : 0),
        }),
        { spent: 0, received: 0 },
      ),
    [dayRows],
  );
  const series = useMemo(
    () => moneyTrendSeries(amounts, direction, range, today, lang),
    [amounts, direction, lang, range, today],
  );
  const balanceLine = useMemo(
    () => moneyBalanceSeries(amounts, range, today, lang, account.opening),
    [account.opening, amounts, lang, range, today],
  );
  const trend = useMemo(() => summarizeMoneyTrend(series), [series]);
  const shares = useMemo(
    () => categoryShares(amounts, direction, range, today),
    [amounts, direction, range, today],
  );
  const namesById = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category])),
    [categories],
  );
  const axisLabels = useMemo(() => series.map((point) => axisLabel(point.key)), [series]);

  const money = (value: number) => formatMoney(value, currency, scale);
  const figure = (value: number) => formatValue(value, scale);
  const perDay = bucketWord(range) === 'day';
  const income = direction === 'income';
  const areaLabel = income
    ? perDay
      ? t('Received per day')
      : t('Received per month')
    : perDay
      ? t('Spent per day')
      : t('Spent per month');
  const summary = t(
    income
      ? perDay
        ? '{total} received · {average} a day on average'
        : '{total} received · {average} a month on average'
      : perDay
        ? '{total} spent · {average} a day on average'
        : '{total} spent · {average} a month on average',
    { total: figure(trend.total), average: figure(trend.average) },
  );
  const balanceEnd = balanceLine.length > 0 ? balanceLine[balanceLine.length - 1].value : null;
  const chartLabel = [
    `${areaLabel}. ${summary}.`,
    trend.peak
      ? t('Most on {label}, {value}.', { label: trend.peak.label, value: money(trend.peak.value) })
      : '',
    balanceEnd !== null ? t('Balance ends at {value}.', { value: money(balanceEnd) }) : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader title={t('History')} subtitle={account.name} onBack={onBack}>
        <View style={{ marginTop: 16 }}>
          <Segmented
            options={views(t)}
            value={view}
            onChange={onChangeView}
            accessibilityLabel={t('The day, the calendar or the categories')}
          />
        </View>
      </ScreenHeader>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {view === 'calendar' ? (
          <MoneyCalendar
            amounts={all}
            accountId={account.id}
            categories={categories}
            currency={currency}
            scale={scale}
            today={today}
            day={day}
            onOpenDay={(picked) => {
              tap();
              onChangeDay(picked, 'day');
            }}
          />
        ) : view === 'categories' ? (
          <CategoriesView
            amounts={amounts}
            categories={categories}
            currency={currency}
            today={today}
            filter={filter}
            onChangeFilter={onChangeFilter}
            onOpenAmount={onOpenAmount}
          />
        ) : (
          <>
            {/* THE CHART: which line, over what range, then the line. */}
            <View style={{ gap: 12 }}>
              <Segmented
                size="compact"
                options={directions(t)}
                value={direction}
                onChange={setDirection}
                accessibilityLabel={t('Expenses or incomes')}
              />
              <Segmented
                size="compact"
                options={ranges(t)}
                value={range}
                onChange={setRange}
                accessibilityLabel={`${t('Range')}: ${t(HISTORY_RANGE_SPOKEN[range])}`}
              />

              {series.length >= 2 && trend.total > 0 ? (
                <>
                  <View style={{ marginTop: 4 }}>
                    <TrendLegend areaLabel={areaLabel} lineLabel={t('Balance')} />
                  </View>
                  <TrendChart
                    points={series}
                    balance={balanceLine}
                    axisLabels={axisLabels}
                    accessibilityLabel={chartLabel}
                  />
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[MUTED_LINE, { fontSize: 15, lineHeight: 20 }]}
                  >
                    {summary}
                  </Text>
                </>
              ) : (
                <Card>
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[typeScale.body, { color: palette.inkMuted }]}
                  >
                    {income
                      ? t('No incomes in this range yet.')
                      : t('No spending in this range yet.')}
                  </Text>
                </Card>
              )}
            </View>

            {/* WHERE IT WENT: the five biggest, each a share of the range. */}
            {shares.length > 0 && trend.total > 0 ? (
              <View style={{ marginTop: 28 }}>
                <SectionHeading title={t('Top categories')} />
                {shares.slice(0, 5).map((share, index, shown) => (
                  <ListRow
                    key={share.categoryId}
                    glyph={namesById[share.categoryId]?.glyph ?? '•'}
                    title={namesById[share.categoryId]?.name ?? t('Archived')}
                    value={figure(share.value)}
                    divider={index < shown.length - 1}
                    accessibilityLabel={`${namesById[share.categoryId]?.name ?? t('Archived')}, ${money(share.value)}, ${share.percent}%`}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <ProgressBar fraction={share.percent / 100} />
                      </View>
                      <Text
                        maxFontSizeMultiplier={1.3}
                        style={[
                          MUTED_LINE,
                          { fontFamily: fonts.num, minWidth: 34, textAlign: 'right' },
                        ]}
                      >
                        {`${share.percent}%`}
                      </Text>
                    </View>
                  </ListRow>
                ))}
              </View>
            ) : null}

            {/* THE DAY. Both directions, every category, and the note on its own
            line. The steps move ONE day and say which; `Today` is the way back
            from a walk into last month. */}
            <View style={{ marginTop: 28 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[typeScale.h2, { color: palette.ink, flex: 1 }]}
                >
                  {dayHeading(day, today)}
                </Text>
                <StepButton
                  label={shortDay(shiftDay(day, -1))}
                  side="back"
                  accessibilityLabel={t('The day before, {day}', {
                    day: formatLongDay(shiftDay(day, -1), lang),
                  })}
                  onPress={() => onChangeDay(shiftDay(day, -1))}
                />
                <StepButton
                  label={shortDay(shiftDay(day, 1))}
                  side="forward"
                  accessibilityLabel={t('The day after, {day}', {
                    day: formatLongDay(shiftDay(day, 1), lang),
                  })}
                  onPress={() => onChangeDay(shiftDay(day, 1))}
                />
              </View>

              {dayRows.length > 0 ? (
                <Card style={{ marginTop: 6, paddingVertical: 4 }}>
                  {dayRows.map((row, index) => (
                    <DayRow
                      key={row.id}
                      amount={row}
                      category={namesById[row.categoryId] ?? null}
                      currency={currency}
                      divider={index < dayRows.length - 1}
                      onPress={() => onOpenAmount(row.id)}
                    />
                  ))}
                </Card>
              ) : (
                <Card style={{ marginTop: 6 }}>
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[typeScale.body, { color: palette.inkMuted }]}
                  >
                    {t('Nothing recorded on this day.')}
                  </Text>
                </Card>
              )}

              <View
                style={{
                  marginTop: 8,
                  minHeight: touchMin,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={[MUTED_LINE, { flex: 1, color: palette.inkFaint }]}
                >
                  {dayRows.length > 0
                    ? t('Spent {spent} · received {received}', {
                        spent: figure(dayTotals.spent),
                        received: figure(dayTotals.received),
                      })
                    : ''}
                </Text>
                {day !== today ? (
                  <SecondaryButton
                    label={t('Today')}
                    accessibilityLabel={t('Go to today')}
                    onPress={() => {
                      tap();
                      onChangeDay(today);
                    }}
                  />
                ) : null}
              </View>
            </View>
          </>
        )}

        {/* The doors out: the recap, the patterns, the settings. Last, and quiet. */}
        {onOpenWrapped || onOpenInsights || onOpenSettings ? (
          <View style={{ marginTop: 24, borderTopWidth: 1, borderTopColor: palette.hairline }}>
            {onOpenWrapped ? <RecapRows onOpen={onOpenWrapped} /> : null}
            {onOpenInsights ? <InsightsRow onPress={onOpenInsights} /> : null}
            {onOpenSettings ? (
              <SettingsFootRow
                sectionLabel={t('Finance settings')}
                onPress={onOpenSettings}
                divider={false}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * `‹ 15 Dec` / `17 Dec ›` — a step that says where it lands, 44 tall. The date
 * IS the label: a bare chevron was the one unlabelled control left on the page.
 */
function StepButton({
  label,
  side,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  side: 'back' | 'forward';
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const back = side === 'back';
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        pressedStyle(state),
        {
          height: touchMin,
          paddingLeft: back ? 6 : 10,
          paddingRight: back ? 10 : 6,
          marginRight: back ? 0 : -8,
          borderRadius: 9999,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
        },
      ]}
    >
      {back ? <Icon name="chevron-left" size={16} color={palette.inkSoft} /> : null}
      <Text
        maxFontSizeMultiplier={1.2}
        style={{
          fontFamily: fonts.uiMedium,
          fontSize: 14,
          lineHeight: 18,
          color: palette.inkSoft,
          fontVariant: ['tabular-nums'],
        }}
      >
        {label}
      </Text>
      {back ? null : <Icon name="chevron-right" size={16} color={palette.inkSoft} />}
    </BubblePressable>
  );
}

/**
 * Last month's recap at any time, and the year's in its window — one row each,
 * and none for a period with nothing in it (`useWrapped` is null then), so the
 * row never opens an empty story.
 */
function RecapRows({ onOpen }: { onOpen: (period: WrappedPeriod) => void }) {
  const today = useToday();
  const year = yearlyWrappedOffer(today);
  return (
    <>
      <RecapRow period={lastMonth(today)} onOpen={onOpen} />
      {year ? <RecapRow period={year} onOpen={onOpen} /> : null}
    </>
  );
}

function RecapRow({
  period,
  onOpen,
}: {
  period: WrappedPeriod;
  onOpen: (period: WrappedPeriod) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const view = useWrapped(period);
  if (!view) return null;
  const { title, detail } = wrappedEntry(period, view.cards.length, lang);
  return (
    <ListRow
      icon="calendar"
      color={palette.acc}
      title={period.kind === 'year' ? t('Yearly recap') : t('Monthly recap')}
      subtitle={`${title} · ${detail}`}
      onPress={() => onOpen(period)}
    />
  );
}

/** `Insights · 2 found` — the count is `useInsights`' own, so it never over-promises. */
function InsightsRow({ onPress }: { onPress: () => void }) {
  const t = useT();
  const found = useInsights().length;
  return (
    <ListRow
      icon="sparkle"
      color={palette.acc}
      title={t('Insights')}
      value={found > 0 ? t('{n} found', { n: found }) : t('None yet')}
      valueTone="muted"
      onPress={onPress}
    />
  );
}

/**
 * ONE AMOUNT — the glyph, the category, the signed amount, and the NOTE.
 *
 * The note is why this row exists: it was written at the till and is the only
 * record of what the 2,600 was. So it is a LINE OF ITS OWN, one line while
 * folded; a note one line cannot hold (`lib/noteFold.ts`) gets a `More` that
 * unfolds it IN PLACE. In place, not in the editor: reading what it was is not
 * the same intent as correcting it, and the row's own tap still opens the
 * editor. 3.0's fold was a bare ⌄; it is a word now, like every other control.
 *
 * A row with no note says `no note` rather than collapsing: an amount nobody
 * explained is a fact about that amount, and rows that change height on it are
 * harder to scan.
 */
function DayRow({
  amount,
  category,
  currency,
  dated = false,
  divider,
  onPress,
}: {
  amount: Amount;
  /** Null once the category has been archived — the amount outlives it. */
  category: MoneyCategory | null;
  currency: string;
  /** Print the amount's day (or month) under the name — for lists that span weeks. */
  dated?: boolean;
  divider: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const scale = useMoneyScale();
  const [open, setOpen] = useState(false);
  const note = amount.note.trim();
  const folds = noteFolds(note);
  const name = category?.name ?? t('Archived');
  const income = amount.direction === 'income';
  /* A transfer's half is money moved between your own pockets: ink, both ways. */
  const moved = amount.transferId !== undefined;
  const value = signed(formatMoney(amount.value, currency, scale), amount.direction);
  const when = dated
    ? amount.when.kind === 'day'
      ? formatShortDay(amount.when.date, lang)
      : `${formatMonth(amount.when.year, amount.when.month, lang)} · ${t('whole month')}`
    : null;
  return (
    <ListRow
      glyph={category?.glyph ?? '•'}
      title={name}
      value={value}
      valueTone={income && !moved ? 'accent' : 'default'}
      divider={divider}
      onPress={onPress}
      accessibilityLabel={`${name}. ${income ? t('Income') : t('Expense')} ${formatMoney(amount.value, currency, scale)}. ${when ? `${when}. ` : ''}${note === '' ? t('no note') : note}`}
    >
      <View style={{ gap: 2 }}>
        {when ? (
          <Text maxFontSizeMultiplier={1.3} style={[MUTED_LINE, { color: palette.inkFaint }]}>
            {when}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Text
            numberOfLines={open ? undefined : 1}
            maxFontSizeMultiplier={1.3}
            style={[MUTED_LINE, { flex: 1 }, note === '' ? { color: palette.inkFaint } : null]}
          >
            {note === '' ? t('no note') : note}
          </Text>
          {folds ? (
            <Pressable
              onPress={() => {
                tap();
                setOpen((was) => !was);
              }}
              hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={open ? t('Show less of the note') : t('Show the whole note')}
              style={pressedStyle}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={{
                  fontFamily: fonts.uiMedium,
                  fontSize: 13,
                  lineHeight: 18,
                  color: palette.acc,
                }}
              >
                {open ? t('Less') : t('More')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </ListRow>
  );
}

/** How many amounts the categories list draws before asking to show more. */
const LIST_PAGE = 100;

/**
 * THE CATEGORIES VIEW — pick a period, tick categories, read the result.
 *
 * Top to bottom in the order the question is asked: WHEN (the chart's five
 * ranges, or `Custom dates`), WHICH (a checkbox per category, expenses and
 * incomes in two cards, each card's first row ticking all of it), then the
 * ANSWER — out and in, a row per category, and every amount, newest first,
 * opening in the editor like the day card's rows.
 *
 * The list draws a hundred at a time: `All` with everything ticked is the whole
 * log, and a ScrollView of thousands of rows is a frozen screen.
 */
function CategoriesView({
  amounts,
  categories,
  currency,
  today,
  filter,
  onChangeFilter,
  onOpenAmount,
}: {
  /** This account's amounts — the lib does not filter by account. */
  amounts: readonly Amount[];
  categories: readonly MoneyCategory[];
  currency: string;
  today: string;
  filter: CategoryFilter;
  onChangeFilter: (filter: CategoryFilter) => void;
  onOpenAmount: (amountId: ID) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const scale = useMoneyScale();
  const [editing, setEditing] = useState<'from' | 'to' | null>(null);
  const [shown, setShown] = useState(LIST_PAGE);

  const groups = useMemo(() => filterableCategories(categories, amounts), [categories, amounts]);
  const every = useMemo(
    () => [...groups.expense, ...groups.income].map((category) => category.id),
    [groups],
  );
  const byId = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const { from, to } = useMemo(
    () => periodBounds(amounts, filter.period, today),
    [amounts, filter.period, today],
  );
  const rows = useMemo(
    () => filterAmounts(amounts, filter.selected, from, to),
    [amounts, filter.selected, from, to],
  );
  const summary = useMemo(() => summarizeFiltered(rows), [rows]);
  const money = (value: number) => formatMoney(value, currency, scale);
  const nothingTicked = filter.selected !== null && filter.selected.length === 0;

  const toggle = (ids: readonly ID[]) => {
    tap();
    setShown(LIST_PAGE);
    onChangeFilter({ ...filter, selected: toggleTicks(filter.selected, ids, every) });
  };
  const custom = filter.period.kind === 'custom';
  /* A value outside the five leaves the track with no thumb: `Custom dates` is lit instead. */
  const rangeValue: TrendRange | 'custom' =
    filter.period.kind === 'custom' ? 'custom' : filter.period.range;

  return (
    <>
      <SectionHeading title={t('Period')} />
      <Segmented<TrendRange | 'custom'>
        size="compact"
        options={ranges(t)}
        value={rangeValue}
        onChange={(option) => {
          setShown(LIST_PAGE);
          setEditing(null);
          if (option !== 'custom')
            onChangeFilter({ ...filter, period: { kind: 'range', range: option } });
        }}
        accessibilityLabel={t('Period')}
      />
      <View style={{ marginTop: 10, flexDirection: 'row' }}>
        <Chip
          label={t('Custom dates')}
          icon="calendar"
          selected={custom}
          onPress={() => {
            setShown(LIST_PAGE);
            setEditing(null);
            if (!custom) onChangeFilter({ ...filter, period: defaultCustomPeriod(today) });
          }}
        />
      </View>

      {filter.period.kind === 'custom' ? (
        <Card style={{ marginTop: 10, paddingVertical: 4 }}>
          {(['from', 'to'] as const).map((end, index) => {
            const period = filter.period as { kind: 'custom'; from: string; to: string };
            const value = period[end];
            const label = end === 'from' ? t('Starts') : t('Ends');
            return (
              <View key={end}>
                <ListRow
                  title={label}
                  value={formatLongDay(value, lang)}
                  divider={index === 0 || editing === end}
                  accessibilityLabel={`${label} ${formatLongDay(value, lang)}`}
                  accessibilityHint={t('Opens a calendar to change it')}
                  onPress={() => {
                    tap();
                    setEditing((was) => (was === end ? null : end));
                  }}
                />
                {editing === end ? (
                  <View style={{ paddingVertical: 8 }}>
                    <DayPicker
                      value={value}
                      onChange={(picked) => {
                        setShown(LIST_PAGE);
                        setEditing(null);
                        onChangeFilter({ ...filter, period: { ...period, [end]: picked } });
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}

      <SectionHeading title={t('Categories')} style={{ marginTop: 28 }} />
      {(['expense', 'income'] as const).map((direction) => {
        const group = groups[direction];
        if (group.length === 0) return null;
        const ids = group.map((category) => category.id);
        const on = ids.filter((id) => isTicked(filter.selected, id)).length;
        const label = direction === 'expense' ? t('All expenses') : t('All incomes');
        return (
          <Card key={direction} style={{ marginBottom: 12, paddingVertical: 4 }}>
            <CheckRow
              label={label}
              state={on === ids.length ? 'on' : on === 0 ? 'off' : 'some'}
              strong
              trailing={t('{on} of {all}', { on, all: ids.length })}
              onPress={() => toggle(ids)}
            />
            {group.map((category, index) => (
              <CheckRow
                key={category.id}
                glyph={category.glyph}
                label={`${category.name}${category.archivedAt !== null ? ` · ${t('Archived')}` : ''}`}
                state={isTicked(filter.selected, category.id) ? 'on' : 'off'}
                divider={index < group.length - 1}
                onPress={() => toggle([category.id])}
              />
            ))}
          </Card>
        );
      })}

      <SectionHeading
        title={
          from === to
            ? formatLongDay(from, lang)
            : `${formatShortDay(from, lang)} – ${formatLongDay(to, lang)}`
        }
        style={{ marginTop: 16 }}
      />
      {nothingTicked ? (
        <Text maxFontSizeMultiplier={1.3} style={MUTED_LINE}>
          {t('Tick at least one category to see its amounts.')}
        </Text>
      ) : rows.length === 0 ? (
        <Text maxFontSizeMultiplier={1.3} style={MUTED_LINE}>
          {t('Nothing in the ticked categories over this period.')}
        </Text>
      ) : (
        <>
          <Card style={{ flexDirection: 'row', gap: 12 }}>
            <Total label={t('Spent')} value={signed(money(summary.spent), 'expense')} />
            <Total label={t('Received')} value={signed(money(summary.received), 'income')} accent />
          </Card>

          <SectionHeading title={t('By category')} style={{ marginTop: 28 }} />
          {summary.byCategory.map((line, index) => {
            const category = byId.get(line.categoryId);
            return (
              <ListRow
                key={line.categoryId}
                glyph={category?.glyph ?? '•'}
                title={category?.name ?? t('Archived')}
                subtitle={describeCount(line.count, lang)}
                value={signed(money(line.total), line.direction)}
                valueTone={line.direction === 'income' ? 'accent' : 'default'}
                divider={index < summary.byCategory.length - 1}
              />
            );
          })}

          <SectionHeading title={describeCount(rows.length, lang)} style={{ marginTop: 28 }} />
          <Card style={{ paddingVertical: 4 }}>
            {rows.slice(0, shown).map((row, index, list) => (
              <DayRow
                key={row.id}
                amount={row}
                category={byId.get(row.categoryId) ?? null}
                currency={currency}
                dated
                divider={index < list.length - 1}
                onPress={() => onOpenAmount(row.id)}
              />
            ))}
          </Card>
          {rows.length > shown ? (
            <TextButton
              label={t('Show {n} more', { n: Math.min(LIST_PAGE, rows.length - shown) })}
              onPress={() => {
                tap();
                setShown((was) => was + LIST_PAGE);
              }}
            />
          ) : null}
        </>
      )}

      <Text
        maxFontSizeMultiplier={1.3}
        style={[MUTED_LINE, { marginTop: 12, color: palette.inkFaint }]}
      >
        {t('Transfers between your accounts are not counted here.')}
      </Text>
    </>
  );
}

/** One half of the Spent | Received card: a small label over a signed figure. */
function Total({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text maxFontSizeMultiplier={1.3} style={MUTED_LINE}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        style={[typeScale.amount, { marginTop: 2, color: accent ? palette.acc : palette.ink }]}
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * One checkbox row: the box, the glyph, the name. `some` is a card's first row
 * with part of its group ticked — a bar in the box, the mail-client convention —
 * and a tap on it ticks the rest (`toggleTicks`). Checked is FILLED, the same
 * rule as a chosen chip: a state that colour alone carried would vanish on a
 * theme whose accent is close to grey.
 */
function CheckRow({
  label,
  glyph,
  state,
  strong = false,
  trailing,
  divider = true,
  onPress,
}: {
  label: string;
  glyph?: string;
  state: 'on' | 'off' | 'some';
  /** A card's "All …" row: the label in semibold. */
  strong?: boolean;
  /** Muted text at the right edge — the header's `3 of 7`. */
  trailing?: string;
  divider?: boolean;
  onPress: () => void;
}) {
  const filled = state !== 'off';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: state === 'some' ? 'mixed' : state === 'on' }}
      accessibilityLabel={label}
      style={pressedStyle}
    >
      <View
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          borderBottomWidth: divider ? 1 : 0,
          borderBottomColor: palette.hairline,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 7,
            borderWidth: 1.5,
            borderColor: filled ? palette.ink : palette.inkFaint,
            backgroundColor: filled ? palette.ink : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {state === 'on' ? <Icon name="check" size={14} color={palette.bg} /> : null}
          {state === 'some' ? <Icon name="minus" size={14} color={palette.bg} /> : null}
        </View>
        {glyph ? (
          <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 18, lineHeight: 24 }}>
            {glyph}
          </Text>
        ) : null}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[
            typeScale.body,
            { flex: 1, color: palette.ink },
            strong ? { fontFamily: fonts.uiSemibold } : null,
          ]}
        >
          {label}
        </Text>
        {trailing ? (
          <Text maxFontSizeMultiplier={1.3} style={MUTED_LINE}>
            {trailing}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
