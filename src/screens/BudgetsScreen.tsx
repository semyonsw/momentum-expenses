/**
 * BudgetsScreen — every expense category against its month (M1; 3.1 layout).
 *
 *   ‹ Back
 *   Budgets
 *   December · day 16 of 31
 *   ╭──────────────────────────────────────────╮
 *   │ Spent                         Budgeted   │
 *   │ 29,700                      97,000 AMD   │
 *   │ ▕██████────────┃──────────────────────▏  │   ← the tick: the month gone
 *   │ 67,300 left       ┃ Today, 52% of the month│
 *   ╰──────────────────────────────────────────╯
 *   By category
 *   [🧊] Food                     65,800 left ›
 *        ▕██──────┃──────────▏
 *        14,200 of 80,000
 *   [🩺] Health                 ( Set budget )
 *        No budget · 4,110 spent
 *   [        + Set a budget        ]             ← pinned at the foot
 *
 * Reached from the row of plans at the foot of the Finance screen, beside
 * Recurring payments and Savings goals.
 *
 * THIS MONTH ONLY. The question is "how am I doing", and a month picker would
 * make it a history screen; a finished month's budgets are in its totals.
 *
 * Every live expense category is listed, budgeted ones first. A row WITH a
 * budget opens its sheet (›); one without carries a labelled `Set budget`
 * button instead of 3.0's "Tap to set one" — the action is a word you can see,
 * not a sentence telling you where to tap. The foot's `Set a budget` is the
 * screen's one primary: it opens the same sheet with a category picker, on the
 * first category that has no budget yet. Coral appears on a bar past 100% and
 * its note, and nowhere else (`overBudget`).
 *
 * The sums and words are `lib/budgetsSummary.ts`; the verdicts `lib/budgets.ts`.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BudgetSheet, type BudgetChoice } from '../components/BudgetSheet';
import { PrimaryButton, SecondaryButton } from '../components/buttons';
import { ScreenHeader } from '../components/ScreenHeader';
import { Card, ListRow, ProgressBar, SectionHeading } from '../components/ui';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import { budgetAlertsDue, budgetStatus, monthElapsed, spentInMonth } from '../lib/budgets';
import {
  budgetLeftNote,
  budgetMonthSubtitle,
  budgetRowDetail,
  budgetTotals,
  firstBudgetTarget,
  monthTickLabel,
  noBudgetDetail,
  orderBudgetRows,
} from '../lib/budgetsSummary';
import { categoriesFor, formatMoney, formatValue, isTransferCategory } from '../lib/money';
import { parseDay } from '../lib/days';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import type { ID } from '../types/models';
import { fonts, gutter, overBudget, palette, soft, typeScale } from '../theme/tokens';

/** What the sheet is open on: one row's category, or the picker from the foot. */
type Editing = { kind: 'row'; id: ID } | { kind: 'pick'; id: ID };

