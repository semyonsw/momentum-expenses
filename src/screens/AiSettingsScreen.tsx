/**
 * AiSettingsScreen — `Settings → AI coach`: the key, the model, the test (3.1).
 *
 *   ‹ Back
 *   AI coach
 *   ╭ ✓ Connected                                  ╮   ← status, with Disconnect
 *   │ gemini-3.8-flash · tested 18:44 · 0.8 s      │
 *   ╰ Disconnect                                   ╯
 *   Provider   [ Google Gemini | OpenAI soon | Claude soon ]
 *   Google AI key
 *   [ AIza…                                      ]
 *   (Paste) (Clear)
 *   Model      [ gemini-3.8-flash      Recommended › ]
 *   (                 Test key                    )   ← in the flow, the one primary
 *
 * ── THE KEY IS TESTED BEFORE IT IS KEPT ────────────────────────────────────
 *
 * What is typed lives in this screen's own state and nowhere else until the
 * test passes; only then does `aiActions.testKey` put it in the keystore. So a
 * mistyped key is never stored, never half-connected, and never in any store a
 * backup could read — and on a failed test the field still holds what was typed,
 * with Google's own reason under it, so fixing one character is one character.
 *
 * ── 3.1: LABELS, AND THE BUTTON IN THE FLOW ────────────────────────────────
 *
 * The field has a visible label above it (`Google AI key`) rather than a kicker
 * and a placeholder; `Paste` and `Clear` are labelled pills under it rather than
 * a ✕ glyph inside it; `Disconnect` is the coral word that opens the danger
 * confirm. `Test key` was a floating pill over the scroll; it is now the full-
 * width primary at the foot of the form, where the eye lands after the field.
 *
 * ── REACHED FROM THE SECTION, IT GOES BACK TO THE CHAT ─────────────────────
 *
 * Tapping the AI coach without a key lands here with a line saying what the key
 * is for, and the ready screen's button is `Open the Finance AI coach` — it opens
 * the chat, and asks the chip's question if a chip was what was tapped.
 *
 * Only Google is live. OpenAI and Claude are drawn, disabled, with `soon`: the
 * control is where it will be.
 */

import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { AiTestOverlay } from '../components/AiTestOverlay';
import { BubblePressable } from '../components/bubbles';
import { DangerTextButton, PrimaryButton, SecondaryButton } from '../components/buttons';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Lamps } from '../components/glass';
import { Icon } from '../components/Icon';
import { pressedStyle } from '../components/motion';
import { ScreenHeader } from '../components/ScreenHeader';
import { Caption, FieldLabel, SettingsTextField } from '../components/SettingsFields';
import { Sheet } from '../components/Sheet';
import { Card, ListRow } from '../components/ui';
import { useLanguage, useT } from '../hooks/useT';
import { DEFAULT_MODEL, checkKeyShape, maskKey } from '../lib/ai/gemini';
import { getKey } from '../lib/ai/secureKey';
import { clipboardAvailable, readClipboard } from '../lib/clipboard';
import { formatClockTime } from '../lib/days';
import { tap } from '../lib/feedback';
import { disconnect, listModels, testKey } from '../state/aiActions';
import { useAi } from '../state/aiStore';
import { danger, fonts, gutter, palette, radius, soft } from '../theme/tokens';

/** How long the testing overlay stays up at the least, so its steps can be read. */
const MIN_TEST_MS = 2500;
/** The pause on the last ✓ before the ready screen replaces it. */
const SETTLE_MS = 450;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface AiSettingsScreenProps {
  /** The section's sparkle or chip brought the user here, rather than Settings. */
  fromSection?: boolean;
  onBack: () => void;
  /** The ready screen's button: the chat, and the question, if any. */
  onOpenChat: () => void;
}

