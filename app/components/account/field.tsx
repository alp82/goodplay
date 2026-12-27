import { type InputHTMLAttributes, useEffect, useId, useRef, useState } from "react";
import { Icon } from "../icons";
import * as say from "../../texts/fields.ts";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** What is wrong with it, right below. */
  problem?: string | null;
  hasFocus?: boolean;
  children?: React.ReactNode;
}

/** A field with its name above it, and below it what is wrong. */
export function Field({ label, problem = null, hasFocus = false, children, ...rest }: FieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (problem || hasFocus) input.current!.focus();
  }, [problem, hasFocus]);
  return (
    <div className="own-field" data-wrong={problem ? "" : undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="field-box">
        <input ref={input} id={id} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined} {...rest} />
        {children}
      </div>
      {problem && (
        <p id={`${id}-problem`} className="field-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

interface PasswordFieldProps {
  isNew: boolean;
  shortest: number;
  longest: number;
  hasFocus?: boolean;
  problem?: string | null;
}

/** A password that somebody can look at, because nobody should have to type it twice. */
export function PasswordField({ isNew, shortest, longest, hasFocus, problem }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={isNew ? say.passwordOf(shortest) : say.password}
      name="password"
      type={shown ? "text" : "password"}
      autoComplete={isNew ? "new-password" : "current-password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="go"
      required
      minLength={isNew ? shortest : undefined}
      maxLength={longest}
      hasFocus={hasFocus}
      problem={problem}
    >
      <button type="button" className="field-eye" aria-pressed={shown} aria-label={say.showPassword} onClick={() => setShown(!shown)}>
        <Icon name={shown ? "eyeOff" : "eye"} />
      </button>
    </Field>
  );
}
