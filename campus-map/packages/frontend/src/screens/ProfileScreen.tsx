import { useState, type FormEvent, type ReactNode } from 'react';
import {
  PROFILE_LIMITS,
  getPasswordIssues,
  type MeDto,
  type PrivacySettingsDto,
} from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon } from '../components/Icon';
import { Avatar, LangSwitch, TopBar } from '../components/ui';
import { describeApiError, type Lang, type Translate, type TranslationKey } from '../i18n';
import { ROLE_KEYS, isModeratorRole } from '../meta';

interface ProfileScreenProps {
  api: CampusApi;
  me: MeDto;
  lang: Lang;
  t: Translate;
  pendingReports: number;
  tabbar?: ReactNode;
  onMeChange: (me: MeDto) => void;
  onLangChange: (lang: Lang) => void;
  onOpenModeration: () => void;
  onOpenBuildings: () => void;
  onLogout: () => void;
  showToast: (text: string) => void;
}

const PRIVACY_KEYS: ReadonlyArray<keyof PrivacySettingsDto> = [
  'show_faculty',
  'show_course',
  'show_activity',
];

const DEMO_ROLES: ReadonlyArray<MeDto['role']> = ['student', 'moderator', 'official'];

const DEMO_ROLE_LABEL: Record<string, TranslationKey> = {
  student: 'profile.studentLabel',
  moderator: 'profile.moderatorLabel',
  official: 'profile.officialLabel',
};

const DEMO_ROLE_TOAST: Record<string, TranslationKey> = {
  student: 'profile.role.studentToast',
  moderator: 'profile.role.moderatorToast',
  official: 'profile.role.officialToast',
};

