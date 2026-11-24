import {
  CalendarCheck,
  CalendarDays,
  Clock,
  Trash2,
  ArrowRight,
} from "lucide-react";

import Card from "./card.jsx";
import StatusBadge from "./statusBadge.jsx";

/* Detail para sa date, check-in, ug check-out */
function Detail({ icon: Icon, label, value, sub }) {
  return (
    <div className="flex items-start gap-1.5">
      <Icon className="mt-0.5 h-4 w-4 text-[#0B4A2E]" />

      <div>
        <p className="text-[11px] text-[#6F8E7F]">
          {label}
        </p>

        <p className="text-xs font-semibold text-[#0B3B2A]">
          {value}
        </p>

        {sub && (
          <p className="text-[10px] text-[#6F8E7F]">
            {sub}
          </p>
        )}
      </div>
    </div>
  );
}

export default function UpcomingReservation({
  reservation,
  onView,
  onCancel,
  onViewAll,
}) {
  return (
    <Card
      title="Upcoming reservation"
      icon={CalendarCheck}
      action="View all"
      onAction={onViewAll}
    >
      {!reservation ? (
        <div className="py-10 text-center">
          <p className="font-semibold text-[#0B3B2A]">
            No upcoming reservation
          </p>

          <p className="mt-1 text-sm text-[#6F8E7F]">
            Book a service to get started.
          </p>
        </div>
      ) : (
        <div className="flex min-h-[190px] flex-col gap-4 sm:flex-row">

          {/* Capsule Image */}
          <div className="h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#CFE3D9] sm:w-32">
            {reservation.image ? (
              <img
                src={reservation.image}
                alt={`Capsule ${reservation.capsule}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <p className="text-xs text-[#6F8E7F]">
                  No image
                </p>
              </div>
            )}
          </div>

          {/* Reservation Information */}
          <div className="flex min-w-0 flex-1 flex-col">

            {/* Capsule name ug status */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-bold text-[#0B3B2A]">
                {reservation.capsuleName || reservation.capsule}
              </span>

              <StatusBadge
                status={reservation.status}
              />
            </div>

            {/* Date sa Check-in / Check-out */}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-b border-[#E4EFE9] pb-3">

              <Detail
                icon={CalendarDays}
                label="Date"
                value={reservation.date}
                sub={`(${reservation.day})`}
              />

              <Detail
                icon={Clock}
                label="Check-in"
                value={reservation.checkIn}
              />

              <Detail
                icon={Clock}
                label="Check-out"
                value={reservation.checkOut}
              />

            </div>

            {/* Buttons */}
            <div className="mt-auto flex flex-nowrap justify-end gap-2 pt-3">

              {/* VIEW DETAILS */}
              <button
                type="button"
                onClick={() => onView(reservation)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0B4A2E] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#09391F]"
              >
                View details

                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              {/* CANCEL RESERVATION */}
              {(reservation.status === "Pending" ||
                reservation.status === "Confirmed") && (
                <button
                  type="button"
                  onClick={() => onCancel(reservation)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E9A8A8] px-3 py-2 text-xs font-medium text-[#C0392B] transition hover:bg-[#FDF1F1]"
                >
                  <Trash2 className="h-3.5 w-3.5" />

                  Cancel reservation
                </button>
              )}

            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
