import { ACCOUNT_TYPE_LABELS, describeBookingTime, type BookingView } from "@makershub/shared";
import { jsPDF } from "jspdf";
import { formatDateTime } from "@/lib/format";

// The built-in PDF fonts have no rupee sign.
const rs = (amount: number) => `Rs. ${amount.toLocaleString("en-IN")}`;

const PAYMENT_TEXT = {
  pending: "Not paid yet",
  paid: "Paid",
  refunded: "Refunded",
} as const;

const customerLines = (booking: BookingView) => {
  const { customer } = booking;
  const type =
    customer.accountType && customer.accountType in ACCOUNT_TYPE_LABELS
      ? ACCOUNT_TYPE_LABELS[customer.accountType as keyof typeof ACCOUNT_TYPE_LABELS]
      : null;
  return [
    customer.name,
    customer.email,
    customer.phone && `Phone: ${customer.phone}`,
    type && `Account: ${type}`,
    customer.usn && `USN: ${customer.usn}`,
    customer.department && `Department: ${customer.department}`,
    customer.institution && `Institution: ${customer.institution}`,
  ].filter((line): line is string => Boolean(line));
};

// The invoice the member prints or shows at the college accounts section to pay. Built only from the booking the
// API returned, so it always matches what was booked and charged.
export function downloadInvoice(booking: BookingView) {
  const doc = new jsPDF();
  const left = 20;
  const right = 190;

  doc.setFillColor(27, 67, 83);
  doc.rect(0, 0, 210, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("CMRIT MakerSpace", left, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text("Booking invoice", left, 31);

  doc.setTextColor(50, 50, 50);
  doc.setFontSize(10);
  doc.text(`Invoice: ${booking.invoiceNumber}`, right, 52, { align: "right" });
  doc.text(`Issued: ${formatDateTime(booking.createdAt)}`, right, 58, { align: "right" });
  doc.text(`Payment: ${PAYMENT_TEXT[booking.paymentStatus]}`, right, 64, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Billed to", left, 52);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  let y = 59;
  for (const line of customerLines(booking)) {
    doc.text(line, left, y);
    y += 6;
  }

  y = Math.max(y, 72) + 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Booking", left, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 7;
  doc.text(booking.item.name + (booking.item.location ? ` (${booking.item.location})` : ""), left, y);
  y += 6;
  doc.text(
    booking.date ? describeBookingTime(booking.date, booking.slots) : "Booked before time slots were introduced",
    left,
    y,
  );
  y += 12;

  doc.setFillColor(240, 243, 245);
  doc.rect(left, y, right - left, 9, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Description", left + 3, y + 6);
  doc.text("Hours", 120, y + 6);
  doc.text("Rate / hour", 140, y + 6);
  doc.text("Amount", right - 3, y + 6, { align: "right" });
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.text(`${booking.item.name} - machine time`, left + 3, y);
  doc.text(String(booking.price.hours), 120, y);
  doc.text(rs(booking.price.pricePerHour), 140, y);
  doc.text(rs(booking.price.subtotal), right - 3, y, { align: "right" });
  if (booking.price.offerApplied) {
    y += 8;
    doc.text(`CMRIT offer (${booking.price.discountPercent}% off)`, left + 3, y);
    doc.text(`- ${rs(booking.price.discount)}`, right - 3, y, { align: "right" });
  }
  y += 5;
  doc.setDrawColor(200, 200, 200);
  doc.line(left, y, right, y);
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Total payable", 120, y);
  doc.text(rs(booking.price.total), right - 3, y, { align: "right" });

  y += 16;
  doc.setFillColor(255, 248, 225);
  doc.rect(left, y, right - left, 20, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("How to pay", left + 4, y + 7);
  doc.setFont("helvetica", "normal");
  doc.text("Show this invoice at the CMRIT accounts section and pay there.", left + 4, y + 14);

  if (booking.status === "cancelled") {
    doc.setTextColor(200, 40, 40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(48);
    doc.text("CANCELLED", 105, 160, { align: "center", angle: 20 });
  }

  doc.setTextColor(130, 130, 130);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.text("Thank you for using CMRIT MakerSpace. Queries: makerspace@cmrit.ac.in", left, 285);

  doc.save(`CMRIT-MakerSpace-${booking.invoiceNumber}.pdf`);
}
