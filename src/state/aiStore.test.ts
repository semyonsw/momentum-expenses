import { beforeEach, describe, expect, it } from 'vitest';

import {
  ARCHIVE_CAP,
  CHAT_CAP,
  chatsForBackup,
  sanitizeAi,
  useAi,
  type AiMessage,
} from './aiStore';

/**
 * The assistant's store. What matters is what survives: the cap, the archive,
 * a blob from disk — the 3.0.0 build's, still keyed by Momentum's three
 * sections — that rehydrates to this app's chat and nothing else, and a card
 * whose status follows it wherever the chat goes.
 */

const user = (id: string, text = id): AiMessage => ({ id, role: 'user', text, at: '2026-09-27' });

beforeEach(() => {
  useAi.setState(sanitizeAi({}));
});

describe('the chat', () => {
  it('is capped', () => {
    for (let i = 0; i < CHAT_CAP + 5; i += 1) useAi.getState().appendMessage(user(`m${i}`));
    const chat = useAi.getState().chat;
    expect(chat).toHaveLength(CHAT_CAP);
    expect(chat[0].id).toBe('m5');
  });

  it('removes one message by id', () => {
    useAi.getState().appendMessage(user('a'));
    useAi.getState().appendMessage(user('b'));
    useAi.getState().removeMessage('a');
    expect(useAi.getState().chat.map((m) => m.id)).toEqual(['b']);
  });
});

describe('the status', () => {
  it('records the test and clears it on disconnect', () => {
    useAi.getState().markReady(812.4, new Date('2026-09-27T18:44:00Z'));
    expect(useAi.getState()).toMatchObject({
      status: 'ready',
      latencyMs: 812,
      lastTestedAt: '2026-09-27T18:44:00.000Z',
    });
    useAi.getState().markOff();
    expect(useAi.getState()).toMatchObject({ status: 'off', latencyMs: null });
  });
});

describe('rehydration', () => {
  it('turns an interrupted test into off rather than a phantom ready', () => {
    expect(sanitizeAi({ status: 'testing' }).status).toBe('off');
    expect(sanitizeAi({ status: 'ready' }).status).toBe('ready');
    expect(sanitizeAi({ status: 'party' }).status).toBe('off');
  });

  it('survives garbage without losing what was good', () => {
    const clean = sanitizeAi({
      model: '  ',
      chats: {
        Expenses: [
          user('ok'),
          { id: 'bad' },
          { role: 'user', text: 'no id' },
          {
            id: 'ans',
            role: 'model',
            raw: '{}',
            blocks: [
              { type: 'text', text: 'kept' },
              { type: 'proposal', proposalId: 'missing' },
              { type: 'image' },
            ],
          },
        ],
      },
    });
    expect(clean.model).toBe('gemini-3.8-flash');
    expect(clean.chat.map((m) => m.id)).toEqual(['ok', 'ans']);
    const answer = clean.chat[1];
    expect(answer.role === 'model' && answer.blocks).toEqual([{ type: 'text', text: 'kept' }]);
    expect(sanitizeAi({ chats: { Expenses: 'not a list' } }).chat).toEqual([]);
  });

  it('reads the 3.0.0 blob: the Expenses chat and history, nothing of the other sections', () => {
    const clean = sanitizeAi({
      provider: 'google',
      model: 'gemini-3.8-flash',
      status: 'ready',
      chats: { Workout: [user('w')], Tasks: [user('t')], Expenses: [user('e')] },
      archive: {
        Workout: [{ id: 'cw', title: 'W', messages: [user('w0')] }],
        Expenses: [{ id: 'ce', title: 'E', messages: [user('e0')] }],
      },
      proposals: { p1: { proposal: { kind: 'new', rows: [] }, status: 'pending' } },
      pending: { Workout: false, Tasks: false, Expenses: false },
    });
    expect(clean.status).toBe('ready');
    expect(clean.chat.map((m) => m.id)).toEqual(['e']);
    expect(clean.archive.map((c) => c.id)).toEqual(['ce']);
  });

  it('is stored under the key the installed app has always used, in the same shape', () => {
    expect(useAi.persist.getOptions().name).toBe('ai');
    expect(useAi.persist.getOptions().version).toBe(1);
    useAi.getState().appendMessage(user('e'));
    const partialize = useAi.persist.getOptions().partialize as (s: object) => object;
    const written = partialize(useAi.getState()) as Record<string, unknown>;
    expect(written).toMatchObject({
      chats: { Expenses: [user('e')] },
      archive: { Expenses: [] },
      proposals: {},
    });
    expect(written).not.toHaveProperty('pending');
    expect(sanitizeAi(written).chat).toEqual([user('e')]);
  });
});

