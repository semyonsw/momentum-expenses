/**
 * AmountEditorScreen — one amount, typed on a keypad this screen owns.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                                       │
 *   │ New expense                                  │  ← the screen's name, 30 px
 *   │ 2,400| AMD                                   │  ← the one hero, 62 px Manrope
 *   │ (✎ Add a note)                               │
 *   │ [   Expense   |   Income   ]                 │  ← BEFORE the category: it
 *   │ Category     Account     Day                 │    decides which list that is
 *   │ (🧊 Food ▾) (💵 Cash ▾) (Today ▾)            │
 *   │ Delete this amount                (edit only)│
 *   │ ╭──────────── ✓ Save expense ─────────────╮  │  ← in flow, above the keys
 *   │ ┌──────┐┌──────┐┌──────┐                     │
 *   │ │  1   ││  2   ││  3   │   60 tall           │
 *   │   4       5       6                          │
 *   │   7       8       9                          │
 *   │  000      0    ⌫ Erase                       │  ← `.` for cents (U25)
 *   └──────────────────────────────────────────────┘
 *
 * ── THE KEYPAD IS A GRID OF VIEWS, NOT A `TextInput` ──────────────────────
 *
 * The whole ergonomic argument depends on owning the bottom 300 dp. With the
 * system keyboard the app cannot: it decides its own height, it covers whatever
 * it likes, it puts a `Done` key where `Save` should be, and it changes all
 * three between phones. A grid of twelve `Pressable`s is the same twelve digits
 * at a size this app chose, in a place `Save` can sit right above.
 *
 * ── SAVE IS A FULL-WIDTH BUTTON ABOVE THE KEYS, IN THE FLOW ───────────────
 *
 * 3.0 floated a gradient pill over the keypad's right edge. It covered the last
 * chips when they scrolled, it had no word for WHAT it saved, and it was the
 * only commit in the app that was not where every other screen puts one. Now it
 * is `PrimaryButton`, `Save expense`, between the fields and the keys: one thumb
 * travel from the digit just typed, and nothing ever under it. It stays
 * pressable while the amount is empty — dimmed, not disabled — so a tap with
 * nothing typed can say why nothing happened (`Type an amount first`).
 *
 * ── THE FIELDS ARE ONE ROW OF LABELLED CHIPS ──────────────────────────────
 *
 * Category, account and day all arrive already correct: you tapped a tile in a
 * direction, in an account, on the day the grid was showing. So each is a chip
 * that STATES its answer, under a small label that says what the answer is to
 * (3.0's bare `💵 Cash ▾` was a chip you had to recognise). A correction is a
 * tap and a sheet. The direction switch comes first because it decides which
 * categories exist: flipping it swaps the list and the selection with it.
 *
 * ── `WHEN` ARRIVES CORRECT TOO ────────────────────────────────────────────
 *
 * Stepping the money screen back to the 16th and tapping a category is a
 * sentence about the 16th, so the `day` prop carries it (`lib/money.ts`'s
 * `dayInWindow`). The `Day` chip opens one sheet that holds both questions about
 * time: `Counts for: This day | Whole month`, and then the calendar (or the
 * month). A whole month counts towards the month, the year and the balance and
 * towards no single day — rent is not spent on the 3rd — and the sheet says so
 * in one line. The chip's own label turns into `Whole month` when that is the
 * answer, so the choice is visible without opening it.
 *
 * ── DELETE IS COLOURED WORDS, FAR FROM SAVE ───────────────────────────────
 *
 * `DangerTextButton` under the chips, the whole fields block away from `Save`,
 * and the confirm it opens does the deleting. It only exists when there is
 * something to delete.
 *
 * ── AND THE SAME KEYPAD MOVES MONEY ───────────────────────────────────────
 *
 * `transfer` turns this into `Move money`: labelled `From` and `To` chips with a
 * `Swap` between them instead of the category, direction, span and note, and
 * `Save` writes both halves at once (`addTransfer`). Opening either half of an
 * existing transfer lands here too, edits both, and `Delete` takes both. A
 * transfer is always on one day, so its `Day` sheet has no whole-month switch.
 */

