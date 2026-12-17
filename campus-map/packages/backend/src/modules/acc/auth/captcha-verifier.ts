import { Inject, Injectable } from '@nestjs/common';
import type { RequestContext } from '@campus-map/shared';

export const CAPTCHA_VERIFIER = Symbol('CAPTCHA_VERIFIER');

export interface CaptchaVerifier {
  verify(token: string, ctx: RequestContext): Promise<boolean>;
}

/**
 * Заглушка проверки капчи для MVP: принимает любой непустой токен.
 * В production провайдер CAPTCHA_VERIFIER заменяется реальной проверкой.
 */
@Injectable()
export class PassThroughCaptchaVerifier implements CaptchaVerifier {
  async verify(token: string, _ctx: RequestContext): Promise<boolean> {
    return token.trim().length > 0;
  }
}
