export function Availability({ free, total }: { free: number; total: number }) {
  return (
    <span className="label-mono tabular text-ink2">
      {free}/{total} free
    </span>
  );
}
