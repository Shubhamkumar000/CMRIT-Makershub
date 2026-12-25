import { BookOpen } from "lucide-react";
import BookingForm from "@/features/bookings/components/BookingForm";

const BookMakerSpace = () => (
  <BookingForm serviceName="Book MakerSpace" icon={BookOpen} nominalFee={200} cmritFee={75} />
);

export default BookMakerSpace;