export function BudgetsScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();
  const categories = useMoney((s) => s.categories);
  const amounts = useMoney((s) => s.amounts);
  const budgets = useMoney((s) => s.budgets);
  const setBudget = useMoney((s) => s.setBudget);
  const pinScale = useMoney((s) => s.pinScale);
  const [editing, setEditing] = useState<Editing | null>(null);

  const date = parseDay(today) ?? new Date();
  const year = date.getFullYear();
  const month = date.getMonth();
  const elapsed = monthElapsed(year, month, today);

  const rows = useMemo(() => {
    const byId = new Map((budgets ?? []).map((budget) => [budget.categoryId, budget]));
    return orderBudgetRows(
      categoriesFor(categories, 'expense')
        .filter((category) => !isTransferCategory(category.id))
        .map((category) => {
          const budget = byId.get(category.id);
          return {
            id: category.id,
            category,
            budget,
            status: budget ? budgetStatus(budget, amounts, year, month, today) : null,
            spent: budget ? 0 : spentInMonth(amounts, category.id, year, month),
          };
        }),
    );
  }, [amounts, budgets, categories, month, today, year]);

  const totals = useMemo(
    () => budgetTotals(rows.flatMap((row) => (row.status ? [row.status] : []))),
    [rows],
  );

  const choices: BudgetChoice[] = useMemo(
    () =>
      rows.map(({ category, budget }) => ({
        id: category.id,
        name: category.name,
        glyph: category.glyph,
        monthly: budget?.monthly ?? 0,
        alerts: budget?.alerts === true,
      })),
    [rows],
  );
  const startChoice = editing ? choices.find((choice) => choice.id === editing.id) : undefined;
  const pickTarget = firstBudgetTarget(rows);

  const save = (categoryId: ID, monthly: number, alerts: boolean) => {
    // A budget is money written down: the first one pins the scale it was
    // typed in, as an amount would (`lib/moneyUnits.ts`).
    pinScale(scale);
    setBudget(categoryId, monthly, alerts);
    /* Whatever the month has ALREADY crossed is on this screen: the alert is
       for spending that crosses a line, not for a figure just typed under it,
       so those thresholds count as said. */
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
    setEditing(null);
  };

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('Budgets')}
        subtitle={budgetMonthSubtitle(year, month, today, lang)}
        onBack={onBack}
      />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24, gap: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {totals.count > 0 ? (
          <Card padding={16}>
            <View
              accessible
              accessibilityLabel={t('{spent} spent of {limit} budgeted. {note}. {today}', {
                spent: formatValue(totals.spent, scale),
                limit: formatMoney(totals.limit, currency, scale),
                note: budgetLeftNote(totals, scale, lang),
                today: monthTickLabel(elapsed, lang),
              })}
              style={{ gap: 12 }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: 12,
                }}
              >
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted]}>
                    {t('Spent')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    style={{
                      fontFamily: fonts.numBold,
                      fontSize: 28,
                      lineHeight: 32,
                      letterSpacing: -0.8,
                      color: palette.ink,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {formatValue(totals.spent, scale)}
                  </Text>
                </View>
                <View style={{ gap: 2, alignItems: 'flex-end', flexShrink: 1 }}>
                  <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted]}>
                    {t('Budgeted')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={{
                      fontFamily: fonts.num,
                      fontSize: 17,
                      lineHeight: 22,
                      color: palette.inkSoft,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {formatMoney(totals.limit, currency, scale)}
                  </Text>
                </View>
              </View>
              <ProgressBar
                fraction={totals.fraction}
                over={totals.over}
                tick={elapsed}
                height={6}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.num,
                    fontSize: 13,
                    lineHeight: 18,
                    color: totals.over ? overBudget : palette.acc,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {budgetLeftNote(totals, scale, lang)}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                  <View
                    style={{ width: 2, height: 12, borderRadius: 1, backgroundColor: soft.tick }}
                  />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[typeScale.micro, muted, { flexShrink: 1 }]}
                  >
                    {monthTickLabel(elapsed, lang)}
                  </Text>
                </View>
              </View>
            </View>
          </Card>
        ) : (
          <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, muted]}>
            {t('No budgets yet. Give a category a monthly limit.')}
          </Text>
        )}

        <View>
          <SectionHeading title={t('By category')} />
          {rows.map(({ category, status, spent }, index) => {
            const last = index === rows.length - 1;
            if (!status) {
              return (
                <ListRow
                  key={category.id}
                  title={category.name}
                  glyph={category.glyph}
                  subtitle={noBudgetDetail(spent, scale, lang)}
                  divider={!last}
                  right={
                    <SecondaryButton
                      label={t('Set budget')}
                      tone="accent"
                      accessibilityLabel={t('Set a budget for {name}', { name: category.name })}
                      onPress={() => setEditing({ kind: 'row', id: category.id })}
                    />
                  }
                />
              );
            }
            const note = budgetLeftNote(status, scale, lang);
            const detail = budgetRowDetail(status, scale, lang);
            return (
              <ListRow
                key={category.id}
                title={category.name}
                glyph={category.glyph}
                value={note}
                valueTone={status.over ? 'coral' : 'default'}
                divider={!last}
                onPress={() => setEditing({ kind: 'row', id: category.id })}
                accessibilityLabel={`${category.name}, ${detail} ${currency}, ${note}`}
                accessibilityHint={t('Opens the budget')}
              >
                <View style={{ paddingVertical: 3 }}>
                  <ProgressBar
                    fraction={status.fraction}
                    over={status.over}
                    tick={elapsed}
                    height={6}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[typeScale.label, muted, { fontFamily: fonts.num }]}
                >
                  {detail}
                </Text>
              </ListRow>
            );
          })}
        </View>
      </ScrollView>

      <View
        style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: insets.bottom + 16 }}
      >
        <PrimaryButton
          label={t('Set a budget')}
          icon="plus"
          disabled={pickTarget === null}
          onPress={() => {
            if (pickTarget) setEditing({ kind: 'pick', id: pickTarget });
          }}
        />
      </View>

      {editing && startChoice ? (
        <BudgetSheet
          title={editing.kind === 'pick' ? t('Set a budget') : startChoice.name}
          start={startChoice}
          choices={editing.kind === 'pick' ? choices : undefined}
          currency={currency}
          scale={scale}
          onSave={save}
          onDismiss={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}

const muted = { color: palette.inkMuted } as const;
