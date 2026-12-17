/** Преобразует дату или ISO-строку из БД в RFC 3339 UTC. */
export function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