import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmSheet } from '../components/ConfirmSheet';
import { DayPicker } from '../components/DayPicker';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { BubblePressable } from '../components/bubbles';
import { Lamps } from '../components/glass';
import { MaterialSymbol } from '../components/MaterialSymbol';
import { ScreenHeader } from '../components/ScreenHeader';
import { Stagger, pressedStyle, usePressScale } from '../components/motion';
import { RollingNumber } from '../components/RollingNumber';
import {
  DangerTextButton,
  PrimaryButton,
  SecondaryButton,
  TextButton,
} from '../components/buttons';
import { Chip, Segmented } from '../components/ui';
import { Separator } from '../components/primitives';
import { dayKey, formatMonth, monthNames, parseDay, shiftDay } from '../lib/days';
import { amountEditorDayLabel } from '../lib/amountEditorDay';
import { tap } from '../lib/feedback';
import {
  type Amount,
  type AmountWhen,
  type Direction,
  categoriesFor,
  formatMoney,
  formatValue,
  transferPartner,
} from '../lib/money';
import {
  entryToMinor,
  formatEntry,
  keypadDecimals,
  keypadKeys,
  keypadPress,
  minorToEntry,
} from '../lib/moneyUnits';
import { quickCategoryId } from '../lib/quickCategory';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useMoney } from '../state/moneyStore';
import { useLanguage, useT } from '../hooks/useT';
import { useSettings } from '../state/settingsStore';
import { figureFontSize } from '../lib/stepperFont';
import { focalType, fonts, gutter, palette, radius, soft, tint, typeScale } from '../theme/tokens';
import type { ID } from '../types/models';

/** A key: 60 tall, 10 apart, the inner corner (14). */
const KEY_HEIGHT = 60;
const KEY_GAP = 10;
const KEY_RADIUS = radius.inner;
/** The keypad's foot above the gesture strip. */
const KEYPAD_FOOT = 16;
/** The note box: three lines at rest, about eight before it scrolls. */
const NOTE_MIN_HEIGHT = 84;
const NOTE_MAX_HEIGHT = 200;

/*
 * The twelve keys, the entry they edit and the 12-digit cap live in
 * `lib/moneyUnits.ts` (`keypadKeys`, `keypadPress`): with cents the bottom-left
 * key is `.` instead of `000` (U25), and the rules for a second point, the
 * two-decimal cap and backspacing across the point are tested there. The cap is
 * still the reason `000` is safe — three taps on it is nine zeroes, and without
 * a limit a pocketed phone can overflow the field and the `Number` behind it.
 */

interface AmountEditorScreenProps {
  /** The amount being edited, or null for a new one. */
  amount: Amount | null;
  /** Which category a new amount lands in. Ignored when editing. */
  categoryId: ID | null;
  /** Which subsection a new amount lands in. Ignored when editing. */
  accountId: ID | null;
  /**
   * Which DAY a new amount lands on. Ignored when editing — an amount already
   * has a day, and the stepper is right there.
   *
   * Not `today`, and that is the whole point of the prop: the money screen's
   * window is a sentence about a day, and tapping `Food` while reading the 16th
   * MEANS the 16th. Filing it under today was the screen overruling the only
   * thing the user had said, and the correction cost three taps on the stepper
   * every time. `lib/money.ts`'s `dayInWindow` works out which day that is.
   *
   * Optional so that the paths with no window behind them — a row of the day
   * list, opened to be corrected — can leave it out and get today.
   */
  day?: string;
  /**
   * Which way a NEW amount points, decided by whatever opened this screen.
   *
   * The money grid is already showing expenses or incomes when a tile is tapped,
   * and arriving on the other one would mean the first field a user corrects is
   * the one they had just told the app. Ignored when editing: an amount already
   * knows its own direction, and the chip is right there.
   */
  direction?: Direction;
  /**
   * The ⇄ editor: `accountId` is `From`. True for both halves of an existing
   * transfer as well. See the file header.
   */
  transfer?: boolean;
  /**
   * Leave.
   *
   * `saved` is true only on the path through `Save`, and the shell
   * uses it to raise the toast over the section this screen returns to. It is an
   * argument rather than a second callback because every other way out of here —
   * the chevron, hardware back, deleting the amount — means exactly the same
   * thing, and a `onSaved` beside an `onBack` is two doors where there is one.
   */
  onBack: (saved?: boolean, summary?: string) => void;
}

