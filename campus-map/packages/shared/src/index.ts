/**
 * @campus-map/shared — единый источник общих контрактов Campus Map.
 * Пакет не зависит от Node.js, DOM или фреймворков и подходит
 * для бэкенда (NestJS) и клиентов (React / React Native / WebView).
 */

export * from './base';
export * from './enums';

export * from './dto/auth';
export * from './dto/users';
export * from './dto/geo';
export * from './dto/markers';
export * from './dto/comments';
export * from './dto/moderation';
export * from './dto/notifications';
export * from './dto/uploads';
export * from './dto/realtime';

export * from './contracts/conventions';
export * from './contracts/errors';
export * from './contracts/limits';
export * from './contracts/markers';
export * from './contracts/queries';
export * from './contracts/endpoints';

export * from './realtime/rooms';
export * from './realtime/events';
export * from './realtime/messages';

export * from './services';
export * from './rules/credentials';
