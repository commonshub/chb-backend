/**
 * Room bookings from the website (2026-12-21): invoices due 14 days after their date, a
 * "steward needed" line on the calendar for coffee, tea or catering, and the confirmation with
 * the booking's details, the hub in cc.
 */
import { expect } from "@std/expect/expect";
import { invoiceDates, PAYMENT_DAYS } from "../src/lib/euro-billing.ts";
import { stewardLine } from "../src/lib/room-booking.ts";
import { bookingCc, buildBookingEmail, FALLBACK_COSTS, HUB } from "../src/lib/booking-email.ts";

Deno.test("an invoice is due 14 days after its date, which is today in Brussels", () => {
  expect(PAYMENT_DAYS).toBe(14);
  expect(invoiceDates(new Date("2026-12-21T10:00:00Z"))).toEqual({ invoice_date: "2026-12-21", invoice_date_due: "2027-01-04" });
  // 23:30 UTC on the 31st is already 1 January in Brussels.
  expect(invoiceDates(new Date("2026-12-31T23:30:00Z"))).toEqual({ invoice_date: "2027-01-01", invoice_date_due: "2027-01-15" });
});

Deno.test("coffee, tea or catering needs a steward; the line lists every option picked", () => {
  expect(stewardLine("Projector, Coffee & tea")).toBe("🙋 Steward needed (Projector, Coffee & tea)\n\n");
  expect(stewardLine("Catering")).toBe("🙋 Steward needed (Catering)\n\n");
  expect(stewardLine("Projector, Whiteboard, Snacks")).toBe("");
  expect(stewardLine(undefined)).toBe("");
});

Deno.test("a website booking's confirmation has the details and the hub in cc, once", () => {
  expect(bookingCc({ guestEmail: "ann@example.org", ccHub: true })).toEqual([HUB.replyTo]);
  expect(bookingCc({ guestEmail: "guest@example.org", bookerEmail: "Ann@example.org", ccHub: true })).toEqual(["ann@example.org", HUB.replyTo]);
  expect(bookingCc({ guestEmail: "ann@example.org", bookerEmail: "ann@example.org" })).toEqual([]);
  expect(bookingCc({ guestEmail: HUB.replyTo, ccHub: true })).toEqual([]);

  const d = {
    guestName: "Ann", guestEmail: "ann@example.org", bookerName: "Ann", forSelf: true, eventName: "Workshop", roomName: "Ostrom Room",
    occurrences: [{ start: new Date("2027-01-12T09:00:00Z"), end: new Date("2027-01-12T11:00:00Z") }], priceTotal: 50, tokenSymbol: "EUR",
    paidText: "€50.82 incl. VAT, invoice INV/2027/0001", bookingId: "INV/2027/0001", notes: "12 people · Coffee & tea · Catering\nVegan <please>",
  };
  const { html, text } = buildBookingEmail(d, FALLBACK_COSTS);
  expect(html).toContain("<strong>Details:</strong> 12 people · Coffee &amp; tea · Catering<br>Vegan &lt;please&gt;");
  expect(text).toContain("Details: 12 people · Coffee & tea · Catering; Vegan <please>");
});
