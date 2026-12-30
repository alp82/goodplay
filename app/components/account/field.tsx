import { type InputHTMLAttributes, useEffect, useId, useRef, useState } from "react";
import { PathIcon } from "../icons";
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
        <AccountIcon name={shown ? "eyeOff" : "eye"} />
      </button>
    </Field>
  );
}

const paths = {
  mail: "M4.5 6h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 7l8 6 8-6",
  eye: "M2.5 12S6 5.75 12 5.75 21.5 12 21.5 12 18 18.25 12 18.25 2.5 12 2.5 12zM12 9.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5",
  eyeOff: "M4 4l16 16M9.9 6a9 9 0 0 1 2.1-.25c6 0 9.5 6.25 9.5 6.25a17 17 0 0 1-2.9 3.5M6.2 7.9A16 16 0 0 0 2.5 12S6 18.25 12 18.25a9.3 9.3 0 0 0 3.8-.8M10 10a2.75 2.75 0 0 0 3.9 3.9",
  key: "M8 11.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12.8 19.5 4.3M16 7.8l3 3M13.5 10.3l2 2",
};

export function AccountIcon({ name }: { name: keyof typeof paths }) {
  return <PathIcon path={paths[name]} />;
}
