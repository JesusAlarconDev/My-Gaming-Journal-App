import { ServiceError } from '@/services';
import {
  firstProblem,
  formErrorKey,
  problemsFromError,
  validateLogin,
  validatePasswordChange,
  validateRegister,
} from './authForms';

describe('validateLogin', () => {
  it('needs an email that looks like one and a password, whatever it is', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'required',
      password: 'required',
    });
    expect(validateLogin({ email: 'alex', password: 'x' })).toEqual({ email: 'invalidEmail' });
    expect(validateLogin({ email: ' Alex@Example.com ', password: 'short' })).toEqual({});
  });
});

describe('validateRegister', () => {
  const valid = { displayName: 'Alex', email: 'alex@example.com', password: 'Cozy-journal' };

  it('accepts a valid account', () => {
    expect(validateRegister(valid)).toEqual({});
  });

  it('needs a name of at most 40 characters', () => {
    expect(validateRegister({ ...valid, displayName: '   ' })).toEqual({ displayName: 'required' });
    expect(validateRegister({ ...valid, displayName: 'x'.repeat(41) })).toEqual({
      displayName: 'displayNameTooLong',
    });
  });

  it('needs a password that meets every rule', () => {
    expect(validateRegister({ ...valid, password: '' })).toEqual({ password: 'required' });
    expect(validateRegister({ ...valid, password: 'cozy-journal' })).toEqual({
      password: 'password',
    });
  });
});

describe('validatePasswordChange', () => {
  it('needs the current password, a valid new one and the same one again', () => {
    expect(
      validatePasswordChange({ currentPassword: '', newPassword: '', confirmPassword: '' }),
    ).toEqual({
      currentPassword: 'required',
      newPassword: 'required',
      confirmPassword: 'required',
    });
    expect(
      validatePasswordChange({
        currentPassword: 'old',
        newPassword: 'Cozy-journal',
        confirmPassword: 'Cozy-journal!',
      }),
    ).toEqual({ confirmPassword: 'passwordsDontMatch' });
    expect(
      validatePasswordChange({
        currentPassword: 'old',
        newPassword: 'Cozy-journal',
        confirmPassword: 'Cozy-journal',
      }),
    ).toEqual({});
  });
});

describe('problemsFromError', () => {
  it('puts the fields of an invalid answer on the fields of the form', () => {
    const error = new ServiceError('invalid', 'Bad', [
      { field: 'email', message: 'The email is not valid' },
      { field: 'password', message: 'symbol' },
      { field: 'somethingElse', message: 'x' },
    ]);
    expect(problemsFromError(error, ['email', 'password'] as const)).toEqual({
      email: 'invalidEmail',
      password: 'password',
    });
  });

  it('finds nothing in other errors', () => {
    expect(problemsFromError(new ServiceError('email_taken', 'x'), ['email'] as const)).toEqual({});
    expect(problemsFromError(new Error('x'), ['email'] as const)).toEqual({});
  });
});

describe('formErrorKey', () => {
  it.each([
    ['invalid_credentials', 'auth.error.invalidCredentials'],
    ['email_taken', 'auth.error.emailTaken'],
    ['rate_limited', 'auth.error.rateLimited'],
    ['network', 'common.networkError'],
    ['internal', 'common.serverError'],
    ['invalid', 'auth.error.generic'],
  ] as const)('%s → %s', (code, key) => {
    expect(formErrorKey(new ServiceError(code, 'x'))).toBe(key);
  });

  it('says something for anything else', () => {
    expect(formErrorKey(new Error('x'))).toBe('auth.error.generic');
  });
});

describe('firstProblem', () => {
  it('is the first field of the form with a problem', () => {
    expect(firstProblem(['a', 'b', 'c'] as const, { c: 'required', b: 'required' })).toBe('b');
    expect(firstProblem(['a'] as const, {})).toBeUndefined();
  });
});
