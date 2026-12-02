import { DISPLAY_NAME_MAX } from '@game-journal/contracts';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { firstProblem, formErrorKey, problemsFromError, type FieldProblems } from '@/lib/authForms';
import { useT, type TranslationKey } from '@/lib/i18n';

interface AuthFormOptions<Field extends string> {
  /** The fields, in the order of the form: the first one with a problem gets the focus. */
  fields: readonly Field[];
  initial: Record<Field, string>;
  validate(values: Record<Field, string>): FieldProblems<Field>;
  send(values: Record<Field, string>): Promise<void>;
  /** Where the focus goes when the service refuses (the password, usually). */
  focusOnError: Field;
  onSuccess?(): void;
}

/**
 * The sign-in, sign-up and password forms: values, checks before sending, the service's answer
 * as a message of the form or of a field, and the focus on what to fix.
 */
export function useAuthForm<Field extends string>({
  fields,
  initial,
  validate,
  send,
  focusOnError,
  onSuccess,
}: AuthFormOptions<Field>) {
  const t = useT();
  const [values, setValues] = useState(initial);
  const [problems, setProblems] = useState<FieldProblems<Field>>({});
  const [formError, setFormError] = useState<TranslationKey>();
  const [busy, setBusy] = useState(false);
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  const focus = (field: Field) => inputs.current[field]?.focus();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate(values);
    setProblems(found);
    setFormError(undefined);
    const first = firstProblem(fields, found);
    if (first) {
      focus(first);
      return;
    }
    setBusy(true);
    try {
      await send(values);
    } catch (error) {
      const fieldProblems = problemsFromError(error, fields);
      setProblems(fieldProblems);
      if (Object.keys(fieldProblems).length === 0) setFormError(formErrorKey(error));
      setBusy(false);
      // What was written stays, so the player only fixes what is wrong.
      focus(firstProblem(fields, fieldProblems) ?? focusOnError);
      return;
    }
    // Signing in or up leaves the page; changing the password stays on it.
    setBusy(false);
    setValues(initial);
    onSuccess?.();
  }

  return {
    values,
    busy,
    formError: formError && t(formError),
    submit: (event: FormEvent) => void submit(event),
    /** Back to empty, without problems: what "Cancel" does. */
    reset: () => {
      setValues(initial);
      setProblems({});
      setFormError(undefined);
    },
    /** The props of the field's input. */
    field: (name: Field) => ({
      ref: (element: HTMLInputElement | null) => {
        inputs.current[name] = element;
      },
      name,
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [name]: event.target.value })),
      error: problems[name] && t(`auth.error.${problems[name]}`, { max: DISPLAY_NAME_MAX }),
    }),
  };
}
