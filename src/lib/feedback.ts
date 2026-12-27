export const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
export const DEFAULT_WEB3FORMS_KEY = '18430217-b27a-433c-ae20-a94305e40738';
export const FEEDBACK_FROM_NAME = 'PoE2 Craft Bench';
export const FEEDBACK_MIN_MESSAGE_LENGTH = 10;
export const FEEDBACK_MAX_MESSAGE_LENGTH = 2000;
export const FEEDBACK_COOLDOWN_MS = 30_000;
export const FEEDBACK_TIMEOUT_MS = 15_000;
export const FEEDBACK_COOLDOWN_STORAGE_KEY = 'poe2bench:feedback_cooldown_until';

export type FeedbackCategory = 'bug' | 'import' | 'suggestion' | 'other';

export interface FeedbackTechnicalContext {
  repoePatch: string | null;
  lang: 'en' | 'es';
  themeId: string;
  baseName: string | null;
  itemName?: string | null;
  ilvl: number | null;
  itemText: string | null;
  unresolvedLines?: string[];
  diagnosticReport?: string | null;
}

export interface FeedbackDraft {
  category: FeedbackCategory;
  message: string;
  contact?: string;
  includeTechData: boolean;
  techContext?: FeedbackTechnicalContext | null;
  botcheck?: boolean;
}

export interface Web3FormsPayload {
  access_key: string;
  subject: string;
  from_name: string;
  botcheck: boolean;
  category: FeedbackCategory;
  message: string;
  contact?: string;
  technical_details?: string;
}

export type FeedbackErrorCode =
  | 'empty'
  | 'too_short'
  | 'too_long'
  | 'cooldown'
  | 'api_error'
  | 'network_error'
  | 'timeout';

export interface FeedbackValidationResult {
  valid: boolean;
  errorCode?: 'empty' | 'too_short' | 'too_long';
}

export type FeedbackSubmitResult =
  | {
      ok: true;
      cooldownUntil: number;
      payload: Web3FormsPayload;
    }
  | {
      ok: false;
      errorCode: FeedbackErrorCode;
      errorDetail?: string;
      remainingCooldownMs?: number;
    };

export interface FeedbackStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SubmitFeedbackOptions {
  fetchImpl?: typeof fetch;
  accessKey?: string;
  now?: () => number;
  storage?: FeedbackStorageLike | null;
  timeoutMs?: number;
}

const CATEGORY_SUBJECT_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  import: 'Import Failure',
  suggestion: 'Suggestion',
  other: 'Other',
};

export function resolveWeb3FormsKey(overrideKey?: string): string {
  if (overrideKey && overrideKey.trim().length > 0) return overrideKey.trim();
  const envKey =
    typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_WEB3FORMS_KEY;
  if (typeof envKey === 'string' && envKey.trim().length > 0) {
    return envKey.trim();
  }
  return DEFAULT_WEB3FORMS_KEY;
}

function getDefaultStorage(): FeedbackStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore private browsing / restricted storage
  }
  return null;
}

