export interface Stat {
  label: string;
  value: string;
  // The tile's fill and text color, by what it counts.
  color: string;
}

// The counts under a chart. A list, so a screen reader reads each label with its
// value.
export function StatTiles({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {stats.map(({ label, value, color }) => (
        // Reversed on screen only: a list must name a value before giving it.
        <div
          key={label}
          className={`flex flex-col-reverse rounded-3xl p-4 ${color}`}
        >
          <dt className="text-sm">{label}</dt>
          <dd className="font-display text-3xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
