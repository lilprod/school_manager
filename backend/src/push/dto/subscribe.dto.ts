import { IsNotEmpty, IsString, IsUrl } from 'class-validator';

export class SubscribePushDto {
  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: false })
  endpoint!: string;

  @IsString()
  @IsNotEmpty()
  p256dh!: string;

  @IsString()
  @IsNotEmpty()
  auth!: string;
}

export class UnsubscribePushDto {
  @IsString()
  @IsNotEmpty()
  endpoint!: string;
}
