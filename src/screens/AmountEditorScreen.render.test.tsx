import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet, Text, View } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { AmountEditorScreen } from './AmountEditorScreen';
import { focalType, palette } from '../theme/tokens';

jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

/**
 * The hero amount on a 360 dp phone: twelve digits and their commas are ~500 dp
 * at the design's 62, and the glass row they sit in is ~330. The number ran off
 * the pane and took the currency with it. It now takes the room the row has
 * left — so this measures the row the way the phone would and reads the size.
 */
describe('the hero amount fits its row', () => {
  const ROW = 330;
  const CURRENCY = 44;

  function editor() {
    const view = render(
      <AmountEditorScreen amount={null} categoryId={null} accountId={null} onBack={() => {}} />,
    );
    const row = view
      .UNSAFE_getAllByType(View)
      .find(
        (node) =>
          typeof node.props.onLayout === 'function' &&
          StyleSheet.flatten(node.props.style)?.height === 70,
      );
    const currency = view
      .UNSAFE_getAllByType(Text)
      .find((node) => typeof node.props.onLayout === 'function');
    if (!row || !currency) throw new Error('hero row not found');
    act(() => {
      fireEvent(row, 'layout', { nativeEvent: { layout: { width: ROW, height: 70 } } });
      fireEvent(currency, 'layout', {
        nativeEvent: { layout: { width: CURRENCY, height: 26 } },
      });
    });
    const type = (key: string, times: number) => {
      for (let i = 0; i < times; i += 1) fireEvent.press(view.getAllByLabelText(key)[0]);
    };
    const size = () => {
      // The hero's roll is the one at 350 ms; `RollingNumber` is memoised, so
      // it is found by its props rather than its type.
      const number = view.UNSAFE_getAllByProps({ duration: 350 })[0];
      return {
        value: number.props.value as string,
        fontSize: StyleSheet.flatten(number.props.style).fontSize as number,
      };
    };
    return { type, size };
  }

  it('a short amount keeps the design size', () => {
    const { type, size } = editor();
    type('5', 3);
    expect(size()).toEqual({ value: '555', fontSize: focalType.amount.fontSize });
  });

  it('twelve digits shrink to the room left beside the caret and currency', () => {
    const { type, size } = editor();
    type('9', 12);
    const { value, fontSize } = size();
    // Ten or twelve, by the log's scale: the cap keeps two for cents.
    expect(value).toMatch(/^9{1,3}(,999){3}$/);
    expect(fontSize).toBeLessThan(focalType.amount.fontSize);
    // ~0.6 em a glyph: the whole string inside what the row has left.
    expect(value.length * 0.6 * fontSize).toBeLessThanOrEqual(ROW - CURRENCY - 19 + value.length);
  });
});

/**
 * 3.1: the empty amount reads at ≥ 3:1 (ink-muted, not 3.0's #3A433F at 1.97:1),
 * the commit says what it saves, and Erase has a word.
 */
describe('the 3.1 keypad', () => {
  it('an empty amount is muted ink, a typed one is ink', () => {
    const view = render(
      <AmountEditorScreen amount={null} categoryId={null} accountId={null} onBack={() => {}} />,
    );
    const color = () =>
      StyleSheet.flatten(view.UNSAFE_getAllByProps({ duration: 350 })[0].props.style).color;
    expect(color()).toBe(palette.inkMuted);
    fireEvent.press(view.getAllByLabelText('7')[0]);
    expect(color()).toBe(palette.ink);
  });

  it('Save is labelled by direction, and Erase is a labelled key', () => {
    const view = render(
      <AmountEditorScreen
        amount={null}
        categoryId={null}
        accountId={null}
        direction="income"
        onBack={() => {}}
      />,
    );
    expect(view.getByText('New income')).toBeTruthy();
    expect(view.getByText('Save income')).toBeTruthy();
    expect(view.getByText('Erase')).toBeTruthy();
    expect(view.getAllByLabelText('Erase last digit').length).toBeGreaterThan(0);
  });

  it('a transfer is "Move money" with a labelled Swap', () => {
    const view = render(
      <AmountEditorScreen
        amount={null}
        categoryId={null}
        accountId={null}
        transfer
        onBack={() => {}}
      />,
    );
    expect(view.getByText('Move money')).toBeTruthy();
    expect(view.getByText('Swap')).toBeTruthy();
    expect(view.getByText('Save transfer')).toBeTruthy();
  });
});
