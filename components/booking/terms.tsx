export type EVENT = "kalyan" | "antilia";
export function TermsSection({ event }: { event: EVENT }) {
  return (
    <section className="mt-8 px-4 py-6 sm:mt-10 sm:px-8">
      {event === "kalyan" ? (
        <div>
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            25th, 26th & 27th December 2026 | Kalyan Exhibition – Terms &amp;
            Conditions
          </h2>
          <div className="mt-3 space-y-2  pr-1 text-sm leading-relaxed text-slate-600">
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Pre-Shoot Requirement: a pre-shoot is compulsory for all
                exhibitors. Exhibitors who fail to attend or complete the
                pre-shoot will be charged an additional fee of ₹2,000. This
                charge is mandatory, with no exceptions.
              </li>
              <li>
                Advance Payment &amp; Cancellation Policy: once the advance
                payment has been made, the stall booking is considered
                confirmed. If an exhibitor cancels after making the advance
                payment, the amount paid will be strictly non-refundable.
              </li>
              <li>
                Balance Payment Deadline: the remaining balance must be cleared
                at least 7 days before the commencement of the exhibition. If
                not received in time, the booking will be released, the stall
                made available to another exhibitor, and the advance will remain
                strictly non-refundable.
              </li>
              <li>
                Stall Setup &amp; Electricity Requirements: exhibitors must
                complete setup within designated timings. Electricians or
                lighting technicians must be arranged at the exhibitor&apos;s
                own expense. All lighting and electrical work must be completed
                one day before the exhibition; none is permitted during
                exhibition hours.
              </li>
              <li>
                Stall Layout &amp; Allocation: the stall layout is subject to
                change. Manya Exhibitions reserves the right to make
                modifications and requests cooperation from exhibitors regarding
                changes.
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
        </div>
      ) : (
        <div>
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            22nd, 23rd & 24th January | Regency Antilia Exhibition – Terms &amp;
            Conditions
          </h2>
          <div className="mt-3 space-y-2  pr-1 text-sm leading-relaxed text-slate-600">
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Booking Opens: Stall bookings will open at 2:00 PM. The complete
                stall layout will be available on our official website.
              </li>
              <li>
                First Come, First Served: Stalls will be allotted strictly on a
                first-come, first-served basis.
              </li>
              <li>
                Compulsory Pre-Shoot: Participation in the pre-shoot is
                compulsory for every exhibitor. Only exhibitors who agree to
                participate in the pre-shoot should proceed with stall booking.
                If you are not willing to participate in the pre-shoot, kindly
                do not book a stall or make any payment.
              </li>
              <li>
                Non-Refundable Payment: If an exhibitor books a stall and makes
                the payment but fails to participate in the compulsory
                pre-shoot, the amount paid will be strictly non-refundable.
              </li>
              <li>
                Full Payment Deadline: The remaining 50% balance payment must be
                cleared at least 10 days before the exhibition
              </li>
              <li>
                6. Cancellation of Stall: If the full payment is not received
                within the given deadline, the management reserves the right to
                cancel the booking, release the stall and allot it to another
                exhibitor without any prior notice.
              </li>
              <li>
                No Refund: In case of non-payment of the remaining balance
                within the stipulated deadline, the amount already paid will be
                strictly non-refundable.
              </li>
              <li>
                Layout Changes & Stall Allotment: The management reserves the
                right to make changes, modifications or adjustments to the stall
                layout as per event requirements. In case of vacant space or
                availability, the organizer reserves the right to add, shift or
                allot additional stalls at any point in the layout without prior
                notice. The final layout and stall allotment will remain at the
                sole discretion of the management.
              </li>
            </ol>
            <p className="pt-1 font-semibold text-slate-700">
              IMPORTANT: By proceeding with the booking, exhibitors confirm that
              they have read, understood and agreed to all the above Terms &
              Conditions. No exceptions or claims will be entertained once the
              booking is confirmed.
            </p>
            <p className="text-slate-600">
              Thank you for choosing Manya Exhibitions.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
