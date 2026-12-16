/**
 * AiChangesCard — a suggested change, in the chat, waiting for a tap (3.1).
 *
 *   ╭ lit card ──────────────────────────────────╮
 *   │ Suggested changes                  Applied │
 *   │ Fun                                        │
 *   │ Monthly budget          ~~—~~ → 6,000 AMD  │
 *   │ You spent 11,200 there in November.        │
 *   │ ( ✓ Apply )   Discard                      │
 *   ╰────────────────────────────────────────────╯
 *
 * The model SUGGESTS; nothing is written until `Apply`, and the shell's toast
 * carries an Undo. Applied whole — every field has its own editor already, and a
 * card that let rows be ticked off one by one would be a second, worse editor.
 *
 * 3.1: the card is the one lit card in the thread (the theme's c2 at 6% with a
 * 32% edge), `Apply` is an accent outlined pill with a tick and `Discard` a bare
 * muted word — 3.0 made Apply a full gradient pill, which spent the screen's
 * loudest colour on a card that may be one of several in a long chat; the
 * composer's `Send` is the gradient here.
 *
 * The rows are the ones STORED with the message (`describeChanges` ran when the
 * answer arrived), not recomputed here: after Apply the stores hold the new
 * values, and a `from` read now would say `1:30 → 1:30`. An empty `from` — a new
 * budget — draws only the new value rather than a struck-out blank.
 */

import { Text, View } from 'react-native';

import { SecondaryButton, TextButton } from './buttons';
import { Icon } from './Icon';
import { useT } from '../hooks/useT';
import type { ChangesChatBlock } from '../state/aiStore';
import { fonts, palette, radius, soft, tint } from '../theme/tokens';

export function AiChangesCard({
  block,
  onApply,
  onDiscard,
}: {
  block: ChangesChatBlock;
  onApply: () => void;
  onDiscard: () => void;
}) {
  const t = useT();
  const pending = block.status === 'pending';
  const discarded = block.status === 'discarded';

  return (
    <View
      accessibilityLabel={t('Suggested changes')}
      style={{
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: discarded ? soft.edge : tint(0.32),
        backgroundColor: discarded ? soft.fill : tint(0.06),
        opacity: discarded ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          accessibilityRole="header"
          style={{
            flex: 1,
            fontFamily: fonts.uiSemibold,
            fontSize: 16,
            lineHeight: 22,
            color: palette.ink,
          }}
        >
          {t('Suggested changes')}
        </Text>
        {block.status === 'accepted' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="check" size={14} color={palette.acc} />
            <Text
              style={{
                fontFamily: fonts.uiSemibold,
                fontSize: 13,
                lineHeight: 18,
                color: palette.acc,
              }}
            >
              {t('Applied')}
            </Text>
          </View>
        ) : discarded ? (
          <Text
            style={{
              fontFamily: fonts.uiMedium,
              fontSize: 13,
              lineHeight: 18,
              color: palette.inkMuted,
            }}
          >
            {t('Discarded')}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        {block.rows.map((row, index) => (
          <View key={`${index}-${row.subject}-${row.label}`}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.ui,
                fontSize: 12.5,
                lineHeight: 16,
                color: palette.inkMuted,
              }}
            >
              {row.subject}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{
                  flex: 1,
                  fontFamily: fonts.uiMedium,
                  fontSize: 14,
                  lineHeight: 20,
                  color: palette.ink,
                }}
              >
                {row.label}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                {row.from ? (
                  <>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.3}
                      style={{
                        flexShrink: 1,
                        textDecorationLine: 'line-through',
                        fontFamily: fonts.num,
                        fontSize: 14,
                        lineHeight: 20,
                        fontVariant: ['tabular-nums'],
                        color: palette.inkFaint,
                      }}
                    >
                      {row.from}
                    </Text>
                    <Text
                      style={{
                        marginHorizontal: 4,
                        fontFamily: fonts.ui,
                        fontSize: 14,
                        color: palette.inkFaint,
                      }}
                    >
                      →
                    </Text>
                  </>
                ) : null}
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    flexShrink: 1,
                    fontFamily: fonts.numBold,
                    fontSize: 14,
                    lineHeight: 20,
                    fontVariant: ['tabular-nums'],
                    color: palette.acc,
                  }}
                >
                  {row.to}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      {block.why ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
        >
          {block.why}
        </Text>
      ) : null}

      {pending ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SecondaryButton
            label={t('Apply')}
            icon="check"
            tone="accent"
            accessibilityLabel={t('Apply changes')}
            onPress={onApply}
          />
          <TextButton label={t('Discard')} onPress={onDiscard} />
        </View>
      ) : null}
    </View>
  );
}