export function AmountEditorScreen({
  amount,
  categoryId,
  accountId,
  direction: initialDirection = 'expense',
  day: initialDay,
  transfer = false,
  onBack,
}: AmountEditorScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const insets = useSafeAreaInsets();
  const accounts = useMoney((s) => s.accounts);
  const categories = useMoney((s) => s.categories);
  const amounts = useMoney((s) => s.amounts);
  const currency = useSettings((s) => s.currencyCode);
  /* The log's scale (whole units, or hundredths) and how many decimals the
     keypad offers in it — see `lib/moneyUnits.ts`. Stored amounts are integers
     in that scale; the keypad's string is converted at this edge only. */
  const scale = useMoneyScale();
  const decimals = keypadDecimals(scale, currency);
  const keys = keypadKeys(decimals);
  const pinScale = useMoney((s) => s.pinScale);
  const addAmount = useMoney((s) => s.addAmount);
  const updateAmount = useMoney((s) => s.updateAmount);
  const deleteAmount = useMoney((s) => s.deleteAmount);
  const addTransfer = useMoney((s) => s.addTransfer);
  const updateTransfer = useMoney((s) => s.updateTransfer);

  /* An archived subsection stays selectable while an amount still sits in it —
     otherwise editing that amount would silently move it somewhere else. */
  const liveAccounts = accounts.filter(
    (account) =>
      account.archivedAt === null ||
      account.id === amount?.accountId ||
      amounts.some(
        (row) =>
          row.transferId !== undefined &&
          row.transferId === amount?.transferId &&
          row.accountId === account.id,
      ),
  );

  const today = dayKey(new Date());
  /* The day a NEW amount opens on: the window's, when one came with the tap.
     Guarded, because a route that predates the prop — or a malformed one — must
     not put an amount on `undefined`. */
  const landsOn = initialDay && parseDay(initialDay) ? initialDay : today;
  const [digits, setDigits] = useState(amount ? minorToEntry(amount.value, scale) : '');
  const [direction, setDirection] = useState<Direction>(amount?.direction ?? initialDirection);
  /* Only this side's categories — plus the amount's own while it is on this
     side, archived or not, so editing it never silently moves it. */
  const live = categories.filter(
    (category) =>
      (category.id === amount?.categoryId && category.direction === direction) ||
      categoriesFor([category], direction, { pickable: true }).length > 0,
  );
  /* A category handed in for a NEW amount must still be live: an archived one
     opened the editor with an empty chip and saved the amount under a category
     the grid no longer shows. An existing amount keeps its own, archived or not. */
  const [category, setCategory] = useState<ID | null>(
    amount?.categoryId ??
      (categoryId && live.some((option) => option.id === categoryId) ? categoryId : null) ??
      live[0]?.id ??
      null,
  );
  const [account, setAccount] = useState<ID | null>(
    amount?.accountId ?? accountId ?? liveAccounts[0]?.id ?? null,
  );
  /*
   * The two ends of a transfer. An existing one reads them off its halves (the
   * expense half is `From`); a new one goes from the subsection that opened it
   * to the next live one.
   */
  const partner = amount ? transferPartner(amounts, amount) : null;
  const outHalf = amount?.direction === 'expense' ? amount : partner;
  const inHalf = amount?.direction === 'income' ? amount : partner;
  const [fromAccount, setFromAccount] = useState<ID | null>(
    outHalf?.accountId ?? accountId ?? liveAccounts[0]?.id ?? null,
  );
  const [toAccount, setToAccount] = useState<ID | null>(
    inHalf?.accountId ?? liveAccounts.find((row) => row.id !== fromAccount)?.id ?? null,
  );
  const [span, setSpan] = useState<'day' | 'month'>(amount?.when.kind ?? 'day');
  const [day, setDay] = useState(amount?.when.kind === 'day' ? amount.when.date : landsOn);
  /* The month follows the day for the same reason: switching a new amount to
     `Whole month` while reading March means March, not this one. */
  const [monthAnchor, setMonthAnchor] = useState(() =>
    amount?.when.kind === 'month'
      ? dayKey(new Date(amount.when.year, amount.when.month, 1))
      : landsOn,
  );
  const [note, setNote] = useState(amount?.note ?? '');
  const [deleting, setDeleting] = useState(false);
  /** Which picker is open. Closed is the normal state of all three. */
  const [picking, setPicking] = useState<
    'account' | 'category' | 'from' | 'to' | 'note' | 'when' | null
  >(null);
  /** Said out loud when `Save` is pressed with nothing typed. */
  const [complaint, setComplaint] = useState(false);
  /*
   * The hero's row and the currency beside the number, measured, so the number
   * gets what is left: twelve digits with their commas are ~500 dp at 62, and
   * the row is ~330 on a 360 dp phone — the tail of the amount and the
   * currency ran off the glass. Sized from the string (`figureFontSize`), not
   * `adjustsFontSizeToFit`, for the first-frame reason in `lib/stepperFont.ts`.
   */
  const [heroRowWidth, setHeroRowWidth] = useState(0);
  const [currencyWidth, setCurrencyWidth] = useState(0);

  const chosen = live.find((option) => option.id === category) ?? null;
  const chosenAccount = liveAccounts.find((option) => option.id === account) ?? null;
  const chosenFrom = liveAccounts.find((option) => option.id === fromAccount) ?? null;
  const chosenTo = liveAccounts.find((option) => option.id === toAccount) ?? null;

  const value = entryToMinor(digits, scale);
  const savable = transfer
    ? value > 0 && chosenFrom !== null && chosenTo !== null && fromAccount !== toAccount
    : value > 0 && chosen !== null && account !== null;
  const noun = direction === 'expense' ? t('expense') : t('income');

  /* Flipping the switch flips the list, and the selection with it — see the
     header. The amount's own category survives a flip back. */
  const changeDirection = (next: Direction) => {
    setDirection(next);
    const own = categories.find((option) => option.id === category);
    if (own?.direction === next) return;
    const original = categories.find((option) => option.id === amount?.categoryId);
    if (original?.direction === next) {
      setCategory(original.id);
      return;
    }
    setCategory(quickCategoryId(categoriesFor(categories, next, { pickable: true })));
  };

  /* A transfer's two ends must differ: picking the other end's subsection swaps them. */
  const pickEnd = (end: 'from' | 'to', id: ID) => {
    if (end === 'from') {
      if (id === toAccount) setToAccount(fromAccount);
      setFromAccount(id);
    } else {
      if (id === fromAccount) setFromAccount(toAccount);
      setToAccount(id);
    }
  };

  const whenOf = (): AmountWhen => {
    if (span === 'day') return { kind: 'day', date: day };
    const at = parseDay(monthAnchor) ?? new Date();
    return { kind: 'month', year: at.getFullYear(), month: at.getMonth() };
  };

  const press = (key: string | 'back') => {
    tap();
    setComplaint(false);
    setDigits((current) => keypadPress(current, key, decimals));
  };

  const save = () => {
    // The first amount a log ever gets fixes the scale it is kept in.
    if (savable) pinScale(scale);
    if (transfer) {
      if (!savable || fromAccount === null || toAccount === null) {
        setComplaint(true);
        return;
      }
      const draft = { fromAccountId: fromAccount, toAccountId: toAccount, value, date: day };
      if (amount?.transferId) updateTransfer(amount.transferId, draft);
      else addTransfer(draft);
      onBack(
        true,
        chosenFrom && chosenTo
          ? t('{from} → {to} · {amount} moved', {
              from: chosenFrom.name,
              to: chosenTo.name,
              amount: formatMoney(value, currency, scale),
            })
          : undefined,
      );
      return;
    }
    if (!savable || category === null || account === null) {
      setComplaint(true);
      return;
    }
    const draft = {
      categoryId: category,
      accountId: account,
      direction,
      value,
      when: whenOf(),
      note,
    };
    if (amount) updateAmount(amount.id, draft);
    else addAmount(draft);
    /* What was saved, in the words the toast will say over the section:
       `Food · 1,200 AMD saved`. */
    onBack(
      true,
      chosen
        ? t('{category} · {amount} saved', {
            category: chosen.name,
            amount: formatMoney(value, currency, scale),
          })
        : undefined,
    );
  };

  const stepMonth = (delta: number) => {
    const at = parseDay(monthAnchor) ?? new Date();
    // Day 1 first, so stepping off the 31st does not skip February.
    setMonthAnchor(dayKey(new Date(at.getFullYear(), at.getMonth() + delta, 1)));
  };
  const anchorDate = parseDay(monthAnchor) ?? new Date();
  const monthLabel = formatMonth(anchorDate.getFullYear(), anchorDate.getMonth(), lang);
  const dayLabel = amountEditorDayLabel(day, today, lang);
  const wholeMonth = !transfer && span === 'month';

  /* The caret (3 + 8) and the currency's 8 of margin share the row too. */
  const shown = formatEntry(digits);
  const amountRoom = heroRowWidth - currencyWidth - 19;
  const amountSize =
    heroRowWidth > 0 && amountRoom > 0
      ? figureFontSize(shown, amountRoom, focalType.amount.fontSize)
      : focalType.amount.fontSize;
  const amountScale = amountSize / focalType.amount.fontSize;

  const title = transfer
    ? t('Move money')
    : amount
      ? t('Edit {noun}', { noun })
      : t('New {noun}', { noun });
  const saveLabel = transfer
    ? t('Save transfer')
    : direction === 'expense'
      ? t('Save expense')
      : t('Save income');

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <StatusBar style="light" />
      <Lamps section="Expenses" />

      {/* Wrapped, not passed: `onBack` takes a `saved` flag and a press would
          hand it a gesture event, which is truthy. */}
      <ScreenHeader title={title} onBack={() => onBack()} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* THE ONE HERO. Muted at zero (≥ 3:1, so the empty state still reads
            as a number), ink once typed, with a caret blinking at 1 s. */}
        <View
          onLayout={(event) => setHeroRowWidth(event.nativeEvent.layout.width)}
          style={{ height: 70 }}
          className="flex-row items-end"
        >
          <RollingNumber
            value={shown}
            lineHeight={Math.round(focalType.amount.lineHeight * amountScale)}
            duration={350}
            accessibilityLabel={`${t('Amount in {currency}', { currency })}: ${formatValue(value, scale)}`}
            style={[
              {
                fontFamily: fonts.numBold,
                fontSize: amountSize,
                letterSpacing: focalType.amount.letterSpacing * amountScale,
                color: digits === '' ? palette.inkMuted : palette.ink,
              },
            ]}
            className="font-num-bold"
          />
          <Caret scale={amountScale} />
          <Text
            onLayout={(event) => setCurrencyWidth(event.nativeEvent.layout.width)}
            maxFontSizeMultiplier={1.3}
            style={{ fontSize: 20, lineHeight: 24, marginBottom: 12, marginLeft: 8 }}
            className="font-ui-medium text-ink-muted"
          >
            {currency}
          </Text>
        </View>
        {complaint ? (
          <Text
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.3}
            style={[typeScale.label, { color: palette.acc, marginTop: 2 }]}
          >
            {value > 0
              ? transfer
                ? t('Pick two different accounts')
                : t('Pick a category first')
              : t('Type an amount first')}
          </Text>
        ) : null}

        <Stagger delay={140} duration={560} rise={14}>
          {transfer ? null : (
            <View style={{ marginTop: 10, flexDirection: 'row' }}>
              <NoteButton
                note={note}
                onPress={() => {
                  tap();
                  setPicking('note');
                }}
              />
            </View>
          )}

          {transfer ? (
            <View style={{ marginTop: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <FieldChip
                label={t('From')}
                glyph={chosenFrom?.glyph}
                value={chosenFrom?.name ?? '—'}
                onPress={() => {
                  tap();
                  setPicking('from');
                }}
              />
              <Chip
                label={t('Swap')}
                icon="transfer"
                accessibilityLabel={t('Swap From and To')}
                onPress={() => {
                  tap();
                  setFromAccount(toAccount);
                  setToAccount(fromAccount);
                }}
              />
              <FieldChip
                label={t('To')}
                glyph={chosenTo?.glyph}
                value={chosenTo?.name ?? '—'}
                onPress={() => {
                  tap();
                  setPicking('to');
                }}
              />
            </View>
          ) : (
            <View style={{ marginTop: 16 }}>
              <Segmented
                options={[
                  { value: 'expense' as const, label: t('Expense') },
                  { value: 'income' as const, label: t('Income') },
                ]}
                value={direction}
                onChange={(next) => {
                  tap();
                  changeDirection(next);
                }}
                accessibilityLabel={t('Expense or income')}
              />
            </View>
          )}

          <View style={{ marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {transfer ? null : live.length > 0 ? (
              <FieldChip
                label={t('Category')}
                glyph={chosen?.glyph}
                value={chosen?.name ?? t('Choose')}
                strong
                onPress={() => {
                  tap();
                  setPicking('category');
                }}
              />
            ) : null}
            {transfer ? null : (
              <FieldChip
                label={t('Account')}
                glyph={chosenAccount?.glyph}
                value={chosenAccount?.name ?? '—'}
                onPress={() => {
                  tap();
                  setPicking('account');
                }}
              />
            )}
            <FieldChip
              label={wholeMonth ? t('Whole month') : t('Day')}
              value={wholeMonth ? monthLabel : dayLabel}
              onPress={() => {
                tap();
                setPicking('when');
              }}
            />
          </View>

          {!transfer && live.length === 0 ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                typeScale.label,
                { fontFamily: fonts.ui, color: palette.inkMuted, marginTop: 8 },
              ]}
            >
              {direction === 'expense'
                ? t('No expense categories yet. Add one on the Finance screen.')
                : t('No income categories yet. Add one on the Finance screen.')}
            </Text>
          ) : null}
          {transfer ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                typeScale.label,
                { fontFamily: fonts.ui, color: palette.inkMuted, marginTop: 8 },
              ]}
            >
              {t('Editing or deleting either half changes both.')}
            </Text>
          ) : null}

          {amount ? (
            <View style={{ marginTop: 20 }}>
              <DangerTextButton
                label={transfer ? t('Delete this transfer') : t('Delete this amount')}
                onPress={() => setDeleting(true)}
              />
            </View>
          ) : null}
        </Stagger>
      </ScrollView>

      {/* SAVE, then THE KEYPAD — fixed at the foot, in the flow. */}
      <View
        style={{
          paddingHorizontal: gutter,
          paddingTop: 8,
          paddingBottom: KEYPAD_FOOT + insets.bottom,
        }}
      >
        {/* Dimmed, not disabled: see the file header. */}
        <View style={{ opacity: savable ? 1 : 0.5 }}>
          <PrimaryButton
            label={saveLabel}
            icon="check"
            onPress={save}
            accessibilityHint={savable ? undefined : t('Type an amount first')}
          />
        </View>
        <View style={{ marginTop: 14, gap: KEY_GAP }}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} className="flex-row" style={{ gap: KEY_GAP }}>
              {keys.slice(row * 3, row * 3 + 3).map((key, column) => (
                <Key
                  key={key}
                  value={key}
                  delay={200 + (row * 3 + column) * 22}
                  onPress={() => press(key)}
                />
              ))}
            </View>
          ))}
        </View>
      </View>

      {picking === 'account' ? (
        <PickSheet
          title={t('Account')}
          options={liveAccounts}
          selected={account}
          onPick={(id) => {
            setAccount(id);
            setPicking(null);
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}

      {picking === 'from' || picking === 'to' ? (
        <PickSheet
          title={picking === 'from' ? t('From') : t('To')}
          options={liveAccounts}
          selected={picking === 'from' ? fromAccount : toAccount}
          onPick={(id) => {
            pickEnd(picking, id);
            setPicking(null);
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}

      {picking === 'category' ? (
        <PickSheet
          title={t('Category')}
          options={live}
          selected={category}
          onPick={(id) => {
            setComplaint(false);
            setCategory(id);
            setPicking(null);
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}

      {/* WHEN: `Counts for` first, because it decides whether the rest is a day
          or a month; then the calendar, or the month stepper. Picking a day
          closes it — the common correction is one tap. */}
      {picking === 'when' ? (
        <Sheet title={t('When')} onDismiss={() => setPicking(null)}>
          {transfer ? null : (
            <View style={{ marginBottom: 16 }}>
              <Text maxFontSizeMultiplier={1.3} style={FIELD_LABEL}>
                {t('Counts for')}
              </Text>
              <View style={{ marginTop: 6 }}>
                <Segmented
                  options={[
                    { value: 'day' as const, label: t('This day') },
                    { value: 'month' as const, label: t('Whole month') },
                  ]}
                  value={span}
                  onChange={(next) => {
                    tap();
                    setSpan(next);
                  }}
                  accessibilityLabel={t('Counts for')}
                />
              </View>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[
                  typeScale.label,
                  { fontFamily: fonts.ui, color: palette.inkMuted, marginTop: 6 },
                ]}
              >
                {span === 'month'
                  ? t('Counts for the month and the year, not for any one day.')
                  : t('Counts for one day.')}
              </Text>
            </View>
          )}
          {wholeMonth ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <SecondaryButton
                label={shortMonthOf(anchorDate, -1, lang)}
                icon="chevron-left"
                accessibilityLabel={t('The month before')}
                onPress={() => {
                  tap();
                  stepMonth(-1);
                }}
              />
              <Text
                maxFontSizeMultiplier={1.3}
                style={[typeScale.h2, { color: palette.ink, fontVariant: ['tabular-nums'] }]}
              >
                {monthLabel}
              </Text>
              <SecondaryButton
                label={shortMonthOf(anchorDate, 1, lang)}
                icon="chevron-right"
                accessibilityLabel={t('The month after')}
                onPress={() => {
                  tap();
                  stepMonth(1);
                }}
              />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                <Chip
                  label={t('Today')}
                  selected={day === today}
                  onPress={() => {
                    tap();
                    setDay(today);
                    setPicking(null);
                  }}
                />
                <Chip
                  label={t('Yesterday')}
                  selected={day === shiftDay(today, -1)}
                  onPress={() => {
                    tap();
                    setDay(shiftDay(today, -1));
                    setPicking(null);
                  }}
                />
              </View>
              <DayPicker
                value={day}
                onChange={(picked) => {
                  setDay(picked);
                  setPicking(null);
                }}
              />
            </>
          )}
          <TextButton label={t('Done')} tone="accent" onPress={() => setPicking(null)} />
        </Sheet>
      ) : null}

      {/* MULTILINE: Return is a new line, not "done" — a note can be a list of
          what was in the bag. The box grows with the text up to ~8 lines and
          scrolls past that; `Done` is the way out. The sheet rises above the
          keyboard with the whole box and `Done` on board (`components/Sheet.tsx`). */}
      {picking === 'note' ? (
        <Sheet title={t('Note')} onDismiss={() => setPicking(null)}>
          <Text maxFontSizeMultiplier={1.3} style={[FIELD_LABEL, { marginBottom: 6 }]}>
            {t('What it was for')}
          </Text>
          <View className="rounded-inner border border-hairline bg-surface-alt px-lg py-md">
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('Taxi to the gym')}
              placeholderTextColor={palette.inkFaint}
              cursorColor={palette.greenBright}
              selectionColor={palette.greenBright}
              accessibilityLabel={t('Note')}
              autoFocus
              multiline
              scrollEnabled
              textAlignVertical="top"
              style={{
                minHeight: NOTE_MIN_HEIGHT,
                maxHeight: NOTE_MAX_HEIGHT,
                padding: 0,
                ...typeScale.body,
                fontSize: 16,
                lineHeight: 22,
                color: palette.ink,
              }}
              className="font-ui"
            />
          </View>
          <TextButton label={t('Done')} tone="accent" onPress={() => setPicking(null)} />
        </Sheet>
      ) : null}

      {deleting && amount ? (
        <ConfirmSheet
          tone="danger"
          title={transfer ? t('Delete this transfer?') : t('Delete this amount?')}
          body={
            transfer
              ? t('Both halves go: the money returns to where it was moved from.')
              : t('It leaves every total. Nothing else changes.')
          }
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            deleteAmount(amount.id);
            setDeleting(false);
            onBack();
          }}
          onCancel={() => setDeleting(false)}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/** A field's visible label: 13 px muted, above the thing it names. */
const FIELD_LABEL = { ...typeScale.label, fontFamily: fonts.ui, color: palette.inkMuted };

/** `Nov` / `Jan` — the words on the month stepper's buttons. */
function shortMonthOf(at: Date, delta: number, lang: ReturnType<typeof useLanguage>): string {
  const next = new Date(at.getFullYear(), at.getMonth() + delta, 1);
  return (monthNames(lang)[next.getMonth()] ?? '').slice(0, 3);
}

/**
 * The caret: 3 × 48 in `acc`, on for half a second and off for the other half.
 *
 * A stepped blink rather than a breathing fade — a fade reads as a lamp, and a
 * hard on/off is the one shape everybody already knows means "typing goes
 * here". Opacity on the native driver, so it costs the JS thread nothing.
 */
function Caret({ scale = 1 }: { scale?: number }) {
  const on = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const step = (toValue: number) =>
      Animated.timing(on, { toValue, duration: 0, useNativeDriver: true });
    const loop = Animated.loop(
      Animated.sequence([step(1), Animated.delay(500), step(0.15), Animated.delay(500)]),
    );
    loop.start();
    return () => loop.stop();
  }, [on]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: 3,
        // Shrinks with the number, so a long amount is not under a tall bar.
        height: Math.round(48 * scale),
        marginLeft: 8,
        marginBottom: Math.round(9 * scale),
        borderRadius: 2,
        backgroundColor: palette.acc,
        opacity: on,
      }}
    />
  );
}

/**
 * One answered field: a small label above a 40 dp pill that states the answer
 * and ends in ⌄ — the shape every phone already uses for "tap to pick from a
 * list". `strong` (the category) sets the answer in semibold, because it is the
 * one field that changes what the amount is ABOUT. The label is part of the
 * spoken name, so a screen reader hears `Account: Cash`, not `Cash`.
 */
function FieldChip({
  label,
  value,
  glyph,
  strong = false,
  onPress,
}: {
  label: string;
  value: string;
  glyph?: string;
  strong?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={{ gap: 6, maxWidth: '100%' }}>
      <Text
        importantForAccessibility="no"
        maxFontSizeMultiplier={1.3}
        style={[FIELD_LABEL, { paddingLeft: 4 }]}
      >
        {label}
      </Text>
      <BubblePressable
        onPress={onPress}
        radius="pill"
        hitSlop={{ top: 2, bottom: 2 }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint={`Changes the ${label.toLowerCase()}`}
        style={(state) => [
          pressedStyle(state),
          {
            height: 40,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingLeft: glyph ? 8 : 14,
            paddingRight: 12,
            borderRadius: radius.pill,
            backgroundColor: soft.fillStrong,
          },
        ]}
      >
        {glyph ? (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: strong ? tint(0.14) : 'transparent',
            }}
          >
            <Text maxFontSizeMultiplier={1} style={{ fontSize: 16, lineHeight: 20 }}>
              {glyph}
            </Text>
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{
            flexShrink: 1,
            maxWidth: 150,
            fontFamily: strong ? fonts.uiSemibold : fonts.uiMedium,
            fontSize: 14,
            lineHeight: 18,
            color: palette.ink,
          }}
        >
          {value}
        </Text>
        <Icon name="chevron-down" size={14} color={palette.inkMuted} />
      </BubblePressable>
    </View>
  );
}

/**
 * ✎ `Add a note`. Written, it shows the note's first line and is LIT, so a
 * glance says the amount is explained.
 */
function NoteButton({ note, onPress }: { note: string; onPress: () => void }) {
  const t = useT();
  const text = note.trim();
  const written = text !== '';
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={written ? `${t('Edit the note')}: ${text}` : t('Add a note')}
      style={(state) => [
        pressedStyle(state),
        {
          height: 36,
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingLeft: 12,
          paddingRight: 14,
          borderRadius: radius.pill,
          backgroundColor: written ? tint(0.15) : soft.fillStrong,
        },
      ]}
    >
      <Icon name="edit" size={16} color={written ? palette.acc : palette.inkMuted} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{
          flexShrink: 1,
          fontFamily: written ? fonts.uiMedium : fonts.ui,
          fontSize: 14,
          lineHeight: 18,
          color: written ? palette.acc : palette.inkSoft,
        }}
      >
        {written ? text.split('\n')[0] : t('Add a note')}
      </Text>
    </BubblePressable>
  );
}

