/** Stall setup & instructions shown above the layout (hall / Antillia);
 *  other events get the "Layout Coming Soon" placeholder. */
export function StallInstructions({ show }: { show: boolean }) {
  if (!show) {
    return (
      <h3 className="mt-6 text-xs font-bold uppercase tracking-wider text-slate-400 sm:text-sm">
        Layout Coming Soon
      </h3>
    );
  }
  return (
    <section className="mt-6 px-4 py-6 sm:mt-8 sm:px-8">
      <h2 className="text-base font-bold text-slate-900 sm:text-lg">
        Stall Setup &amp; Instructions
      </h2>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600">
        <p>
          Table arrangement: single table – straight setup; 2 tables – L-shape
          setup; 3 tables – L-shape setup. Table size: 4 ft × 2 ft each.
        </p>
        <p>
          Stall space &amp; dimensions: Single Table Stall – 4 ft × 6 ft;
          2 Tables Stall – 6 ft × 6 ft; 3 Tables Stall – 10 ft × 6 ft. Each
          stall includes tables, covers and 2 chairs per stall.
        </p>
        <p>
          Display setup: exhibitors may bring racks and display stands within
          allotted stall dimensions, provided they do not obstruct neighbouring
          stalls or walkways.
        </p>
      </div>
    </section>
  );
}
