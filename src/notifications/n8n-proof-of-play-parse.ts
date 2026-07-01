import { ProofOfPlayNotificationDto } from './dto/proof-of-play-notification.dto';

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** n8n item / Webhook: unwrap `json` and common wrappers */
export function unwrapN8nPayload(raw: unknown): Record<string, unknown> | null {
  if (!isRecord(raw)) return null;
  if ('json' in raw && isRecord(raw.json)) {
    return unwrapN8nPayload(raw.json) ?? raw.json;
  }
  return raw;
}

function stringId(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Resolve userId from any shape n8n sends after Webhook / If / HTTP */
export function extractUserIdFromN8n(rawRoot: Record<string, unknown>): string {
  const innerBody = rawRoot.body;
  const candidates: string[] = [stringId(rawRoot.userId)];

  if (isRecord(innerBody)) {
    candidates.push(stringId(innerBody.userId));
    if (isRecord(innerBody.body)) {
      candidates.push(stringId(innerBody.body.userId));
    }
    const data = innerBody.data as Record<string, unknown> | undefined;
    const user = data?.user as Record<string, unknown> | undefined;
    if (isRecord(user)) {
      candidates.push(stringId(user.id), stringId(user._id));
    }
  }

  const dataRoot = rawRoot.data as Record<string, unknown> | undefined;
  if (isRecord(dataRoot)) {
    candidates.push(stringId(dataRoot.userId));
    const user = dataRoot.user as Record<string, unknown> | undefined;
    if (isRecord(user)) candidates.push(stringId(user.id), stringId(user._id));
  }

  return candidates.find((s) => s.length > 0) ?? '';
}

export function buildSnapshotFromPayload(
  rawRoot: Record<string, unknown>,
): Record<string, unknown> | null {
  const body = rawRoot.body;
  if (isRecord(body) && isRecord(body.data)) return body.data as Record<string, unknown>;
  if (isRecord(rawRoot.data)) return rawRoot.data as Record<string, unknown>;
  return null;
}

/**
 * Build DTO from raw POST body (no class-validator on controller — avoids n8n shape issues).
 */
export function parseProofOfPlayN8nBody(raw: unknown): ProofOfPlayNotificationDto {
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (!t) {
      const dto = new ProofOfPlayNotificationDto();
      dto.userId = '';
      return dto;
    }
    try {
      return parseProofOfPlayN8nBody(JSON.parse(t));
    } catch {
      const dto = new ProofOfPlayNotificationDto();
      dto.userId = '';
      return dto;
    }
  }
  if (Array.isArray(raw) && raw.length > 0) {
    return parseProofOfPlayN8nBody(raw[0]);
  }
  const root = unwrapN8nPayload(raw);
  const flat = root ?? (isRecord(raw) ? raw : null);
  if (!flat) {
    const dto = new ProofOfPlayNotificationDto();
    dto.userId = '';
    return dto;
  }

  const userId = extractUserIdFromN8n(flat);
  const snapshot = buildSnapshotFromPayload(flat);
  const innerBody = flat.body;

  const dto = new ProofOfPlayNotificationDto();
  dto.userId = userId;
  if (isRecord(innerBody)) dto.body = innerBody;
  if (snapshot && !dto.body) dto.data = snapshot;
  dto.snapshot = snapshot ?? undefined;

  const title = typeof flat.title === 'string' ? flat.title : undefined;
  const message = typeof flat.message === 'string' ? flat.message : undefined;
  const type = flat.type as ProofOfPlayNotificationDto['type'] | undefined;
  if (title) dto.title = title;
  if (message) dto.message = message;
  if (type && ['info', 'success', 'warning', 'error'].includes(type)) dto.type = type;

  return dto;
}
