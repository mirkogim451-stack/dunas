import { Badge } from "@/components/ui/card";
import { STATUS_LABEL, type BookingStatus } from "@/lib/types";

const tone = { pending: "amber", confirmed: "dark", completed: "green", cancelled: "neutral", no_show: "red" } as const;

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={tone[status]}>{STATUS_LABEL[status]}</Badge>;
}
