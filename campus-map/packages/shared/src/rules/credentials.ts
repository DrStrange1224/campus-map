import { PASSWORD_POLICY, USERNAME_POLICY } from '../contracts/limits';

/** Приведение username к нижнему регистру согласно контракту. */
export function normalizeUsername(username: string): string {
  return username.toLowerCase();
}

export function isValidUsername(username: string): boolean {
  const normalized = normalizeUsername(username);
  return (
    normalized.length >= USERNAME_POLICY.minLength &&
    normalized.length <= USERNAME_POLICY.maxLength &&
    USERNAME_POLICY.pattern.test(normalized)
  );
}

export type PasswordIssue = 'TOO_SHORT' | 'TOO_LONG' | 'EQUALS_USERNAME';

/**
 * Проверка политики пароля (FR-02).
 * Используется и на клиенте для ранней валидации, и на сервере как единое правило.
 */
export function getPasswordIssues(password: string, username: string): PasswordIssue[] {
  const issues: PasswordIssue[] = [];
  if (password.length < PASSWORD_POLICY.minLength) issues.push('TOO_SHORT');
  if (password.length > PASSWORD_POLICY.maxLength) issues.push('TOO_LONG');
  if (
    PASSWORD_POLICY.mustDifferFromUsername &&
    (password === username || password === normalizeUsername(username))
  ) {
    issues.push('EQUALS_USERNAME');
  }
  return issues;
}

export function isValidPassword(password: string, username: string): boolean {
  return getPasswordIssues(password, username).length === 0;
}
