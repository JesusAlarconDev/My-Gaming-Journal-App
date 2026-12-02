import { passwordProblems, type PasswordRule } from '@game-journal/contracts';
import { Check, Circle } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cx } from '@/lib/cx';

/** The rules a new password must meet, always listed; the longest length only once it is broken. */
const LISTED: PasswordRule[] = ['min_length', 'uppercase', 'lowercase', 'symbol'];

interface PasswordRequirementsProps {
  password: string;
  /** So the password field can point at it (`aria-describedby`). */
  id: string;
}

/**
 * What a new password needs. Before typing, one line sums the rules up (the instructions come
 * first); once the player types, each rule says in words whether it is met (not only with its
 * colour or icon). Nothing is announced on every key press: the field reads this when it gets the
 * focus.
 */
export function PasswordRequirements({ password, id }: PasswordRequirementsProps) {
  const t = useT();
  const problems = passwordProblems(password);
  const rules = problems.includes('max_length') ? [...LISTED, 'max_length' as const] : LISTED;

  if (password === '') {
    return (
      <p id={id} className="mt-0.5 text-xs text-cocoa-soft">
        {t('auth.password.summary')}
      </p>
    );
  }

  return (
    <div id={id} className="mt-1 text-sm">
      <p className="text-cocoa-soft">{t('auth.password.requirements')}</p>
      <ul className="mt-1 space-y-1">
        {rules.map((rule) => {
          const met = !problems.includes(rule);
          const Icon = met ? Check : Circle;
          return (
            <li
              key={rule}
              className={cx('flex items-center gap-2', met ? 'text-sage-deep' : 'text-cocoa-soft')}
            >
              <Icon aria-hidden="true" size={16} strokeWidth={met ? 3 : 2} />
              <span>
                {t(`auth.password.rule.${rule}`)}{' '}
                <span className="sr-only">
                  {met ? t('auth.password.met') : t('auth.password.unmet')}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