describe('the history of past chats', () => {
  it('files the chat on New chat instead of deleting it', () => {
    useAi.getState().appendMessage(user('q1', 'Where did August go?'));
    useAi.getState().clearChat();
    const { chat, archive } = useAi.getState();
    expect(chat).toEqual([]);
    expect(archive).toHaveLength(1);
    expect(archive[0].title).toBe('Where did August go?');
  });

  it('files nothing for a chat nobody asked anything in', () => {
    useAi.getState().clearChat();
    expect(useAi.getState().archive).toEqual([]);
  });

  it('reopens a past chat, and files the open one in its place', () => {
    useAi.getState().appendMessage(user('old', 'Old question'));
    useAi.getState().clearChat();
    const oldId = useAi.getState().archive[0].id;
    useAi.getState().appendMessage(user('new', 'New question'));
    useAi.getState().openArchived(oldId);
    const { chat, archive } = useAi.getState();
    expect(chat.map((m) => m.id)).toEqual(['old']);
    expect(archive.map((c) => c.title)).toEqual(['New question']);
  });

  it('puts a deleted past chat back exactly on Undo — messages and order (U14)', () => {
    // Three past chats, newest first: C, B, A.
    for (const name of ['A', 'B', 'C']) {
      useAi.getState().appendMessage(user(`q${name}`, name));
      useAi.getState().clearChat();
    }
    useAi.getState().appendMessage(user('open', 'Still open'));
    const before = useAi.getState();
    const middle = before.archive[1];
    expect(middle.title).toBe('B');

    const deleted = useAi.getState().deleteArchived(middle.id);
    expect(deleted).not.toBeNull();
    expect(useAi.getState().archive.map((c) => c.title)).toEqual(['C', 'A']);

    useAi.getState().restoreArchived(deleted!);
    const after = useAi.getState();
    expect(after.archive).toEqual(before.archive);
    // Still a PAST chat: the open one is untouched.
    expect(after.chat).toEqual(before.chat);

    // A second Undo changes nothing.
    useAi.getState().restoreArchived(deleted!);
    expect(useAi.getState().archive).toEqual(before.archive);
  });

  it('returns null for a past chat that is not there', () => {
    expect(useAi.getState().deleteArchived('nope')).toBeNull();
  });

  it('survives a relaunch, and caps how many it keeps', () => {
    for (let i = 0; i < ARCHIVE_CAP + 3; i += 1) {
      useAi.getState().appendMessage(user(`q${i}`, `Q${i}`));
      useAi.getState().clearChat();
    }
    const back = sanitizeAi(JSON.parse(JSON.stringify(chatsForBackup(useAi.getState()))));
    expect(back.archive).toHaveLength(ARCHIVE_CAP);
    expect(back.archive[0].title).toBe(`Q${ARCHIVE_CAP + 2}`);
    expect(sanitizeAi({ archive: 'junk' }).archive).toEqual([]);
  });
});

