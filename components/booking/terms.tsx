/** Stall booking terms & conditions — static block above the footer. */
export function TermsSection() {
  return (
    <section className="mt-8 px-4 py-6 sm:mt-10 sm:px-8">
      <h2 className="text-base font-bold text-slate-900 sm:text-lg">
        Stall Booking – Terms &amp; Conditions
      </h2>
      <div className="mt-3 space-y-2  pr-1 text-sm leading-relaxed text-slate-600">
        <ol className="list-decimal space-y-1 pl-4">
          <li>
            Pre-Shoot Requirement: a pre-shoot is compulsory for all
            exhibitors. Exhibitors who fail to attend or complete the pre-shoot
            will be charged an additional fee of ₹2,000. This charge is
            mandatory, with no exceptions.
          </li>
          <li>
            Advance Payment &amp; Cancellation Policy: once the advance payment
            has been made, the stall booking is considered confirmed. If an
            exhibitor cancels after making the advance payment, the amount paid
            will be strictly non-refundable.
          </li>
          <li>
            Balance Payment Deadline: the remaining balance must be cleared at
            least 7 days before the commencement of the exhibition. If not
            received in time, the booking will be released, the stall made
            available to another exhibitor, and the advance will remain
            strictly non-refundable.
          </li>
          <li>
            Stall Setup &amp; Electricity Requirements: exhibitors must complete
            setup within designated timings. Electricians or lighting
            technicians must be arranged at the exhibitor&apos;s own expense.
            All lighting and electrical work must be completed one day before
            the exhibition; none is permitted during exhibition hours.
          </li>
          <li>
            Stall Layout &amp; Allocation: the stall layout is subject to
            change. Manya Exhibitions reserves the right to make modifications
            and requests cooperation from exhibitors regarding changes.
          </li>
          <li>
            Acceptance of Terms: by confirming the booking and making the
            advance payment, the exhibitor acknowledges that they have read,
            understood and agreed to all the above terms.
          </li>
        </ol>
        <p className="pt-1 font-semibold text-slate-700">
          Manya Exhibitions reserves the right to enforce these policies
          strictly.
        </p>
        <p className="text-slate-600">
          Thank you for choosing Manya Exhibitions.
        </p>
      </div>
    </section>
  );
}
