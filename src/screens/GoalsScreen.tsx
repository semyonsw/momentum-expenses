/**
 * GoalsScreen — what the user is saving towards (M5; 3.1 layout).
 *
 *   ‹ Back
 *   Savings goals
 *   ╭──────────────────────────────────────────────╮
 *   │ [💻] New laptop                By 31 March › │
 *   │  ╭────╮   Saved                              │
 *   │ │ 58% │   380,000                            │
 *   │  ╰────╯   of 650,000 AMD                     │
 *   │           From Cash                          │
 *   │ ──────────────────────────────────────────── │
 *   │ 45,000 a month to get there                  │   ← accent
 *   ╰──────────────────────────────────────────────╯
 *   Goals read an account's balance. Move money in with a transfer.
 *   [          + Add a goal          ]                  ← pinned at the foot
 *
 * The ring is the card's hero (112 dp, the theme gradient) because "how far am
 * I" is the one question a goal answers; the money under "Saved" is the proof.
 * The whole card is one button with a › — it opens the goal's sheet, which is
 * where it is renamed, moved or deleted.
 *
 * Each goal reads ONE account's balance (`lib/goals.ts`), so there is no "add
 * money to the goal" button here: money goes in the way it always does, a
 * transfer into that account from Finance — the one-line tip says so. A past
 * date is said plainly and muted; a goal on an archived account stays, last and
 * dimmed, paused. Two goals on one account both read all of it, and the card
 * says so instead of splitting the money by a guess.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '../components/buttons';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { GoalSheet } from '../components/GoalSheet';
import { Icon } from '../components/Icon';
import { ProgressRing } from '../components/ProgressRing';
import { ScreenHeader } from '../components/ScreenHeader';
import { Card, IconTile } from '../components/ui';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import {
  describeGoalProgress,
  goalPercent,
  goalProgress,
  monthEndAhead,
  orderGoals,
  type GoalDraft,
  type SavingsGoal,
} from '../lib/goals';
import { goalDateLabel, goalFootLine } from '../lib/goalsCard';
import { formatValue } from '../lib/money';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import { fonts, gutter, palette, typeScale } from '../theme/tokens';

export function GoalsScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();
  const goals = useMoney((s) => s.goals);
  const accounts = useMoney((s) => s.accounts);
  const amounts = useMoney((s) => s.amounts);
  const addGoal = useMoney((s) => s.addGoal);
  const updateGoal = useMoney((s) => s.updateGoal);
  const deleteGoal = useMoney((s) => s.deleteGoal);
  const pinScale = useMoney((s) => s.pinScale);

  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null);

  const live = useMemo(() => accounts.filter((account) => account.archivedAt === null), [accounts]);
  const rows = useMemo(() => {
    const list = goals ?? [];
    const perAccount = new Map<string, number>();
    for (const goal of list)
      perAccount.set(goal.accountId, (perAccount.get(goal.accountId) ?? 0) + 1);
    return orderGoals(
      list.map((goal) => {
        const progress = goalProgress(goal, accounts, amounts, today, scale);
        return {
          goal,
          progress,
          state: progress.state,
          shared: (perAccount.get(goal.accountId) ?? 0) > 1,
          account: accounts.find((account) => account.id === goal.accountId),
        };
      }),
    );
  }, [accounts, amounts, goals, scale, today]);

  const save = (draft: GoalDraft) => {
    pinScale(scale);
    if (editing === 'new') addGoal(draft);
    else if (editing) updateGoal(editing.id, draft);
    setEditing(null);
  };

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader title={t('Savings goals')} onBack={onBack} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {rows.map(({ goal, progress, shared, account }) => {
          const paused = progress.state === 'paused';
          const percent = goalPercent(progress);
          const accountName = account?.name ?? '';
          const foot = goalFootLine(progress, accountName, currency, scale, lang);
          const dateLabel = goalDateLabel(goal, today, lang);
          return (
            <View key={goal.id} style={{ opacity: paused ? 0.6 : 1 }}>
              <Card
                padding={16}
                onPress={() => setEditing(goal)}
                accessibilityLabel={`${goal.name}. ${percent}%. ${describeGoalProgress(goal, progress, currency, scale, lang)}. ${foot.text}. ${t('Edit goal')}`}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <IconTile glyph={goal.glyph} />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[typeScale.h2, { color: palette.ink, flex: 1 }]}
                  >
                    {goal.name}
                  </Text>
                  <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted]}>
                    {dateLabel}
                  </Text>
                  <Icon name="chevron-right" size={16} color={palette.inkFaint} />
                </View>

                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 14 }}
                >
                  <ProgressRing fraction={progress.fraction} size={112} stroke={10} gradient>
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={{
                        fontFamily: fonts.numBold,
                        fontSize: 22,
                        lineHeight: 28,
                        color: palette.ink,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {`${percent}%`}
                    </Text>
                  </ProgressRing>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted]}>
                      {t('Saved')}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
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
                      {formatValue(Math.max(0, progress.saved), scale)}
                    </Text>
                    <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, muted]}>
                      {t('of')}{' '}
                      <Text style={{ fontFamily: fonts.num, color: palette.inkSoft }}>
                        {formatValue(goal.target, scale)}
                      </Text>{' '}
                      {currency}
                    </Text>
                    {accountName ? (
                      <Text
                        maxFontSizeMultiplier={1.3}
                        style={[typeScale.label, { color: palette.inkFaint }]}
                      >
                        {shared
                          ? t('From {name}, shared with another goal', { name: accountName })
                          : t('From {name}', { name: accountName })}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {foot.text ? (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[
                      typeScale.body,
                      {
                        fontFamily: fonts.uiMedium,
                        color: foot.tone === 'accent' ? palette.acc : palette.inkMuted,
                        marginTop: 14,
                        paddingTop: 12,
                        borderTopWidth: 1,
                        borderTopColor: palette.hairline,
                      },
                    ]}
                  >
                    {foot.text}
                  </Text>
                ) : null}
              </Card>
            </View>
          );
        })}

        <Text
          maxFontSizeMultiplier={1.3}
          style={[typeScale.micro, muted, { textAlign: 'center', marginTop: 4 }]}
        >
          {t('Goals read an account’s balance. Move money in with a transfer.')}
        </Text>
      </ScrollView>

      <View
        style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: insets.bottom + 16 }}
      >
        <PrimaryButton label={t('Add a goal')} icon="plus" onPress={() => setEditing('new')} />
      </View>

      {editing ? (
        <GoalSheet
          title={editing === 'new' ? t('New savings goal') : editing.name}
          initial={
            editing === 'new'
              ? {
                  name: '',
                  glyph: '🎯',
                  target: 0,
                  by: monthEndAhead(today, 6),
                  accountId: live[live.length - 1]?.id ?? accounts[0].id,
                }
              : {
                  name: editing.name,
                  glyph: editing.glyph,
                  target: editing.target,
                  by: editing.by ?? null,
                  accountId: editing.accountId,
                }
          }
          accounts={
            /* An archived account stays offered while it is this goal's own, so
               opening a paused goal does not silently move it. */
            editing !== 'new' && !live.some((account) => account.id === editing.accountId)
              ? [...live, ...accounts.filter((account) => account.id === editing.accountId)]
              : live
          }
          today={today}
          currency={currency}
          scale={scale}
          onSave={save}
          onDelete={
            editing === 'new'
              ? undefined
              : () => {
                  const held = editing;
                  setEditing(null);
                  setDeleting(held);
                }
          }
          onDismiss={() => setEditing(null)}
        />
      ) : null}

      {deleting ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete “{name}”?', { name: deleting.name })}
          body={t('Only the goal goes. The money stays in its account.')}
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            const held = deleting;
            setDeleting(null);
            deleteGoal(held.id);
          }}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </View>
  );
}

const muted = { color: palette.inkMuted } as const;