describe('a changes card', () => {
  const changesBlock = {
    type: 'changes' as const,
    changes: [
      { target: 'budget' as const, id: 'food', field: 'monthly' as const, value: 300 },
      {
        target: 'amount' as const,
        field: 'add' as const,
        id: 'food',
        direction: 'expense' as const,
        value: 900,
        day: '2026-10-01',
        note: 'lunch',
      },
    ],
    rows: [
      { subject: 'Food', label: 'Monthly budget', from: '400 AMD', to: '300 AMD' },
      { subject: 'Food · lunch', label: 'New expense · 1 Oct', from: '', to: '900 AMD' },
    ],
    why: 'Spend less on food.',
    status: 'pending' as const,
  };
  const answer = (id: string, extra: object = {}): AiMessage => ({
    id,
    role: 'model',
    blocks: [
      { type: 'text', text: 'Here.' },
      { ...changesBlock, ...extra },
    ],
    raw: '{}',
    at: '2026-10-01',
  });
  const blockOf = (message: AiMessage | undefined) =>
    message?.role === 'model' ? message.blocks.find((b) => b.type === 'changes') : undefined;
  const roundTrip = () => sanitizeAi(JSON.parse(JSON.stringify(chatsForBackup(useAi.getState()))));

  it('is marked accepted, discarded, and pending again — only on its own message', () => {
    useAi.getState().appendMessage(answer('a1'));
    useAi.getState().appendMessage(answer('a2'));
    useAi.getState().setChangesStatus('a1', 'accepted');
    const [a1, a2] = useAi.getState().chat;
    expect(blockOf(a1)).toMatchObject({ status: 'accepted' });
    expect(blockOf(a2)).toMatchObject({ status: 'pending' });
    // The text block beside it is untouched.
    expect(a1.role === 'model' && a1.blocks[0]).toEqual({ type: 'text', text: 'Here.' });
    useAi.getState().setChangesStatus('a1', 'pending');
    expect(blockOf(useAi.getState().chat[0])).toMatchObject({ status: 'pending' });
  });

  it('is marked in the archive too, after New chat', () => {
    useAi.getState().appendMessage(user('q', 'Budget?'));
    useAi.getState().appendMessage(answer('a1'));
    useAi.getState().setChangesStatus('a1', 'accepted');
    useAi.getState().clearChat();
    // The Undo, after the chat was filed away.
    useAi.getState().setChangesStatus('a1', 'pending');
    const filed = useAi.getState().archive[0].messages.find((m) => m.id === 'a1');
    expect(blockOf(filed)).toMatchObject({ status: 'pending' });
  });

  it('survives a relaunch exactly, status and all', () => {
    useAi.getState().appendMessage(answer('a1'));
    useAi.getState().setChangesStatus('a1', 'accepted');
    expect(blockOf(roundTrip().chat[0])).toEqual({ ...changesBlock, status: 'accepted' });
    useAi.getState().setChangesStatus('a1', 'discarded');
    expect(blockOf(roundTrip().chat[0])).toMatchObject({ status: 'discarded' });
  });

  it('rehydrates a damaged card to what Apply can read, or drops it', () => {
    const blob = (block: object) =>
      sanitizeAi({
        chats: {
          Expenses: [
            {
              id: 'a1',
              role: 'model',
              blocks: [{ type: 'text', text: 'Hi' }, block],
              raw: '',
              at: 'x',
            },
          ],
        },
      }).chat[0];
    // A junk change and a junk row are dropped; a junk status is pending.
    const mixed = blockOf(
      blob({
        ...changesBlock,
        changes: [
          ...changesBlock.changes,
          { target: 'routine', field: 'x' },
          { target: 'task' },
          'x',
        ],
        rows: [...changesBlock.rows, { label: 3, to: 'x' }, { label: 'L', to: 'T' }],
        why: 7,
        status: 'applied',
      }),
    );
    expect(mixed).toEqual({
      type: 'changes',
      changes: changesBlock.changes,
      rows: [...changesBlock.rows, { subject: '', label: 'L', from: '', to: 'T' }],
      why: '',
      status: 'pending',
    });
    // Nothing applicable, or nothing to show: the card goes, the message stays.
    for (const broken of [
      { ...changesBlock, changes: [] },
      { ...changesBlock, rows: 'x' },
    ]) {
      const message = blob(broken);
      expect(message.role === 'model' && message.blocks).toEqual([{ type: 'text', text: 'Hi' }]);
    }
  });
});