export function getCooldownUntil(storage: FeedbackStorageLike | null = getDefaultStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(FEEDBACK_COOLDOWN_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getRemainingCooldownMs(
  now: number = Date.now(),
  storage: FeedbackStorageLike | null = getDefaultStorage(),
): number {
  const until = getCooldownUntil(storage);
  return Math.max(0, until - now);
}

export function setCooldownUntil(
  untilMs: number,
  storage: FeedbackStorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(FEEDBACK_COOLDOWN_STORAGE_KEY, String(Math.max(0, Math.round(untilMs))));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCooldown(storage: FeedbackStorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(FEEDBACK_COOLDOWN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function validateFeedbackMessage(message: string): FeedbackValidationResult {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { valid: false, errorCode: 'empty' };
  }
  if (trimmed.length < FEEDBACK_MIN_MESSAGE_LENGTH) {
    return { valid: false, errorCode: 'too_short' };
  }
  if (trimmed.length > FEEDBACK_MAX_MESSAGE_LENGTH) {
    return { valid: false, errorCode: 'too_long' };
  }
  return { valid: true };
}

export function formatTechnicalContext(ctx: FeedbackTechnicalContext): string {
  const lines: string[] = [
    `RePoE Patch: ${ctx.repoePatch ?? 'unknown'}`,
    `Language: ${ctx.lang}`,
    `Theme: ${ctx.themeId}`,
    `Base: ${ctx.baseName ?? 'none'}${ctx.ilvl != null ? ` (iLvl ${ctx.ilvl})` : ''}`,
  ];

  if (ctx.itemName) {
    lines.push(`Item Name: ${ctx.itemName}`);
  }

  if (ctx.unresolvedLines && ctx.unresolvedLines.length > 0) {
    lines.push('');
    lines.push(`Unresolved Lines (${ctx.unresolvedLines.length}):`);
    for (const line of ctx.unresolvedLines) {
      lines.push(`- ${line}`);
    }
  }

  if (ctx.diagnosticReport && ctx.diagnosticReport.trim().length > 0) {
    lines.push('');
    lines.push('Import Verification Diagnostic:');
    lines.push(ctx.diagnosticReport.trim());
  }

  if (ctx.itemText && ctx.itemText.trim().length > 0) {
    lines.push('');
    lines.push('Item Text:');
    lines.push(ctx.itemText.trim());
  }

  return lines.join('\n');
}

export function buildFeedbackSubject(
  category: FeedbackCategory,
  baseName?: string | null,
): string {
  const label = CATEGORY_SUBJECT_LABELS[category];
  const cleanBase = baseName?.trim();
  return cleanBase
    ? `[${FEEDBACK_FROM_NAME}] ${label} — ${cleanBase}`
    : `[${FEEDBACK_FROM_NAME}] ${label}`;
}

export function buildFeedbackPayload(
  draft: FeedbackDraft,
  accessKey?: string,
): Web3FormsPayload {
  const trimmedMessage = draft.message.trim();
  const trimmedContact = draft.contact?.trim() ?? '';
  const includeTech = draft.includeTechData && Boolean(draft.techContext);
  const techText =
    includeTech && draft.techContext ? formatTechnicalContext(draft.techContext) : undefined;

  const subject = buildFeedbackSubject(
    draft.category,
    includeTech ? draft.techContext?.baseName : null,
  );

  const payload: Web3FormsPayload = {
    access_key: resolveWeb3FormsKey(accessKey),
    subject,
    from_name: FEEDBACK_FROM_NAME,
    botcheck: Boolean(draft.botcheck),
    category: draft.category,
    message: trimmedMessage,
  };

  if (trimmedContact.length > 0) {
    payload.contact = trimmedContact;
  }

  if (techText) {
    payload.technical_details = techText;
  }

  return payload;
}

export async function submitFeedback(
  draft: FeedbackDraft,
  options: SubmitFeedbackOptions = {},
): Promise<FeedbackSubmitResult> {
  const nowFn = options.now ?? (() => Date.now());
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const now = nowFn();

  const remaining = getRemainingCooldownMs(now, storage);
  if (remaining > 0) {
    return {
      ok: false,
      errorCode: 'cooldown',
      remainingCooldownMs: remaining,
    };
  }

  const validation = validateFeedbackMessage(draft.message);
  if (!validation.valid && validation.errorCode) {
    return {
      ok: false,
      errorCode: validation.errorCode,
    };
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      errorCode: 'network_error',
      errorDetail: 'Fetch API unavailable',
    };
  }

  const payload = buildFeedbackPayload(
    { ...draft, botcheck: Boolean(draft.botcheck) },
    options.accessKey,
  );

  const timeoutMs = options.timeoutMs ?? FEEDBACK_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timerId =
    controller && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const response = await fetchImpl(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller?.signal,
    });

    let data: { success?: unknown; message?: unknown } | null = null;
    try {
      data = (await response.json()) as { success?: unknown; message?: unknown };
    } catch {
      data = null;
    }

    if (!response.ok || data?.success !== true) {
      const apiMsg =
        typeof data?.message === 'string' && data.message.trim().length > 0
          ? data.message.trim()
          : `HTTP ${response.status}`;
      return {
        ok: false,
        errorCode: 'api_error',
        errorDetail: apiMsg,
      };
    }

    const cooldownUntil = nowFn() + FEEDBACK_COOLDOWN_MS;
    setCooldownUntil(cooldownUntil, storage);

    return {
      ok: true,
      cooldownUntil,
      payload,
    };
  } catch (err) {
    if (
      timedOut ||
      (err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message)))
    ) {
      return {
        ok: false,
        errorCode: 'timeout',
        errorDetail: err instanceof Error ? err.message : 'Request timed out',
      };
    }
    return {
      ok: false,
      errorCode: 'network_error',
      errorDetail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}
