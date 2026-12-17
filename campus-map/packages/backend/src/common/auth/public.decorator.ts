import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'campusMap:isPublic';

/** Помечает маршрут/контроллер как доступный без access-токена. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
