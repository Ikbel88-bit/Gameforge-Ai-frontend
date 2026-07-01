import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { InternalApiKeyGuard } from '../common/guards/internal-api-key.guard';
import { MintProofBadgeDto } from './dto/mint-proof-badge.dto';
import { OnchainTestnetService } from './onchain-testnet.service';

function firstQuery(
  v: string | string[] | undefined,
): string | undefined {
  if (v === undefined) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

function decodeQueryParam(v: string | string[] | undefined): string | undefined {
  const raw = firstQuery(v);
  if (raw == null || !String(raw).trim()) return undefined;
  const t = String(raw).trim();
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
}

function pickString(
  v: unknown,
): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

function pickUserIdFromBody(b: Record<string, unknown>): string | undefined {
  const direct = pickString(b.userId);
  if (direct) return direct;
  const inner = b.body;
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    return pickString((inner as Record<string, unknown>).userId);
  }
  return undefined;
}

function pickToWalletFromBody(b: Record<string, unknown>): string | undefined {
  const direct = pickString(b.toWallet);
  if (direct) return direct;
  const inner = b.body;
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    return pickString((inner as Record<string, unknown>).toWallet);
  }
  return undefined;
}

/** Strip accidental wrapping quotes / BOM (copy-paste from editors). */
function normalizeToken(s: string | undefined): string | undefined {
  if (s == null) return undefined;
  let t = s.replace(/^\uFEFF/, '').trim();
  t = t.replace(/^['"]|['"]$/g, '').trim();
  return t || undefined;
}

function looksLikeUnevaluatedN8nExpression(s: string): boolean {
  return /\{\{\s*\$json/.test(s) || /^\s*=\s*\{\{/.test(s);
}

/** n8n / clients sometimes use different casing (ToWallet, USER_ID). */
function getQueryCI(
  req: Request,
  key: string,
): string | string[] | undefined {
  const q = req.query as Record<string, string | string[] | undefined> | undefined;
  if (!q || typeof q !== 'object') return undefined;
  const want = key.toLowerCase();
  for (const [k, v] of Object.entries(q)) {
    if (k.toLowerCase() === want) return v;
  }
  return undefined;
}

@ApiTags('Internal (n8n / automation)')
@Controller('internal/blockchain')
@UseGuards(InternalApiKeyGuard)
@ApiHeader({
  name: 'X-Internal-Api-Key',
  description: 'Same as INTERNAL_API_KEY in server .env',
  required: true,
})
@ApiHeader({
  name: 'X-User-Id',
  required: false,
  description:
    'Optional Mongo user id if query/body omit userId (same pattern as /internal/notifications/proof-of-play)',
})
@ApiHeader({
  name: 'X-To-Wallet',
  required: false,
  description: 'Optional 0x player address if query/body omit toWallet',
})
export class InternalBlockchainController {
  constructor(private readonly onchain: OnchainTestnetService) {}

  @Post('mint-proof-badge')
  @ApiOperation({
    summary: 'Mint Proof-of-Play record on EVM testnet (Sepolia by default)',
    description:
      'Requires SEPOLIA_RPC_URL, PROOF_MINTER_PRIVATE_KEY, PROOF_CONTRACT_ADDRESS. Contract: contracts/ProofOfPlayLog.sol — deploy from same key as minter. Body JSON or query params (n8n-friendly): ?toWallet=&userId=&metadataUri=',
  })
  @ApiQuery({ name: 'toWallet', required: false })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'metadataUri', required: false })
  async mintProofBadge(
    @Req() req: Request,
    @Body() body: Record<string, unknown> = {},
    @Headers('x-user-id') userIdHeader?: string,
    @Headers('x-to-wallet') toWalletHeader?: string,
  ) {
    const b = body && typeof body === 'object' ? body : {};
    /** Query / headers first: n8n often sends a stray JSON body that would win if read first. */
    const toWallet =
      decodeQueryParam(getQueryCI(req, 'toWallet')) ||
      decodeQueryParam(toWalletHeader) ||
      pickToWalletFromBody(b);
    const userId =
      decodeQueryParam(getQueryCI(req, 'userId')) ||
      decodeQueryParam(userIdHeader) ||
      pickUserIdFromBody(b);
    const metadataUri =
      decodeQueryParam(getQueryCI(req, 'metadataUri')) ||
      pickString(b.metadataUri);

    const toWalletNorm = normalizeToken(toWallet);
    const userIdNorm = normalizeToken(userId);

    if (toWalletNorm && looksLikeUnevaluatedN8nExpression(toWalletNorm)) {
      throw new BadRequestException({
        message:
          'toWallet contains an unevaluated n8n expression. In HTTP Request: use the "fx" expression mode per field, or Query Parameters with expression on the value — do not put ={{ }} inside a raw JSON string.',
      });
    }
    if (userIdNorm && looksLikeUnevaluatedN8nExpression(userIdNorm)) {
      throw new BadRequestException({
        message:
          'userId contains an unevaluated n8n expression. Use Query: userId = {{ $json.body.userId }} (fx on), or header X-User-Id with fx, or JSON body where each value uses n8n expression fields — not literal text "={{ ... }}".',
      });
    }

    const dto = plainToInstance(MintProofBadgeDto, {
      toWallet: toWalletNorm,
      userId: userIdNorm != null ? String(userIdNorm) : undefined,
      metadataUri: metadataUri || undefined,
    });
    const errors = await validate(dto);
    if (errors.length > 0) {
      const messages = errors.flatMap((e) =>
        e.constraints ? Object.values(e.constraints) : [],
      );
      const hint =
        'n8n: POST with query only — turn OFF Send Body. URL example: .../mint-proof-badge?toWallet=0x...&userId=... (lowercase names). Or use headers X-To-Wallet / X-User-Id. If Body is ON, n8n may send junk that hid your query before; server now prefers query over body.';
      throw new BadRequestException({
        message: messages.length
          ? [...messages, hint]
          : [...errors.map((e) => e.toString()), hint],
      });
    }
    return this.onchain.mintProofBadge({
      toWallet: dto.toWallet,
      userId: dto.userId,
      metadataUri: dto.metadataUri,
    });
  }
}