export function AiSettingsScreen({ fromSection, onBack, onOpenChat }: AiSettingsScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const status = useAi((s) => s.status);
  const model = useAi((s) => s.model);
  const lastError = useAi((s) => s.lastError);
  const lastTestedAt = useAi((s) => s.lastTestedAt);
  const latencyMs = useAi((s) => s.latencyMs);
  const ready = status === 'ready';

  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState<string | null>(status === 'error' ? lastError : null);
  const [phase, setPhase] = useState<'form' | 'testing' | 'ready'>('form');
  const [step, setStep] = useState(0);
  const [tested, setTested] = useState<{ masked: string; latencyMs: number | null }>({
    masked: '',
    latencyMs: null,
  });
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [pickingModel, setPickingModel] = useState(false);
  const canPaste = clipboardAvailable();

  /* The test outlives nothing: leaving mid-test must not set state on a dead screen. */
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const typed = keyInput.trim();
  const canTest = typed !== '' || ready;

  async function runTest() {
    if (phase !== 'form') return;
    const key = typed !== '' ? typed : ready ? await getKey() : null;
    if (!key) return;
    // A key of the wrong shape never reaches Google, or the overlay.
    const shape = checkKeyShape(key, lang);
    if (shape) {
      setError(shape);
      return;
    }
    tap();
    setError(null);
    setStep(0);
    setTested({ masked: maskKey(key), latencyMs: null });
    setPhase('testing');
    /*
     * What to fall back to when the test fails for a reason that is not the
     * stored key's fault. A NEW key that fails was never stored (`testKey` only
     * stores a pass), so the old one still works; and "offline" says nothing
     * about any key. Turning a working connection off for either would make every
     * chat say "connect a key first" to somebody whose key is fine.
     */
    const wasReady = useAi.getState().status === 'ready';
    const typedNew = typed !== '';
    const verdict = (failed: { error: string; transient?: boolean }) => {
      // Back to exactly what it was — the last verified test still stands.
      if (wasReady && (typedNew || failed.transient)) useAi.setState({ status: 'ready' });
      else useAi.getState().markError(failed.error);
    };
    useAi.getState().markTesting();

    const started = Date.now();
    const result = await testKey(key, (done) => {
      if (alive.current) setStep(done);
    });
    const left = MIN_TEST_MS - (Date.now() - started);
    if (left > 0) await sleep(left);
    if (!alive.current) {
      // Gone mid-test: record the verdict, show nothing.
      if (result.ok) useAi.getState().markReady(result.latencyMs);
      else verdict(result);
      return;
    }

    if (result.ok) {
      setStep(3);
      await sleep(SETTLE_MS);
      useAi.getState().markReady(result.latencyMs);
      if (!alive.current) return;
      setTested({ masked: maskKey(key), latencyMs: result.latencyMs });
      setKeyInput('');
      setPhase('ready');
    } else {
      verdict(result);
      setError(result.error);
      setPhase('form');
    }
  }

  async function paste() {
    const text = await readClipboard();
    if (text && alive.current) {
      setKeyInput(text);
      setError(null);
    }
  }

  function openModels() {
    setPickingModel(true);
    if (models == null && ready) {
      void listModels().then((found) => {
        if (alive.current) setModels(found);
      });
    }
  }

  const testedLine = [
    model,
    lastTestedAt
      ? t('tested {time}', {
          time: formatClockTime(
            new Date(lastTestedAt).getHours(),
            new Date(lastTestedAt).getMinutes(),
          ),
        })
      : null,
    latencyMs != null ? t('{s} s', { s: (latencyMs / 1000).toFixed(1) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const statusLine = ready
    ? { title: t('Connected'), detail: testedLine, tone: 'accent' as const }
    : status === 'error'
      ? { title: t('Key failed the test'), detail: lastError ?? '', tone: 'coral' as const }
      : status === 'testing'
        ? { title: t('Testing…'), detail: '', tone: 'muted' as const }
        : {
            title: t('Not connected'),
            detail: t('Add a key below to turn it on.'),
            tone: 'muted' as const,
          };

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section="Settings" />
      <ScreenHeader title={t('AI coach')} onBack={onBack} />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: gutter,
          paddingTop: 8,
          paddingBottom: 40,
          gap: 20,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {fromSection && !ready ? (
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ fontFamily: fonts.ui, fontSize: 15, lineHeight: 20, color: palette.ink }}
          >
            {t('Connect a Google AI key to use AI in your finances.')}
          </Text>
        ) : null}

        {/* THE STATUS LINE: whether it works, and the one way to turn it off. */}
        <Card tone={ready ? 'accent' : 'default'} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {ready ? <Icon name="check" size={16} color={palette.acc} /> : null}
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.uiSemibold,
                fontSize: 15,
                lineHeight: 20,
                color:
                  statusLine.tone === 'accent'
                    ? palette.acc
                    : statusLine.tone === 'coral'
                      ? danger
                      : palette.ink,
              }}
            >
              {statusLine.title}
            </Text>
          </View>
          {statusLine.detail ? (
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: ready ? 'monospace' : fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: palette.inkMuted,
              }}
            >
              {statusLine.detail}
            </Text>
          ) : null}
          {ready ? (
            <View style={{ marginTop: 4 }}>
              {/* Coral, like every door into a destructive confirm; the sheet asks. */}
              <DangerTextButton
                label={t('Disconnect')}
                onPress={() => setConfirmingDisconnect(true)}
              />
            </View>
          ) : null}
        </Card>

        <View>
          <FieldLabel>{t('Provider')}</FieldLabel>
          <ProviderControl />
        </View>

        <View>
          <FieldLabel>{t('Google AI key')}</FieldLabel>
          <SettingsTextField
            label={t('Google AI key')}
            value={keyInput}
            onChangeText={(value) => {
              setKeyInput(value);
              setError(null);
            }}
            placeholder={ready ? t('A new key replaces the one in use') : 'AIza…'}
            monospace
            invalid={error != null}
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            importantForAutofill="no"
          />
          {canPaste || keyInput !== '' ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {canPaste ? (
                <SecondaryButton label={t('Paste')} onPress={() => void paste()} />
              ) : null}
              {keyInput !== '' ? (
                <SecondaryButton
                  label={t('Clear')}
                  accessibilityLabel={t('Clear the key')}
                  onPress={() => {
                    setKeyInput('');
                    setError(null);
                  }}
                />
              ) : null}
            </View>
          ) : null}
          {error ? (
            <Caption tone="coral">{`${t('That key didn’t work.')} ${error}`}</Caption>
          ) : (
            <Caption>{t('Get one in Google AI Studio. It stays on this phone.')}</Caption>
          )}
        </View>

        <View>
          <FieldLabel>{t('Model')}</FieldLabel>
          <Card padding={14} style={{ paddingVertical: 0 }}>
            <ListRow
              title={model}
              value={model === DEFAULT_MODEL ? t('Recommended') : undefined}
              valueTone="muted"
              divider={false}
              accessibilityLabel={`${t('Model')}: ${model}`}
              onPress={openModels}
            />
          </Card>
          <Caption>
            {t('Reads amounts, categories and budgets. Changes nothing until you tap Apply.')}
          </Caption>
        </View>

        <PrimaryButton
          label={ready && typed === '' ? t('Test again') : t('Test key')}
          icon="sparkle"
          disabled={!canTest}
          onPress={() => void runTest()}
        />
      </KeyboardAwareScrollView>

      {pickingModel ? (
        <Sheet title={t('Model')} onDismiss={() => setPickingModel(false)}>
          {(models && models.length > 0 ? models : [model, DEFAULT_MODEL])
            .filter((id, index, all) => all.indexOf(id) === index)
            .map((id) => (
              <BubblePressable
                key={id}
                onPress={() => {
                  useAi.getState().setModel(id);
                  setPickingModel(false);
                }}
                radius={radius.row}
                accessibilityRole="radio"
                accessibilityState={{ selected: id === model }}
                accessibilityLabel={id}
                style={(state) => [
                  pressedStyle(state),
                  {
                    minHeight: 52,
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderBottomWidth: 1,
                    borderBottomColor: palette.hairline,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    flex: 1,
                    fontFamily: id === model ? fonts.uiSemibold : fonts.ui,
                    fontSize: 15,
                    color: id === model ? palette.acc : palette.ink,
                  }}
                >
                  {id}
                </Text>
                {id === model ? <Icon name="check" size={16} color={palette.acc} /> : null}
              </BubblePressable>
            ))}
          <Text
            maxFontSizeMultiplier={1.3}
            style={{
              marginVertical: 10,
              fontFamily: fonts.ui,
              fontSize: 13,
              lineHeight: 18,
              color: palette.inkMuted,
            }}
          >
            {ready
              ? models == null
                ? t('Asking Google which models this key can use…')
                : t('Changing the model is tested on your next question.')
              : t('Connect a key to see every model it can use.')}
          </Text>
        </Sheet>
      ) : null}

      {confirmingDisconnect ? (
        <ConfirmSheet
          tone="danger"
          title={t('Disconnect the AI?')}
          body={t(
            'The key is removed from this phone. Your chats stay, and nothing in your log changes.',
          )}
          confirmLabel={t('Disconnect')}
          onConfirm={() => {
            setConfirmingDisconnect(false);
            void disconnect();
          }}
          onCancel={() => setConfirmingDisconnect(false)}
        />
      ) : null}

      {phase !== 'form' ? (
        <AiTestOverlay
          phase={phase}
          step={step}
          maskedKey={tested.masked}
          model={model}
          latencyMs={tested.latencyMs}
          ctaLabel={t('Open the Finance AI coach')}
          onCta={onOpenChat}
          onDismiss={() => setPhase('form')}
        />
      ) : null}
    </View>
  );
}

