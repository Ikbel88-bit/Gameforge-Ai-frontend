import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

function pickUserIdFromInner(obj: Record<string, unknown>): string {
  const data = obj.data as Record<string, unknown> | undefined;
  const nestedUser = data?.user as Record<string, unknown> | undefined;
  const raw = obj.userId ?? data?.userId ?? nestedUser?.id ?? nestedUser?._id;
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
}

/** Nest flat body, or n8n Webhook item: { body: { userId, data } }, sometimes { json: ... } */
function pickUserId(obj: Record<string, unknown>): string {
  const candidates = [obj.body, obj.json].filter(
    (w): w is Record<string, unknown> =>
      w !== null && typeof w === 'object' && !Array.isArray(w),
  );
  for (const c of candidates) {
    const id = pickUserIdFromInner(c);
    if (id) return id;
  }
  return pickUserIdFromInner(obj);
}

export class ProofOfPlayNotificationDto {
  /**
   * Accepts root `userId` (Webhook Nest) or nested `data.userId` / `data.user.id` (autres flux n8n).
   */
  @Transform(({ obj }) => pickUserId(obj as Record<string, unknown>))
  @IsString()
  @IsNotEmpty()
  userId: string;

  /** Données play/forum (corps Nest / partie interne du webhook). */
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  /**
   * Pass-through n8n: colle tout l’item du Webhook ici (contient souvent `userId`, `data.play`, `data.forum`).
   */
  @IsOptional()
  @IsObject()
  body?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsIn(['info', 'success', 'warning', 'error'])
  type?: 'info' | 'success' | 'warning' | 'error';

  /** Optional snapshot from n8n (playtime, engagement, etc.) stored on the notification. */
  @IsOptional()
  @IsObject()
  snapshot?: Record<string, unknown>;
}
