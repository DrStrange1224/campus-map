import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestContext } from '@campus-map/shared';

/**
 * Хранит RequestContext (request_id, ip, user_agent) на время обработки запроса.
 */
@Injectable()
export class RequestContextService {
  private readonly storage = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  get current(): RequestContext | undefined {
    return this.storage.getStore();
  }

  get requestId(): string {
    return this.storage.getStore()?.request_id ?? 'unknown';
  }
}