/**
 * The provider row: Google chosen, the other two drawn where they will be.
 *
 * Not `Segmented`: that control's segments are all choosable, and two of these
 * three are not. The chosen one is the same filled light pill `Segmented` uses.
 */
function ProviderControl() {
  const t = useT();
  const options = [
    { key: 'google', label: t('Google Gemini'), live: true },
    { key: 'openai', label: 'OpenAI', live: false },
    { key: 'claude', label: 'Claude', live: false },
  ];
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('Provider')}
      style={{
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        padding: 4,
        borderRadius: radius.pill,
        backgroundColor: soft.fillStrong,
      }}
    >
      {options.map((option) => (
        <View
          key={option.key}
          accessibilityRole="radio"
          accessibilityState={{ selected: option.live, disabled: !option.live }}
          accessibilityLabel={option.live ? option.label : `${option.label}, ${t('soon')}`}
          style={{
            flex: option.live ? 1.4 : 1,
            height: 36,
            borderRadius: radius.pill,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: option.live ? palette.ink : 'transparent',
          }}
        >
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={{
              fontFamily: option.live ? fonts.uiSemibold : fonts.uiMedium,
              fontSize: 14,
              lineHeight: 18,
              color: option.live ? '#06120A' : palette.inkFaint,
            }}
          >
            {option.label}
          </Text>
          {option.live ? null : (
            <Text
              maxFontSizeMultiplier={1.2}
              style={{
                fontFamily: fonts.ui,
                fontSize: 12.5,
                lineHeight: 16,
                color: palette.inkFaint,
              }}
            >
              {t('soon')}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}