/**
 * One key: 60 tall, soft fill, corner 14. Each RISES in on its own delay (22 ms
 * a key, reading order), so the pad arrives as a sweep rather than a slab.
 * Erase carries its word under the glyph — the one key whose glyph alone was a
 * guess. `.` is lit: it changes what the next two digits mean.
 */
function Key({
  value,
  delay,
  onPress,
}: {
  value: string | 'back';
  delay: number;
  onPress: () => void;
}) {
  const t = useT();
  const back = value === 'back';
  const point = value === '.';
  const press = usePressScale(0.92);
  return (
    <Stagger delay={delay} duration={420} rise={14} style={{ flex: 1 }}>
      <Animated.View style={{ borderRadius: KEY_RADIUS, transform: press.style.transform }}>
        <BubblePressable
          onPress={onPress}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          radius={KEY_RADIUS}
          accessibilityRole="button"
          accessibilityLabel={back ? t('Erase last digit') : point ? t('Decimal point') : value}
          style={({ pressed }) => ({
            height: KEY_HEIGHT,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: KEY_RADIUS,
            overflow: 'hidden',
            // Under the finger it tints: the key being pressed is the answer.
            backgroundColor: pressed ? tint(0.18) : point ? tint(0.12) : soft.fill,
          })}
        >
          {back ? (
            <>
              <MaterialSymbol name="backspace" size={22} color={palette.ink} />
              <Text
                maxFontSizeMultiplier={1.2}
                style={[typeScale.micro, { fontFamily: fonts.uiMedium, color: palette.inkSoft }]}
              >
                {t('Erase')}
              </Text>
            </>
          ) : (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.num,
                fontSize: 26,
                lineHeight: 32,
                fontVariant: ['tabular-nums'],
                color: point ? palette.acc : palette.ink,
              }}
            >
              {value}
            </Text>
          )}
        </BubblePressable>
      </Animated.View>
    </Stagger>
  );
}

