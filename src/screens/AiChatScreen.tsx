/**
 * AiChatScreen — the conversation with the AI coach about the money (3.1).
 *
 *   ‹ Back                      (⟲ Past chats) (+ New chat)
 *   (✦) AI coach
 *       Reads your amounts on this phone
 *                              Where did November go? ▸
 *   ╭ November came to 61,400 AMD…                    ╮
 *   │ Food            22.8k  ▬▬▬▬▬▬▬▬▬▬▬▬            │  ← one card per answer
 *   ╰─────────────────────────────────────────────────╯
 *   ╭ Suggested changes … ( ✓ Apply )  Discard        ╮  ← its own, lit
 *   [Last 5 months] [Where to cut back] [App guide] →
 *   ( Ask, or say what you spent…          (↑ Send) )
 *
 * ── IT SAYS WHAT IT READS ──────────────────────────────────────────────────
 *
 * The context sent with a question is the money log alone, and the line under
 * the title says so, so there is never a question about what it can see.
 *
 * ── A REAL HEADER, AND EVERY BUTTON SAYS ITS WORD ──────────────────────────
 *
 * 3.0's top was a glass bar with three bare circles (‹, ⟲, +) and a kicker for a
 * title. 3.1 uses the pushed screens' `ScreenHeader`: `‹ Back`, the labelled
 * pills `Past chats` and `New chat`, and `AI coach` at page-title size beside the
 * assistant's own orb (never the theme's — see `AiOrb`). The send button is the
 * word `Send` on the gradient, not a chevron in a circle. The pills appear only
 * when they can do something (an archive to open, a chat to file) and never
 * while an answer is on its way — it would land in a new, empty chat.
 *
 * ── THE SCREEN IS COMPOSITION ──────────────────────────────────────────────
 *
 * Every decision is elsewhere: what is sent and what the answer means is
 * `state/aiActions.ts` over `lib/ai/`, how blocks group into cards is
 * `lib/aiChatLayout.ts`, and how a block is drawn is `components/AiBlocks.tsx`.
 * This file lays them out, keeps the list scrolled to the newest message, and
 * owns one piece of state — the draft in the composer.
 *
 * A changes card's `Apply` goes to the shell rather than straight to the store,
 * because the toast that says what happened — with its Undo — has to be raised
 * by something that outlives this screen. Deleting a past chat raises the same
 * toast (`onToast`): `Delete` acts at once and Undo puts the chat back where it
 * was, messages and suggestions and all (U14).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Animated, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnswerCard, ErrorAnswer, Typing, UserBubble } from '../components/AiBlocks';
import { AiChangesCard } from '../components/AiChangesCard';
import { AiOrb } from '../components/AiOrb';
import { BubblePressable } from '../components/bubbles';
import { GradientFill, TextButton } from '../components/buttons';
import { Sheet } from '../components/Sheet';
import { ScreenHeader } from '../components/ScreenHeader';
import { Card, Chip, ListRow, SectionHeading } from '../components/ui';
import { Lamps, type ToastAction } from '../components/glass';
import { Icon } from '../components/Icon';
import { Stagger, pressedStyle } from '../components/motion';
import { useAiPrompts } from '../hooks/useAiPrompts';
import { useFollow, useKeyboardOverlap } from '../hooks/useKeyboard';
import { useLanguage, usePlural, useT } from '../hooks/useT';
import { groupAnswerBlocks } from '../lib/aiChatLayout';
import { dayKey, formatShortDay } from '../lib/days';
import { tap } from '../lib/feedback';
import { liftedBottom } from '../lib/keyboard';
import { discardChanges, expensesContext, sendMessage } from '../state/aiActions';
import { useAi, type AiMessage } from '../state/aiStore';
import { fonts, gutter, motion, palette, radius, soft } from '../theme/tokens';

/** The composer's line, and how many lines it shows before it scrolls inside. */
const COMPOSER_LINE = 22;
const COMPOSER_MAX_LINES = 4;
/** The composer's foot above the gesture strip — or above the keyboard. */
const COMPOSER_GAP = 12;

/** What the screen says about itself, in English keys. */
const META = {
  title: 'AI coach',
  line: 'Reads your amounts on this phone',
  emptyTitle: 'Ask about your money',
  emptyLine: 'Or say what you spent, and tap Apply to log it.',
  placeholder: 'Ask, or say what you spent…',
};

export interface AiChatScreenProps {
  /** A question to ask on arrival — the chip that opened this chat. */
  prompt?: string;
  /** Called once the arrival question has been sent, so it is not sent again. */
  onPromptSent: () => void;
  onBack: () => void;
  /** `Apply` on a suggested changes card — the shell shows the Undo. */
  onApplyChanges: (messageId: string) => void;
  /** The shell's toast, which outlives this screen — the past-chat delete's Undo. */
  onToast: (text: string, action?: ToastAction) => void;
}

