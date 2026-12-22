import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { SubscribePushDto, UnsubscribePushDto } from './dto/subscribe.dto.js';
import { isAllowedPushEndpoint } from './push.sender.js';
import { PushService } from './push.service.js';

@ApiTags('push')
@ApiBearerAuth()
@Controller('push')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  /** Clé publique VAPID, ou `null` si le serveur n'envoie pas de notifications. */
  @Get('public-key')
  publicKey() {
    return { publicKey: this.pushService.enabled ? this.pushService.publicKey : null };
  }

  @Post('subscribe')
  @HttpCode(204)
  async subscribe(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubscribePushDto) {
    if (!isAllowedPushEndpoint(dto.endpoint)) {
      throw new BadRequestException('Service de notification non reconnu.');
    }
    await this.pushService.subscribe(user.id, dto);
  }

  @Delete('subscribe')
  @HttpCode(204)
  async unsubscribe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UnsubscribePushDto) {
    await this.pushService.unsubscribe(user.id, dto.endpoint);
  }
}
