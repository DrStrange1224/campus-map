import { useState, type FormEvent } from 'react';
import {
  PASSWORD_POLICY,
  PROFILE_LIMITS,
  USERNAME_POLICY,
  getPasswordIssues,
  isValidUsername,
  normalizeUsername,
} from '@campus-map/shared';
import { Icon } from '../components/Icon';
import { LangSwitch } from '../components/ui';
import { describeApiError, type Lang, type Translate } from '../i18n';

interface AuthScreenProps {
  t: Translate;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
}

interface LoginScreenProps extends AuthScreenProps {
  onLogin: (input: { username: string; password: string }) => Promise<void>;
  onGoRegister: () => void;
}

export function LoginScreen({ t, lang, onLangChange, onLogin, onGoRegister }: LoginScreenProps) {
  const [username, setUsername] = useState('ivan_p');
  const [password, setPassword] = useState('demo1234');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = username.trim();
    if (!trimmed) {
      setError(t('auth.usernameRequired'));
      return;
    }
    if (!isValidUsername(trimmed)) {
      setError(t('auth.usernameInvalid'));
      return;
    }
    if (getPasswordIssues(password, trimmed).length > 0) {
      setError(t('auth.passwordInvalid'));
      return;
    }
    setPending(true);
    try {
      await onLogin({ username: normalizeUsername(trimmed), password });
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="screen">
      <div className="auth">
        <div className="auth__top">
          <LangSwitch lang={lang} onChange={onLangChange} t={t} />
        </div>
        <div className="auth__logo" aria-hidden="true">
          CM
        </div>
        <h1>{t('auth.welcomeTitle')}</h1>
        <p className="auth__lead">{t('auth.welcomeLead')}</p>
        <form className="auth__form" onSubmit={submit} noValidate>
          <label className="field" htmlFor="loginUser">
            <span>{t('auth.username')}</span>
            <input
              id="loginUser"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={USERNAME_POLICY.maxLength + 8}
            />
          </label>
          <label className="field" htmlFor="loginPass">
            <span>{t('auth.password')}</span>
            <span className="password-wrap">
              <input
                id="loginPass"
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                maxLength={PASSWORD_POLICY.maxLength + 8}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                aria-pressed={showPassword}
              >
                <Icon name={showPassword ? 'eye-off' : 'eye'} size={18} />
              </button>
            </span>
          </label>
          {error ? (
            <div className="field-error" role="alert">
              <Icon name="alert" size={12} />
              <span>{error}</span>
            </div>
          ) : null}
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? t('auth.loggingIn') : t('auth.login')}
          </button>
        </form>
        <div className="auth__alt">
          {t('auth.noAccount')}{' '}
          <button type="button" className="linkbtn" onClick={onGoRegister}>
            {t('auth.create')}
          </button>
        </div>
        <p className="demo-note">{t('auth.demoNote')}</p>
      </div>
    </div>
  );
}

interface RegisterScreenProps extends AuthScreenProps {
  onRegister: (input: { username: string; password: string; display_name?: string }) => Promise<void>;
  onGoLogin: () => void;
}

export function RegisterScreen({ t, lang, onLangChange, onRegister, onGoLogin }: RegisterScreenProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = username.trim();
    if (!trimmed) {
      setError(t('auth.usernameRequired'));
      return;
    }
    if (!isValidUsername(trimmed)) {
      setError(t('auth.usernameInvalid'));
      return;
    }
    if (getPasswordIssues(password, trimmed).length > 0) {
      setError(t('auth.passwordInvalid'));
      return;
    }
    const name = displayName.trim();
    if (name && (name.length < PROFILE_LIMITS.displayNameMinLength || name.length > PROFILE_LIMITS.displayNameMaxLength)) {
      setError(t('auth.displayNameInvalid'));
      return;
    }
    setPending(true);
    try {
      await onRegister({
        username: normalizeUsername(trimmed),
        password,
        display_name: name || undefined,
      });
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="screen">
      <div className="auth">
        <div className="auth__top">
          <LangSwitch lang={lang} onChange={onLangChange} t={t} />
        </div>
        <div className="auth__logo" aria-hidden="true">
          CM
        </div>
        <h1>{t('auth.registerTitle')}</h1>
        <p className="auth__lead">{t('auth.registerLead')}</p>
        <form className="auth__form" onSubmit={submit} noValidate>
          <label className="field" htmlFor="regUser">
            <span>{t('auth.username')}</span>
            <input
              id="regUser"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('auth.usernamePlaceholder')}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={USERNAME_POLICY.maxLength + 8}
            />
          </label>
          <label className="field" htmlFor="regName">
            <span>{t('auth.displayName')}</span>
            <input
              id="regName"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('auth.displayNamePlaceholder')}
              autoComplete="name"
              maxLength={PROFILE_LIMITS.displayNameMaxLength}
            />
          </label>
          <label className="field" htmlFor="regPass">
            <span>{t('auth.password')}</span>
            <span className="password-wrap">
              <input
                id="regPass"
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                autoComplete="new-password"
                maxLength={PASSWORD_POLICY.maxLength + 8}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                aria-pressed={showPassword}
              >
                <Icon name={showPassword ? 'eye-off' : 'eye'} size={18} />
              </button>
            </span>
          </label>
          {error ? (
            <div className="field-error" role="alert">
              <Icon name="alert" size={12} />
              <span>{error}</span>
            </div>
          ) : null}
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? t('auth.registering') : t('auth.register')}
          </button>
        </form>
        <div className="auth__alt">
          {t('auth.haveAccount')}{' '}
          <button type="button" className="linkbtn" onClick={onGoLogin}>
            {t('auth.loginLink')}
          </button>
        </div>
        <p className="demo-note">{t('auth.registerNote')}</p>
      </div>
    </div>
  );
}
