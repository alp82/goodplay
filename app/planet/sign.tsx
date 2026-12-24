const PATHS = {
  up: "m6 14.5 6-6 6 6",
  planet: "M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M7.2 9.2C4 11.5 2.3 14 3 15.3c1 1.9 5.8 1.100 10.7-1.600S21.600 7.5 20.900 6.2c-.6-1.100-2.7-1.200-5.400-.5",
} as const;

/** Signs that only the planet needs. All others are in app/components/icons.tsx, which every page brings along. */
export function Sign({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