export function AiChatScreen({
  prompt,
  onPromptSent,
  onBack,
  onApplyChanges,
  onToast,
}: AiChatScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const plural = usePlural();
  const insets = useSafeAreaInsets();
  const meta = META;
  const messages = useAi((s) => s.chat);
  const pending = useAi((s) => s.pending);
  const retrying = useAi((s) => s.retrying);
  const prompts = useAiPrompts();
  /* Filled in by the composer, which owns the draft — see `Composer`. */
  const clearDraft = useRef<() => void>(() => undefined);
  const [showingHistory, setShowingHistory] = useState(false);
  const archived = useAi((s) => s.archive);
  const scrollRef = useRef<ScrollView>(null);

  /* The arrival question, exactly once. */
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current) return;
    sent.current = true;
    void sendMessage(prompt);
    onPromptSent();
  }, [onPromptSent, prompt]);

  /* How much is being read, counted once per question rather than per render. */
  const reading = useMemo(() => {
    if (!pending) return '';
    const count = expensesContext().count;
    return t('Reading {count} {noun} of amounts…', {
      count,
      noun: plural(count, { one: t('month'), many: t('months') }),
    });
  }, [pending, plural, t]);

  const ask = (text: string) => {
    const question = text.trim();
    if (!question || pending) return;
    tap();
    clearDraft.current();
    void sendMessage(question);
  };

  /*
   * `+` files the chat in the history and opens an empty one. It used to delete
   * it — with a confirm, for a suggestion not yet added — and a chat now lives on
   * in the history with its suggestion still there to add, so there is nothing
   * left to confirm.
   */
  const startNew = () => useAi.getState().clearChat();

  /** The pill's resting height — one line. It grows to four (`Composer`). */
  const composerHeight = 56;
  /** What the pill measures now, so the thread clears a grown composer too. */
  const [composerDrawn, setComposerDrawn] = useState(composerHeight);

  /*
   * THE KEYBOARD. Android moves nothing for it (`lib/keyboard.ts`), so the
   * composer and its chips ride it themselves: their foot sits COMPOSER_GAP
   * above the gesture strip at rest and the same gap above the keyboard while
   * it is up. A transform rather than `bottom`, so the bar glides with the
   * IME's slide instead of jumping a frame after it; the resting `bottom` is
   * unchanged. The thread's padding grows by the same lift, in layout, so its
   * newest message ends above the raised composer and not under it.
   */
  const overlap = useKeyboardOverlap();
  const restingFoot = liftedBottom(0, insets.bottom, COMPOSER_GAP);
  const composerFoot = liftedBottom(overlap, insets.bottom, COMPOSER_GAP);
  const lift = useFollow(restingFoot - composerFoot);

  /* The keyboard opening is the moment the newest answer must be in view. */
  useEffect(() => {
    if (overlap > 0) scrollRef.current?.scrollToEnd({ animated: true });
  }, [overlap]);
  const chipsHeight = messages.length > 0 ? 52 : 0;

  const actions = [
    ...(archived.length > 0 && !pending
      ? [
          {
            key: 'past',
            label: t('Past chats'),
            icon: 'history' as const,
            onPress: () => setShowingHistory(true),
          },
        ]
      : []),
    ...(messages.length > 0 && !pending
      ? [
          {
            key: 'new',
            label: t('New chat'),
            icon: 'plus' as const,
            accessibilityLabel: t('Start a new chat'),
            onPress: startNew,
          },
        ]
      : []),
  ];

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section="Expenses" />

      <ScreenHeader
        title={t(meta.title)}
        subtitle={t(meta.line)}
        onBack={onBack}
        actions={actions}
        leading={<AiOrb size={30} glyph={15} />}
      />

      <ScrollView
        ref={scrollRef}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{
          paddingTop: 12,
          paddingBottom: composerFoot + composerDrawn + chipsHeight + 24,
          paddingHorizontal: gutter,
          gap: 12,
        }}
      >
        {messages.length === 0 && !pending ? (
          <EmptyChat
            title={t(meta.emptyTitle)}
            line={t(meta.emptyLine)}
            prompts={prompts.map((p) => ({ key: p.key, label: p.label }))}
            onAsk={ask}
          />
        ) : null}

        {messages.map((message, index) => (
          <Stagger key={message.id} duration={motion.enter}>
            <Message
              message={message}
              // Only the LAST error retries: an older one's question has later
              // turns after it, and its answer would land at the bottom with no
              // question beside it.
              onRetry={
                index === messages.length - 1 ? (m) => void sendMessage(m.retry, m.id) : undefined
              }
              onApplyChanges={() => onApplyChanges(message.id)}
              onDiscardChanges={() => discardChanges(message.id)}
            />
          </Stagger>
        ))}

        {pending ? (
          <Typing caption={retrying ? t('Google is busy — asking again…') : reading} />
        ) : null}
      </ScrollView>

      <Animated.View
        style={{
          position: 'absolute',
          left: gutter,
          right: gutter,
          bottom: restingFoot,
          transform: [{ translateY: lift }],
        }}
        pointerEvents="box-none"
      >
        {/* The suggestions, above the composer once a chat has started; before
            that they are the empty state's own list. */}
        {messages.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={{ gap: 8, paddingBottom: 12, paddingHorizontal: gutter }}
          >
            {prompts.map((p) => (
              <Chip
                key={p.key}
                label={p.chip}
                accessibilityLabel={p.label}
                onPress={() => ask(p.label)}
              />
            ))}
          </ScrollView>
        ) : null}

        <Composer
          placeholder={t(meta.placeholder)}
          pending={pending}
          height={composerHeight}
          onHeight={setComposerDrawn}
          onAsk={ask}
          clearRef={clearDraft}
        />
      </Animated.View>

      {showingHistory ? (
        <Sheet title={t('Past chats')} onDismiss={() => setShowingHistory(false)}>
          {archived.length === 0 ? (
            <Text
              style={{
                fontFamily: fonts.ui,
                fontSize: 15,
                lineHeight: 20,
                color: palette.inkMuted,
              }}
            >
              {t('No past chats yet.')}
            </Text>
          ) : null}
          {archived.map((chat, index) => (
            <View
              key={chat.id}
              style={{
                minHeight: 60,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderTopWidth: index > 0 ? 1 : 0,
                borderTopColor: palette.hairline,
              }}
            >
              <BubblePressable
                onPress={() => {
                  useAi.getState().openArchived(chat.id);
                  setShowingHistory(false);
                }}
                radius={radius.inner}
                accessibilityRole="button"
                accessibilityLabel={t('Open {title}', { title: chat.title })}
                style={(state) => [
                  pressedStyle(state),
                  { flex: 1, minWidth: 0, paddingVertical: 10 },
                ]}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.uiMedium,
                    fontSize: 15,
                    lineHeight: 20,
                    color: palette.ink,
                  }}
                >
                  {chat.title}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.ui,
                    fontSize: 13,
                    lineHeight: 18,
                    color: palette.inkMuted,
                  }}
                >
                  {`${formatShortDay(dayKey(chat.updatedAt), lang)} · ${t('{count} messages', {
                    count: chat.messages.length,
                  })}`}
                </Text>
              </BubblePressable>
              <TextButton
                label={t('Delete')}
                accessibilityLabel={t('Delete chat {title}', { title: chat.title })}
                onPress={() => {
                  // One tap, and the Undo puts it back exactly (U14) — see
                  // `lib/ai/chatArchive.ts` for why not a confirm.
                  const deleted = useAi.getState().deleteArchived(chat.id);
                  if (!deleted) return;
                  onToast(t('Chat deleted'), {
                    label: t('Undo'),
                    onPress: () => useAi.getState().restoreArchived(deleted),
                  });
                }}
              />
            </View>
          ))}
          <Text
            maxFontSizeMultiplier={1.3}
            style={{
              marginTop: 12,
              fontFamily: fonts.ui,
              fontSize: 13,
              lineHeight: 18,
              color: palette.inkMuted,
            }}
          >
            {t('Kept on this phone and in your backups.')}
          </Text>
        </Sheet>
      ) : null}
    </View>
  );
}

