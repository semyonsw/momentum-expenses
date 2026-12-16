/**
 * CategoryDetailScreen — one category, one account, one window, every amount in it.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                            (⋯ More)   │  ← rename / icon / archive
 *   │ [🚌] Transport                               │
 *   │      Cash · December 2026                    │
 *   │ 10,300 AMD spent                             │
 *   │ ┌──────────────────────────────────────────┐ │
 *   │ │ ▁ ▂ █ ▃ ▆ ▅      six months, this one lit│ │
 *   │ │ Jul Aug Sep Oct Nov Dec                  │ │
 *   │ │ No monthly budget          (Set budget)  │ │
 *   │ └──────────────────────────────────────────┘ │
 *   │ Amounts                       5 amounts      │
 *   │ All month  Metro pass            6,000  ›    │
 *   │ 12 Dec     Taxi to the gym         400  ›    │
 *   │ ╭──────── + Add expense to Transport ───────╮│  ← the one primary, at the foot
 *   └──────────────────────────────────────────────┘
 *
 * ── RENAME AND ARCHIVE MOVED BEHIND `More` ────────────────────────────────
 *
 * 3.0 made the glyph and name fields the header itself, on the argument that a
 * category is only those two things. It was also the reason the screen had no
 * title you could read from arm's length, and an always-open text field is the
 * one control on a page that steals the keyboard from a stray tap. Renaming is
 * rare; reading is every visit. So the page reads, and `More` opens a sheet
 * with `Rename or change icon` (the same `CategoryEditorSheet` an account or a
 * new category uses) and `Archive`, which still asks first.
 *
 * ── ARCHIVE, NEVER DELETE ─────────────────────────────────────────────────
 *
 * Every amount in here is in the month, the year and the balance. Deleting the
 * category would either strand them or silently move three totals the user has
 * already read, so the confirm states exactly what survives.
 * `state/moneyStore.ts` makes the same argument from the data side.
 *
 * ── THE WINDOW AND THE ACCOUNT TRAVEL FROM THE TILE ───────────────────────
 *
 * This screen is the tile, opened: the tile said `Transport 10,300` about Cash in
 * December, so the total, the list and the bars are about Cash in December.
 * Landing on a different window would make the figure that was tapped
 * disagree with the one it opened. The chart ends on that month for the same
 * reason (`lib/categoryDetailChart.ts`).
 *
 * ── THE BUDGET IS THE BUDGETS SCREEN'S SHEET ──────────────────────────────
 *
 * `Set budget` opens the same `BudgetSheet` and writes the same way (scale pin,
 * alerts already crossed counted as said), rather than routing to the Budgets
 * list, which this screen's props have no way to reach. A budget counts every
 * account, so its line reads this calendar month across all of them — the
 * figure the Budgets screen shows — even though the rest of the page is Cash.
 * Expense categories only; an income has nothing to cap.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BudgetSheet } from '../components/BudgetSheet';
import { CategoryEditorSheet } from '../components/CategoryEditorSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet, SheetCancel } from '../components/Sheet';
import { DangerTextButton, PrimaryButton, SecondaryButton } from '../components/buttons';
import { Card, IconTile, ListRow, SectionHeading } from '../components/ui';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import { budgetAlertsDue, budgetStatus } from '../lib/budgets';
import {
  amountDateLabel,
  barLayout,
  categoryMonthTotals,
  shortMonth,
} from '../lib/categoryDetailChart';
import { dayKey, monthNames, parseDay } from '../lib/days';
import {
  type Direction,
  type Interval,
  type MoneyAccount,
  type MoneyCategory,
  amountsIn,
  dayInWindow,
  describeCount,
  describeInterval,
  formatMoney,
  formatValue,
  inAccount,
  isTransferCategory,
} from '../lib/money';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import { danger, fonts, gutter, palette, soft, typeScale } from '../theme/tokens';
import type { ID } from '../types/models';

/** The plot under the bars. Short: it is a shape to glance at, not a chart to read. */
const CHART_HEIGHT = 56;

interface CategoryDetailScreenProps {
  category: MoneyCategory;
  /** The account the tile was read through. Only its amounts are listed. */
  account: MoneyAccount;
  /** The window the money screen was reading through when this was tapped. */
  interval: Interval;
  anchor: string;
  /** Expenses or incomes — the category's own side. The total sums only that. */
  direction: Direction;
  onBack: () => void;
  onOpenAmount: (amountId: ID) => void;
  /** Handed the day this window means, so the new amount lands inside the list
      it was added from rather than on today. See `dayInWindow`. */
  onAddAmount: (day: string) => void;
}

