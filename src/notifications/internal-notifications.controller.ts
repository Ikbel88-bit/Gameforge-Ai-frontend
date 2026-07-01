import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InternalApiKeyGuard } from '../common/guards/internal-api-key.guard';
import { parseProofOfPlayN8nBody } from './n8n-proof-of-play-parse';
import { NotificationsService } from './notifications.service';

@ApiTags('Internal (n8n / automation)')
@Controller('internal/notifications')
@UseGuards(InternalApiKeyGuard)
@ApiHeader({
  name: 'X-Internal-Api-Key',
  description: 'Must match INTERNAL_API_KEY (or X-Internal-Api-Key) in server .env',
  required: true,
})
export class InternalNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('proof-of-play')
  @ApiOperation({
    summary:
      'Create a user notification when Proof-of-Play rules pass (call from n8n TRUE branch)',
    description:
      'Body optional if you pass userId as query ?userId=... or header X-User-Id (best for broken n8n JSON body). Body can be full Webhook item.',
  })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Mongo user id — use in n8n URL: .../proof-of-play?userId={{ $json.body.userId }}',
  })
  @ApiHeader({
    name: 'X-User-Id',
    required: false,
    description: 'Same as query userId if query is awkward in n8n',
  })
  @ApiBody({
    schema: {
      type: 'object',
      description:
        'Optional. Or leave empty and use ?userId= only.',
    },
    required: false,
  })
  async proofOfPlay(
    @Body() raw: Record<string, unknown>,
    @Query('userId') userIdQuery?: string,
    @Headers('x-user-id') userIdHeader?: string,
  ) {
    const dto = parseProofOfPlayN8nBody(raw && typeof raw === 'object' ? raw : {});
    const fromQuery = userIdQuery?.trim();
    const fromHeader = userIdHeader?.trim();
    if (!dto.userId?.trim() && fromQuery) dto.userId = fromQuery;
    if (!dto.userId?.trim() && fromHeader) dto.userId = fromHeader;

    if (!dto.userId?.trim()) {
      throw new BadRequestException(
        'userId missing: add ?userId=... to the URL in n8n (expression: your Webhook body.userId), or header X-User-Id, or fix JSON body.',
      );
    }
    return this.notificationsService.createProofOfPlayRewardNotification(dto);
  }
}
