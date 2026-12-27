import { describe, expect, it, vi } from 'vitest';
import {
  buildFeedbackPayload,
  DEFAULT_WEB3FORMS_KEY,
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_FROM_NAME,
  FEEDBACK_MAX_MESSAGE_LENGTH,
  formatTechnicalContext,
  getRemainingCooldownMs,
  submitFeedback,
  validateFeedbackMessage,
  WEB3FORMS_ENDPOINT,
  type FeedbackStorageLike,
  type FeedbackTechnicalContext,
} from './feedback';

function createMemoryStorage(): FeedbackStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

const SAMPLE_TECH: FeedbackTechnicalContext = {
  repoePatch: '1.0.1.2.2',
  lang: 'es',
  themeId: 'xesht',
  baseName: 'Dastard Armour',
  itemName: 'Dread Cloak',
  ilvl: 82,
  itemText: 'Item Class: Body Armours\nRarity: Rare\nDread Cloak\nDastard Armour',
  unresolvedLines: ['+12 to unexplained mystery stat'],
  diagnosticReport: 'Armour: Game 513 · Imported 467',
};

describe('feedback module (Web3Forms integration)', () => {
  it('builds payload with technical context, contact, dynamic subject, and honeypot false', () => {
    const payload = buildFeedbackPayload({
      category: 'bug',
      message: '  Vaal Orb preview showed wrong socket cap on body armour.  ',
      contact: '  @Exile#1234  ',
      includeTechData: true,
      techContext: SAMPLE_TECH,
    });

    expect(payload.access_key).toBe(DEFAULT_WEB3FORMS_KEY);
    expect(payload.from_name).toBe(FEEDBACK_FROM_NAME);
    expect(payload.subject).toBe('[PoE2 Craft Bench] Bug — Dastard Armour');
    expect(payload.botcheck).toBe(false);
    expect(payload.category).toBe('bug');
    expect(payload.message).toBe('Vaal Orb preview showed wrong socket cap on body armour.');
    expect(payload.contact).toBe('@Exile#1234');
    expect(payload.technical_details).toContain('RePoE Patch: 1.0.1.2.2');
    expect(payload.technical_details).toContain('Language: es');
    expect(payload.technical_details).toContain('Theme: xesht');
    expect(payload.technical_details).toContain('Base: Dastard Armour (iLvl 82)');
    expect(payload.technical_details).toContain('+12 to unexplained mystery stat');
    expect(payload.technical_details).toContain('Armour: Game 513 · Imported 467');
    expect(payload.technical_details).toContain('Item Class: Body Armours');
  });

  it('omits technical_details and base name from subject when includeTechData is false', () => {
    const payload = buildFeedbackPayload({
      category: 'suggestion',
      message: 'Please add keyboard shortcut hints in the footer bar.',
      contact: '   ',
      includeTechData: false,
      techContext: SAMPLE_TECH,
    });

    expect(payload.subject).toBe('[PoE2 Craft Bench] Suggestion');
    expect(payload.technical_details).toBeUndefined();
    expect(payload.contact).toBeUndefined();
    expect(payload.botcheck).toBe(false);
  });

  it('formats technical context cleanly even when item is empty', () => {
    const formatted = formatTechnicalContext({
      repoePatch: null,
      lang: 'en',
      themeId: 'kalguur-expedition',
      baseName: null,
      ilvl: null,
      itemText: null,
    });

    expect(formatted).toContain('RePoE Patch: unknown');
    expect(formatted).toContain('Language: en');
    expect(formatted).toContain('Theme: kalguur-expedition');
    expect(formatted).toContain('Base: none');
    expect(formatted).not.toContain('Unresolved Lines');
    expect(formatted).not.toContain('Item Text:');
  });

  it('validates empty, too short, too long, and valid messages', () => {
    expect(validateFeedbackMessage('   ')).toEqual({ valid: false, errorCode: 'empty' });
    expect(validateFeedbackMessage('short')).toEqual({ valid: false, errorCode: 'too_short' });
    expect(validateFeedbackMessage('a'.repeat(FEEDBACK_MAX_MESSAGE_LENGTH + 1))).toEqual({
      valid: false,
      errorCode: 'too_long',
    });
    expect(validateFeedbackMessage('This is a valid bug report message.')).toEqual({ valid: true });
  });

  it('sends JSON POST to Web3Forms on success and activates a 30s cooldown', async () => {
    const storage = createMemoryStorage();
    let now = 1_000_000;
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: true, message: 'Email sent successfully!' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const first = await submitFeedback(
      {
        category: 'import',
        message: 'Import failed to match hybrid defence modifier line.',
        includeTechData: true,
        techContext: SAMPLE_TECH,
      },
      { fetchImpl: fetchMock, now: () => now, storage },
    );

    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.cooldownUntil).toBe(now + FEEDBACK_COOLDOWN_MS);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(WEB3FORMS_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
    const parsedBody = JSON.parse(String(init?.body));
    expect(parsedBody.access_key).toBe(DEFAULT_WEB3FORMS_KEY);
    expect(parsedBody.subject).toBe('[PoE2 Craft Bench] Import Failure — Dastard Armour');
    expect(parsedBody.botcheck).toBe(false);

    // Blocked while cooldown is active (10s elapsed, 20s remaining)
    now += 10_000;
    expect(getRemainingCooldownMs(now, storage)).toBe(20_000);
    const blocked = await submitFeedback(
      {
        category: 'bug',
        message: 'Second message during cooldown window.',
        includeTechData: false,
      },
      { fetchImpl: fetchMock, now: () => now, storage },
    );
    expect(blocked).toEqual({
      ok: false,
      errorCode: 'cooldown',
      remainingCooldownMs: 20_000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Allowed again once 30s cooldown expires
    now += 20_000;
    expect(getRemainingCooldownMs(now, storage)).toBe(0);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    const second = await submitFeedback(
      {
        category: 'other',
        message: 'Follow-up message after cooldown expired.',
        includeTechData: false,
      },
      { fetchImpl: fetchMock, now: () => now, storage },
    );
    expect(second.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects empty or short messages before invoking fetch', async () => {
    const storage = createMemoryStorage();
    const fetchMock = vi.fn<typeof fetch>();

    const emptyRes = await submitFeedback(
      { category: 'bug', message: '   ', includeTechData: false },
      { fetchImpl: fetchMock, storage },
    );
    expect(emptyRes).toEqual({ ok: false, errorCode: 'empty' });

    const shortRes = await submitFeedback(
      { category: 'bug', message: 'too short', includeTechData: false },
      { fetchImpl: fetchMock, storage },
    );
    expect(shortRes).toEqual({ ok: false, errorCode: 'too_short' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles Web3Forms API error (success: false or non-2xx) without triggering cooldown', async () => {
    const storage = createMemoryStorage();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: 'Invalid access key' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await submitFeedback(
      { category: 'bug', message: 'Testing Web3Forms API failure handling.', includeTechData: false },
      { fetchImpl: fetchMock, storage },
    );

    expect(res).toEqual({
      ok: false,
      errorCode: 'api_error',
      errorDetail: 'Invalid access key',
    });
    expect(getRemainingCooldownMs(Date.now(), storage)).toBe(0);
  });

  it('handles network failures and timeouts cleanly without triggering cooldown', async () => {
    const storage = createMemoryStorage();
    const networkMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));

    const netRes = await submitFeedback(
      { category: 'bug', message: 'Testing offline network error handling.', includeTechData: false },
      { fetchImpl: networkMock, storage },
    );
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) {
      expect(netRes.errorCode).toBe('network_error');
      expect(netRes.errorDetail).toContain('Failed to fetch');
    }

    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    const timeoutMock = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    const timeoutRes = await submitFeedback(
      { category: 'bug', message: 'Testing request timeout error handling.', includeTechData: false },
      { fetchImpl: timeoutMock, storage },
    );
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.errorCode).toBe('timeout');
    }
    expect(getRemainingCooldownMs(Date.now(), storage)).toBe(0);
  });
});