/** Профиль: личные данные, приватность, роли, смена пароля, язык, выход (FR-03, FR-04, FR-18, NFR-06). */
export function ProfileScreen({
  api,
  me,
  lang,
  t,
  pendingReports,
  tabbar,
  onMeChange,
  onLangChange,
  onOpenModeration,
  onOpenBuildings,
  onLogout,
  showToast,
}: ProfileScreenProps) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(me.display_name);
  const [faculty, setFaculty] = useState(me.faculty ?? '');
  const [course, setCourse] = useState(me.course !== null ? String(me.course) : '');
  const [saving, setSaving] = useState(false);

  const [privacyPending, setPrivacyPending] = useState<keyof PrivacySettingsDto | null>(null);
  const [rolePending, setRolePending] = useState(false);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const startEditing = () => {
    setDisplayName(me.display_name);
    setFaculty(me.faculty ?? '');
    setCourse(me.course !== null ? String(me.course) : '');
    setEditing(true);
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const name = displayName.trim();
    if (
      name.length < PROFILE_LIMITS.displayNameMinLength ||
      name.length > PROFILE_LIMITS.displayNameMaxLength
    ) {
      showToast(t('profile.nameInvalid'));
      return;
    }
    const fac = faculty.trim();
    if (fac.length > 100) {
      showToast(t('profile.facultyTooLong'));
      return;
    }
    const courseNum = course === '' ? null : Number(course);
    if (courseNum !== null && (!Number.isInteger(courseNum) || courseNum < 1 || courseNum > 6)) {
      showToast(t('profile.nameInvalid'));
      return;
    }
    setSaving(true);
    try {
      const updated = await api.users.updateMe({
        display_name: name,
        faculty: fac || null,
        course: courseNum,
      });
      onMeChange(updated);
      setEditing(false);
      showToast(t('profile.savedToast'));
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setSaving(false);
    }
  };

  const togglePrivacy = async (key: keyof PrivacySettingsDto) => {
    if (privacyPending) return;
    setPrivacyPending(key);
    const next = !me.privacy_settings[key];
    try {
      const updated = await api.users.updateMe({
        privacy_settings: { ...me.privacy_settings, [key]: next },
      });
      onMeChange(updated);
      showToast(t('profile.privacyToast'));
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setPrivacyPending(null);
    }
  };

  const switchRole = async (role: MeDto['role']) => {
    if (!api.demo || rolePending || me.role === role) return;
    setRolePending(true);
    try {
      const updated = await api.demo.setRole(role);
      onMeChange(updated);
      showToast(t(DEMO_ROLE_TOAST[role] ?? 'profile.roleSwitched'));
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setRolePending(false);
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (changingPassword) return;
    if (!currentPassword) {
      showToast(t('profile.currentPasswordRequired'));
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast(t('profile.passwordMismatch'));
      return;
    }
    if (getPasswordIssues(newPassword, me.username).length > 0) {
      showToast(t('profile.passwordInvalid'));
      return;
    }
    setChangingPassword(true);
    try {
      await api.auth.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      showToast(t('profile.passwordChanged'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setChangingPassword(false);
    }
  };

  const roleBadgeClass = isModeratorRole(me.role)
    ? ' role-badge--mod'
    : me.role === 'official'
      ? ' role-badge--official'
      : '';

  return (
    <div className="screen">
      <TopBar
        title={t('profile.title')}
        t={t}
        right={
          <button
            type="button"
            className="textbtn"
            onClick={editing ? () => setEditing(false) : startEditing}
            aria-expanded={editing}
          >
            {editing ? t('common.cancel') : t('profile.edit')}
          </button>
        }
      />
      <div className="screen__body">
        <div className="profile-card">
          <Avatar user={me} size="lg" />
          <div className="profile-card__info">
            <h2>{me.display_name}</h2>
            <div className="handle">@{me.username}</div>
            <div className="badges">
              <span className="tag tag--muted">
                {me.course !== null
                  ? t('profile.courseValue', { n: me.course })
                  : t('profile.staff')}
              </span>
              <span className="tag tag--muted">{me.faculty || t('common.notAvailable')}</span>
            </div>
          </div>
        </div>

        {editing ? (
          <form className="card profile-form" onSubmit={(event) => void saveProfile(event)} noValidate>
            <div className="section-title profile-form__title">{t('profile.editTitle')}</div>
            <label className="field" htmlFor="profileName">
              <span>{t('profile.displayName')}</span>
              <input
                id="profileName"
                className="input"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={PROFILE_LIMITS.displayNameMaxLength}
                autoComplete="name"
              />
            </label>
            <label className="field" htmlFor="profileFaculty">
              <span>{t('profile.faculty')}</span>
              <input
                id="profileFaculty"
                className="input"
                value={faculty}
                onChange={(event) => setFaculty(event.target.value)}
                placeholder={t('profile.facultyPlaceholder')}
                maxLength={100}
              />
            </label>
            <label className="field" htmlFor="profileCourse">
              <span>{t('profile.course')}</span>
              <select
                id="profileCourse"
                className="select"
                value={course}
                onChange={(event) => setCourse(event.target.value)}
              >
                <option value="">{t('profile.courseNotSet')}</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={String(n)}>
                    {t('profile.courseValue', { n })}
                  </option>
                ))}
              </select>
            </label>
            <div className="profile-form__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? t('profile.saving') : t('profile.save')}
              </button>
            </div>
          </form>
        ) : null}

        <div className="section-title">{t('profile.roleLabel')}</div>
        <div className="list">
          <div className="list__row">
            <div className="list__body">
              <div className="list__title">{t('profile.roleLabel')}</div>
              <div className="list__sub">{t('profile.roleHint')}</div>
            </div>
            <span className={`role-badge${roleBadgeClass}`}>
              <Icon name="shield" size={12} />
              {t(ROLE_KEYS[me.role])}
            </span>
          </div>
        </div>

        {api.demo ? (
          <>
            <div className="section-title">{t('profile.demoRole')}</div>
            <div className="seg" role="group" aria-label={t('profile.demoRole')}>
              {DEMO_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={me.role === role ? 'is-active' : ''}
                  aria-pressed={me.role === role}
                  disabled={rolePending}
                  onClick={() => void switchRole(role)}
                >
                  {t(DEMO_ROLE_LABEL[role] ?? ROLE_KEYS[role])}
                </button>
              ))}
            </div>
          </>
        ) : null}

        <div className="section-title">{t('profile.privacy')}</div>
        <div className="list">
          {PRIVACY_KEYS.map((key) => {
            const on = me.privacy_settings[key];
            const label = t(`profile.privacy.${key}`);
            return (
              <div className="list__row" key={key}>
                <div className="list__body">
                  <div className="list__title">{label}</div>
                  <div className="list__sub">
                    {on ? t('profile.privacyHint') : t('profile.hidden')}
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch${on ? ' is-on' : ''}`}
                  role="switch"
                  aria-checked={on}
                  aria-label={label}
                  disabled={privacyPending !== null}
                  onClick={() => void togglePrivacy(key)}
                />
              </div>
            );
          })}
        </div>

        <div className="section-title">{t('profile.account')}</div>
        <div className="list">
          {isModeratorRole(me.role) ? (
            <button
              type="button"
              className="list__row list__row--btn"
              onClick={onOpenModeration}
            >
              <span className="mrow__icon" style={{ background: '#2f80ed' }} aria-hidden="true">
                <Icon name="shield" size={17} />
              </span>
              <span className="list__body">
                <span className="list__title">{t('profile.moderation')}</span>
                <span className="list__sub">
                  {t('profile.moderationSub', { count: pendingReports })}
                </span>
              </span>
              <span className="list__chev" aria-hidden="true">
                <Icon name="chev-right" size={16} />
              </span>
            </button>
          ) : null}

          <button type="button" className="list__row list__row--btn" onClick={onOpenBuildings}>
            <span className="mrow__icon" style={{ background: '#59697c' }} aria-hidden="true">
              <Icon name="building" size={17} />
            </span>
            <span className="list__body">
              <span className="list__title">{t('profile.buildings')}</span>
              <span className="list__sub">{t('profile.buildingsSub')}</span>
            </span>
            <span className="list__chev" aria-hidden="true">
              <Icon name="chev-right" size={16} />
            </span>
          </button>

          <button
            type="button"
            className="list__row list__row--btn"
            onClick={() => showToast(t('profile.sessionsToast'))}
          >
            <span className="mrow__icon" style={{ background: '#59697c' }} aria-hidden="true">
              <Icon name="globe" size={17} />
            </span>
            <span className="list__body">
              <span className="list__title">{t('profile.sessions')}</span>
              <span className="list__sub">{t('profile.sessionsSub')}</span>
            </span>
            <span className="list__chev" aria-hidden="true">
              <Icon name="chev-right" size={16} />
            </span>
          </button>

          <button
            type="button"
            className="list__row list__row--btn"
            onClick={() => setPasswordOpen((v) => !v)}
            aria-expanded={passwordOpen}
          >
            <span className="mrow__icon" style={{ background: '#59697c' }} aria-hidden="true">
              <Icon name="shield" size={17} />
            </span>
            <span className="list__body">
              <span className="list__title">{t('profile.changePassword')}</span>
              <span className="list__sub">{t('profile.changePasswordSub')}</span>
            </span>
            <span className="list__chev" aria-hidden="true">
              <Icon name="chev-right" size={16} />
            </span>
          </button>
        </div>

        {passwordOpen ? (
          <form
            className="card profile-form"
            onSubmit={(event) => void changePassword(event)}
            noValidate
          >
            <div className="section-title profile-form__title">{t('profile.passwordFormTitle')}</div>
            <label className="field" htmlFor="currentPassword">
              <span>{t('profile.currentPassword')}</span>
              <input
                id="currentPassword"
                className="input"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label className="field" htmlFor="newPassword">
              <span>{t('profile.newPassword')}</span>
              <input
                id="newPassword"
                className="input"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label className="field" htmlFor="confirmPassword">
              <span>{t('profile.confirmPassword')}</span>
              <input
                id="confirmPassword"
                className="input"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <div className="profile-form__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setPasswordOpen(false)}
                disabled={changingPassword}
              >
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn--primary" disabled={changingPassword}>
                {changingPassword ? t('profile.saving') : t('profile.save')}
              </button>
            </div>
          </form>
        ) : null}

        <div className="section-title">{t('profile.language')}</div>
        <div className="profile-lang">
          <LangSwitch lang={lang} onChange={onLangChange} t={t} />
        </div>

        <div className="list profile-logout">
          <button type="button" className="list__row list__row--btn" onClick={onLogout}>
            <span className="mrow__icon" style={{ background: '#eb5757' }} aria-hidden="true">
              <Icon name="logout" size={17} />
            </span>
            <span className="list__body">
              <span className="list__title list__title--danger">{t('profile.logout')}</span>
              <span className="list__sub">{t('profile.logoutSub')}</span>
            </span>
          </button>
        </div>

        <p className="hint">{t('profile.hint')}</p>
      </div>
      {tabbar}
    </div>
  );
}
