import Link from "next/link";
import { OrganizerContact } from "@/components/organizer-contact";

export default function StallInfoPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-24 pt-24 sm:px-8">
      <p className="label-mono text-ink3">Stall Booking</p>
      <h1 className="mt-4 font-heading text-4xl leading-[1.05] text-ink">
        Stall Instructions &amp; Terms
      </h1>
      <p className="mt-4 max-w-2xl text-ink2">
        Everything you need before the layout and after the layout – stall
        setup, sizes, terms and conditions and the entertainment zone.
      </p>

      {/* ——— instructions: before the layout ——— */}
      <section className="mt-10 rounded-3xl bg-surface px-5 py-6 shadow-lift">
        <h2 className="font-heading text-2xl text-ink">Stall Setup &amp; Size Details</h2>
        <div className="mt-4 space-y-3 text-ink2">
          <p>
            This is a table-based exhibition (no cabins).
          </p>
          <div>
            <h3 className="font-semibold text-ink">Table Arrangement</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Single Table – Straight Setup</li>
              <li>2 Tables – L-Shape Setup</li>
              <li>3 Tables – L-Shape Setup</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Table Size</h3>
            <p className="mt-1">4 ft × 2 ft each</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Stall Space &amp; Dimensions</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Single Table Stall – 4 ft × 6 ft</li>
              <li>2 Tables Stall – 6 ft × 6 ft</li>
              <li>3 Tables Stall – 10 ft × 6 ft</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Each Stall Will Include</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Tables as per your booking</li>
              <li>Table covers</li>
              <li>2 chairs per stall</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Display Setup</h3>
            <p className="mt-1">
              Exhibitors are allowed to bring and use their own racks and display
              stands, provided they fit within their allotted stall dimensions and
              do not obstruct neighbouring stalls or walkways.
            </p>
          </div>
        </div>
      </section>

      {/* ——— terms & conditions: after the layout ——— */}
      <section className="mt-8 rounded-3xl bg-surface px-5 py-6 shadow-lift">
        <h2 className="font-heading text-2xl text-ink">
          Stall Booking – Terms &amp; Conditions
        </h2>
        <div className="mt-4 max-h-[60vh] space-y-3 overflow-y-auto pr-1 text-ink2">
          <div>
            <h3 className="font-semibold text-ink">1. Pre-Shoot Requirement</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>A pre-shoot is compulsory for all exhibitors participating in the exhibition.</li>
              <li>
                Exhibitors who fail to attend or complete the pre-shoot will be
                charged an additional fee of ₹2,000.
              </li>
              <li>
                This charge is mandatory, with no exceptions.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">2. Advance Payment &amp; Cancellation Policy</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Once the advance payment has been made, the stall booking is considered confirmed.</li>
              <li>
                If an exhibitor decides to cancel their stall booking for any reason
                after making the advance payment, the amount paid will be strictly
                non-refundable.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">3. Balance Payment Deadline</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>The remaining balance payment must be cleared at least 7 days before the commencement of the exhibition.</li>
              <li>
                If the balance payment is not received within the stipulated deadline:
              </li>
              <li>The stall booking will be released.</li>
              <li>The stall will be made available for booking by another exhibitor.</li>
              <li>The advance payment already made will be strictly non-refundable.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">4. Stall Setup &amp; Electricity Requirements</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Exhibitors must complete their stall setup within the designated setup timings.</li>
              <li>
                Exhibitors requiring an electrician or lighting technician must arrange
                one at their own expense.
              </li>
              <li>
                Exhibitors must bring their own extension boards and any other
                electrical accessories required for their stall who have heavy
                equipments.
              </li>
              <li>All lighting and electrical work must be completed one day before the exhibition begins.</li>
              <li>No electrical or lighting work will be permitted during exhibition hours.</li>
              <li>Exhibitors are responsible for ensuring that all electrical arrangements are safe and properly installed.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-ink">5. Stall Layout &amp; Allocation</h3>
            <p className="mt-1">
              The stall layout is subject to change. Manya Exhibitions reserves the
              right to make necessary changes or modifications to the stall layout,
              stall allocation, or arrangement whenever required. Exhibitors are
              requested to cooperate with the Manya team regarding any such changes.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">6. Acceptance of Terms</h3>
            <p className="mt-1">
              By confirming the stall booking and making the advance payment, the
              exhibitor acknowledges that they have read, understood, and agreed to
              all the above-mentioned terms and conditions.
            </p>
            <p className="mt-2 font-semibold text-ink">
              Manya Exhibitions reserves the right to enforce these policies strictly.
            </p>
            <p className="mt-2">Thank you for choosing Manya Exhibitions.</p>
          </div>
        </div>
      </section>

      {/* ——— entertainment zone ——— */}
      <section className="mt-8 rounded-3xl bg-surface px-5 py-6 shadow-lift">
        <h2 className="font-heading text-2xl text-ink">
          Food, Games &amp; Kids Activities
        </h2>
        <p className="mt-4 text-ink2">
          Outside the Turf Area, there will be a dedicated entertainment zone
          featuring multiple food stalls, fun games, kids&apos; activities,
          entertainment and family attractions.
        </p>
      </section>

      {/* ——— contact ——— */}
      <OrganizerContact />

      <div className="mt-10">
        <Link
          href="/"
          className="label-mono inline-block rounded-full border border-rule2 bg-surface px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          ← Back to events
        </Link>
      </div>
    </div>
  );
}