/**
 * A list to pick one from — accounts, categories, a transfer's end. Rows with
 * the glyph, the name and a ✓ on the one in force, rather than `ListRow`'s ›:
 * this is a choice, not a door, and a › would promise another screen.
 */
function PickSheet({
  title,
  options,
  selected,
  onPick,
  onDismiss,
}: {
  title: string;
  options: readonly { id: ID; glyph: string; name: string }[];
  selected: ID | null;
  onPick: (id: ID) => void;
  onDismiss: () => void;
}) {
  const t = useT();
  return (
    <Sheet title={title} onDismiss={onDismiss}>
      <View className="overflow-hidden rounded-card bg-surface-alt">
        {options.map((option, index) => (
          <View key={option.id}>
            {index > 0 ? <Separator inset={16} /> : null}
            <PickRow
              glyph={option.glyph}
              name={option.name}
              selected={option.id === selected}
              onPress={() => {
                tap();
                onPick(option.id);
              }}
            />
          </View>
        ))}
      </View>
      <TextButton label={t('Cancel')} onPress={onDismiss} />
    </Sheet>
  );
}

function PickRow({
  glyph,
  name,
  selected,
  onPress,
}: {
  glyph: string;
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius={0}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={name}
      style={(state) => [
        pressedStyle(state),
        {
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          gap: 12,
        },
      ]}
    >
      <Text maxFontSizeMultiplier={1} style={{ fontSize: 20, lineHeight: 26 }}>
        {glyph}
      </Text>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[
          typeScale.body,
          {
            flex: 1,
            fontSize: 16,
            fontFamily: selected ? fonts.uiSemibold : fonts.ui,
            color: selected ? palette.ink : palette.inkSoft,
          },
        ]}
      >
        {name}
      </Text>
      {selected ? <Icon name="check" size={18} color={palette.acc} /> : null}
    </BubblePressable>
  );
}