function Message({
  message,
  onRetry,
  onApplyChanges,
  onDiscardChanges,
}: {
  message: AiMessage;
  onRetry?: (message: Extract<AiMessage, { role: 'error' }>) => void;
  onApplyChanges: () => void;
  onDiscardChanges: () => void;
}) {
  if (message.role === 'user') return <UserBubble text={message.text} />;
  if (message.role === 'error') {
    return (
      <ErrorAnswer
        text={message.text}
        onRetry={message.retry && onRetry ? () => onRetry(message) : undefined}
      />
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {groupAnswerBlocks(message.blocks).map((group, index) =>
        group.kind === 'answer' ? (
          <AnswerCard key={index} blocks={group.blocks} />
        ) : (
          <AiChangesCard
            key={index}
            block={group.block}
            onApply={onApplyChanges}
            onDiscard={onDiscardChanges}
          />
        ),
      )}
    </View>
  );
}

/** Before the first question: one line, and the suggestions as rows. */
function EmptyChat({
  title,
  line,
  prompts,
  onAsk,
}: {
  title: string;
  line: string;
  prompts: { key: string; label: string }[];
  onAsk: (text: string) => void;
}) {
  return (
    <View style={{ paddingTop: 8 }}>
      <SectionHeading title={title} />
      <Text
        maxFontSizeMultiplier={1.3}
        style={{
          fontFamily: fonts.ui,
          fontSize: 14,
          lineHeight: 20,
          color: palette.inkMuted,
          marginBottom: 12,
        }}
      >
        {line}
      </Text>
      <Card padding={14} style={{ paddingVertical: 2 }}>
        {prompts.map((prompt, index) => (
          <ListRow
            key={prompt.key}
            title={prompt.label}
            icon="sparkle"
            divider={index < prompts.length - 1}
            onPress={() => onAsk(prompt.label)}
          />
        ))}
      </Card>
    </View>
  );
}

/**
 * The field and ➤, and the one piece of state that changes on every keystroke.
 *
 * Its own component so that typing re-renders the composer and nothing else: with
 * the draft in the screen, every character re-rendered the whole conversation —
 * each message, each proposal card, each entrance — and a long chat typed like a
 * slow one. `clearRef` is how the screen empties it: a chip or a suggestion asked
 * from the thread clears the draft in the same batch as it always did.
 *
 * ── IT GROWS TO FOUR LINES, AND RETURN IS A NEW LINE (U26) ────────────────
 *
 * A question about a training block is often two sentences, and a one-line
 * field scrolled the start of it out of sight while it was typed. The field
 * grows 1 → 4 lines (22 each) and then scrolls inside itself; `Send` stays at the
 * bottom of the pill, where the thumb already is. Return now inserts a line
 * break rather than sending: a multi-line field whose return sends cannot hold
 * a second line, and ➤ is right there. The rejected alternative was keeping
 * return-sends on a growing field, which only grows by wrapping.
 */
function Composer({
  placeholder,
  pending,
  height,
  onHeight,
  onAsk,
  clearRef,
}: {
  placeholder: string;
  pending: boolean;
  /** One line's pill. */
  height: number;
  onHeight: (height: number) => void;
  onAsk: (text: string) => void;
  clearRef: MutableRefObject<() => void>;
}) {
  const [draft, setDraft] = useState('');
  const clear = useCallback(() => setDraft(''), []);
  clearRef.current = clear;
  // One 22 line centred in the resting pill; four of them at most.
  const padY = (height - COMPOSER_LINE) / 2;
  return (
    <View
      style={{
        borderRadius: 28,
        borderWidth: 1,
        borderColor: 'rgba(236,241,238,0.1)',
        // Opaque under the 7% wash: the thread scrolls beneath the composer.
        backgroundColor: palette.bg,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          minHeight: height,
          flexDirection: 'row',
          alignItems: 'flex-end',
          paddingLeft: 18,
          paddingRight: 6,
          backgroundColor: soft.fillStrong,
        }}
        onLayout={(e) => onHeight(Math.round(e.nativeEvent.layout.height))}
      >
        {/*
          No keyboard padding on the field: the screen lifts the whole bar
          above the keyboard (see THE KEYBOARD in `AiChatScreen`). Under the
          old `pan` mode this field carried a padding that reached the foot of
          the screen, so the rect Android revealed was the whole pill and not
          just its text line; nothing reads that rect any more.
        */}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={palette.inkFaint}
          multiline
          scrollEnabled
          accessibilityLabel={placeholder}
          maxFontSizeMultiplier={1.3}
          style={{
            flex: 1,
            fontFamily: fonts.ui,
            fontSize: 16,
            lineHeight: COMPOSER_LINE,
            color: palette.ink,
            paddingHorizontal: 0,
            paddingTop: padY,
            paddingBottom: padY,
            // Grows with its text to four lines, then scrolls inside.
            maxHeight: COMPOSER_LINE * COMPOSER_MAX_LINES + padY * 2,
            textAlignVertical: 'top',
          }}
        />
        <View style={{ paddingBottom: (height - 44) / 2 }}>
          <SendButton live={draft.trim() !== '' && !pending} onPress={() => onAsk(draft)} />
        </View>
      </View>
    </View>
  );
}

/** `↑ Send` on the gradient — the screen's one primary, labelled like every button. */
function SendButton({ live, onPress }: { live: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <BubblePressable
      onPress={onPress}
      disabled={!live}
      radius="pill"
      bubbleColor={palette.onAcc}
      accessibilityRole="button"
      accessibilityLabel={t('Send')}
      accessibilityState={{ disabled: !live }}
      style={{
        height: 44,
        paddingLeft: 14,
        paddingRight: 16,
        borderRadius: radius.pill,
        overflow: 'hidden',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: live ? 1 : 0.4,
      }}
    >
      <GradientFill />
      <Icon name="arrow-up" size={16} color={palette.onAcc} />
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 20, color: palette.onAcc }}
      >
        {t('Send')}
      </Text>
    </BubblePressable>
  );
}