export function CategoryDetailScreen({
  category,
  account,
  interval,
  anchor,
  direction,
  onBack,
  onOpenAmount,
  onAddAmount,
}: CategoryDetailScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const amounts = useMoney((s) => s.amounts);
  const budgets = useMoney((s) => s.budgets);
  const updateCategory = useMoney((s) => s.updateCategory);
  const archiveCategory = useMoney((s) => s.archiveCategory);
  const setBudget = useMoney((s) => s.setBudget);
  const pinScale = useMoney((s) => s.pinScale);
  const currency = useSettings((s) => s.currencyCode);
  const units = useMoneyScale();

  /** One sheet at a time: `More`, then whichever of its doors was taken. */
  const [sheet, setSheet] = useState<'more' | 'edit' | 'archive' | 'budget' | null>(null);

  const rows = useMemo(
    () => amountsIn(inAccount(amounts, account.id), category.id, interval, anchor),
    [amounts, account.id, category.id, interval, anchor],
  );
  /*
   * The total of the category's own direction. It was expenses minus incomes,
   * printed unsigned: 3,000 out and 5,000 in under "Family" read "2,000" — a
   * figure on neither tile, and one that looked like spending.
   */
  const total = rows.reduce((sum, row) => (row.direction === direction ? sum + row.value : sum), 0);

  const windowDate = parseDay(anchor) ?? new Date();
  const months = useMemo(
    () =>
      categoryMonthTotals(
        amounts,
        { categoryId: category.id, accountId: account.id, direction },
        windowDate.getFullYear(),
        windowDate.getMonth(),
      ),
    // `windowDate` is derived from `anchor`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [amounts, category.id, account.id, direction, anchor],
  );

  /* Budgets are expense-only and never on Transfer — `lib/budgets.ts`. */
  const budgetable = direction === 'expense' && !isTransferCategory(category.id);
  const todayDate = parseDay(today) ?? new Date();
  const year = todayDate.getFullYear();
  const month = todayDate.getMonth();
  const held = (budgets ?? []).find((budget) => budget.categoryId === category.id);
  const status = held ? budgetStatus(held, amounts, year, month, today) : null;

  const noun = direction === 'expense' ? t('expense') : t('income');
  const addLabel = isTransferCategory(category.id)
    ? t('New transfer')
    : t('Add {noun} to {name}', { noun, name: category.name });

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        title={category.name}
        subtitle={`${account.name} · ${describeInterval(interval, anchor, lang)}`}
        onBack={onBack}
        leading={<IconTile glyph={category.glyph} size={48} color={palette.acc} />}
        actions={[
          {
            key: 'more',
            label: t('More'),
            icon: 'more-horizontal',
            accessibilityLabel: t('More for {name}', { name: category.name }),
            onPress: () => setSheet('more'),
          },
        ]}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View
          accessible
          accessibilityLabel={`${formatMoney(total, currency, units)} ${
            direction === 'expense' ? t('spent') : t('received')
          }`}
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
            className="font-num-bold"
            style={{
              fontSize: 44,
              lineHeight: 48,
              letterSpacing: -1.6,
              color: palette.ink,
              fontVariant: ['tabular-nums'],
              flexShrink: 1,
            }}
          >
            {formatValue(total, units)}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            className="font-ui-medium"
            style={{ fontSize: 17, lineHeight: 22, color: palette.inkMuted }}
          >
            {`${currency} ${direction === 'expense' ? t('spent') : t('received')}`}
          </Text>
        </View>

        <Card style={{ marginTop: 16 }}>
          <MonthBars
            months={months}
            currency={currency}
            units={units}
            name={category.name}
            spending={direction === 'expense'}
          />
          {budgetable ? (
            <View
              style={{
                marginTop: 12,
                paddingTop: 8,
                borderTopWidth: 1,
                borderTopColor: palette.hairline,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <Text
                numberOfLines={2}
                maxFontSizeMultiplier={1.3}
                className="font-ui"
                style={{
                  flex: 1,
                  fontSize: 14,
                  lineHeight: 20,
                  color: status?.over ? danger : palette.inkMuted,
                }}
              >
                {status
                  ? t('{spent} of {limit} this month', {
                      spent: formatValue(status.spent, units),
                      limit: formatMoney(status.limit, currency, units),
                    })
                  : t('No monthly budget')}
              </Text>
              <SecondaryButton
                label={status ? t('Change budget') : t('Set budget')}
                tone="accent"
                onPress={() => setSheet('budget')}
              />
            </View>
          ) : null}
        </Card>

        <SectionHeading
          title={t('Amounts')}
          caption={describeCount(rows.length, lang)}
          style={{ marginTop: 20 }}
        />
        {rows.length > 0 ? (
          rows.map((row, index) => {
            const money = `${row.direction === 'income' ? '+' : ''}${formatMoney(
              row.value,
              currency,
              units,
            )}`;
            const date = amountDateLabel(row, interval === 'month', lang);
            const note = row.note.trim().split('\n')[0];
            return (
              <ListRow
                key={row.id}
                title={note === '' ? t('No note') : note}
                value={money}
                valueTone={row.direction === 'income' ? 'accent' : 'default'}
                leading={
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    className="font-ui"
                    style={{ width: 68, fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
                  >
                    {date}
                  </Text>
                }
                onPress={() => onOpenAmount(row.id)}
                accessibilityLabel={`${money}, ${date}${note ? `, ${note}` : ''}`}
                accessibilityHint={t('Opens it to edit')}
                divider={index < rows.length - 1}
              />
            );
          })
        ) : (
          <Text
            maxFontSizeMultiplier={1.3}
            className="font-ui"
            style={{ marginTop: 6, fontSize: 14, lineHeight: 20, color: palette.inkMuted }}
          >
            {interval === 'all'
              ? t('Nothing recorded yet.')
              : t('Nothing in {window}.', { window: describeInterval(interval, anchor, lang) })}
          </Text>
        )}
      </ScrollView>

      {/* THE one primary, in flow at the foot — the same place on every screen. */}
      <View style={{ paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 16 + insets.bottom }}>
        <PrimaryButton
          label={addLabel}
          icon="plus"
          onPress={() => onAddAmount(dayInWindow(interval, anchor, dayKey(new Date())))}
        />
      </View>

      {sheet === 'more' ? (
        <Sheet title={category.name} onDismiss={() => setSheet(null)}>
          <ListRow
            title={t('Rename or change icon')}
            icon="edit"
            onPress={() => setSheet('edit')}
          />
          <View style={{ marginTop: 12 }}>
            <DangerTextButton label={t('Archive category')} onPress={() => setSheet('archive')} />
          </View>
          <SheetCancel label={t('Cancel')} onDismiss={() => setSheet(null)} />
        </Sheet>
      ) : null}

      {sheet === 'edit' ? (
        <CategoryEditorSheet
          title={t('Edit category')}
          name={category.name}
          glyph={category.glyph}
          onSave={(name, glyph) => {
            // An empty icon keeps the old one — the store refuses '' anyway.
            updateCategory(category.id, glyph === '' ? { name } : { name, glyph });
            setSheet(null);
          }}
          onDismiss={() => setSheet(null)}
        />
      ) : null}

      {sheet === 'budget' ? (
        <BudgetSheet
          title={category.name}
          start={{
            id: category.id,
            name: category.name,
            glyph: category.glyph,
            monthly: held?.monthly ?? 0,
            alerts: held?.alerts === true,
          }}
          currency={currency}
          scale={units}
          onSave={(categoryId, monthly, alerts) => {
            // As on the Budgets screen: the first figure pins the scale, and the
            // thresholds this month has already crossed count as said.
            pinScale(units);
            setBudget(categoryId, monthly, alerts);
            const state = useMoney.getState();
            const crossed = budgetAlertsDue({
              budgets: (state.budgets ?? []).filter((b) => b.categoryId === categoryId),
              categories: state.categories,
              amounts: state.amounts,
              year,
              month,
              fired: state.budgetAlertsFired ?? [],
            });
            state.recordBudgetAlerts(crossed.record, year, month);
            setSheet(null);
          }}
          onDismiss={() => setSheet(null)}
        />
      ) : null}

      {sheet === 'archive' ? (
        <ConfirmSheet
          tone="danger"
          title={t('Archive “{name}”?', { name: category.name })}
          body={t('It leaves the grid. Its amounts stay in every total.')}
          confirmLabel={t('Archive it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            archiveCategory(category.id);
            setSheet(null);
            onBack();
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Six bars and their month names. The plot is as wide as the card turns out
 * to be (`onLayout`), never a fixed 322: a fixed width is a chart that runs off
 * a 360 dp phone or floats in the middle of a tablet. The window's month is the
 * one lit bar; the others are quiet ink, so the shape is read and the answer is
 * the bar that matches the total above.
 */
function MonthBars({
  months,
  currency,
  units,
  name,
  spending,
}: {
  months: ReturnType<typeof categoryMonthTotals>;
  currency: string;
  units: number;
  name: string;
  spending: boolean;
}) {
  const t = useT();
  const lang = useLanguage();
  const [width, setWidth] = useState(0);
  const rects = barLayout(
    months.map((m) => m.total),
    width,
    CHART_HEIGHT,
  );
  const last = months.length - 1;
  const spoken = `${t(spending ? 'Spent on {name}, last 6 months' : 'Received in {name}, last 6 months', { name })}: ${months
    .map((m) => `${monthNames(lang)[m.month]} ${formatMoney(m.total, currency, units)}`)
    .join(', ')}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken}>
      <View
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
        style={{ height: CHART_HEIGHT }}
      >
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {rects.map((rect, index) => (
              <Rect
                key={index}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={Math.min(6, rect.width / 2, rect.height / 2)}
                fill={index === last ? palette.acc : soft.outline}
              />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={{ marginTop: 6, flexDirection: 'row' }}>
        {months.map((m, index) => (
          <Text
            key={`${m.year}-${m.month}`}
            maxFontSizeMultiplier={1.2}
            className={index === last ? 'font-ui-semibold' : 'font-ui'}
            style={[
              typeScale.label,
              {
                flex: 1,
                textAlign: 'center',
                fontFamily: index === last ? fonts.uiSemibold : fonts.ui,
                color: index === last ? palette.acc : palette.inkMuted,
              },
            ]}
          >
            {shortMonth(m.month, lang)}
          </Text>
        ))}
      </View>
    </View>
  );
}
