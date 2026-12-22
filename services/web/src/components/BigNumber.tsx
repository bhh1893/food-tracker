interface BigNumberProps {
  // Already formatted, such as "1,840".
  value: string;
  // Drawn small beside the number, such as "cal".
  unit: string;
}

// The one number a panel leads with (ADR 0048): Home's calories, Visuals' average.
// It takes the panel's text color. The unit drops to its own line before the number
// would run off a narrow screen.
export function BigNumber({ value, unit }: BigNumberProps) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 font-display font-semibold">
      <span className="text-7xl leading-none tracking-tight">{value}</span>{" "}
      <span className="text-2xl">{unit}</span>
    </p>
  );
}
