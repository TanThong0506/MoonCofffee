export function groupBookingRows(bookings) {
  const rows = new Map();
  for (const row of bookings) {
    const id = row.bookingId ?? row.id;
    const groupId = row.groupBookingId ?? id;
    if (!rows.has(groupId) || id === groupId) rows.set(groupId, row);
  }
  return [...rows.values()];
}

export function groupBookingCalendarRows(bookings) {
  return groupBookingRows(bookings).map((booking) => booking.status === 'COMPLETED'
    && booking.groupTables?.some((member) => member.status === 'APPROVED')
    ? { ...booking, status: 'APPROVED' }
    : booking);
}

export default function BookingGroupActions({ booking, open, busy, onCheckIn, onCheckInGroup }) {
  const members = booking.groupTables || [];
  if (!members.length) return null;
  const ready = members.filter((member) => member.status === 'APPROVED');
  const canCheckInAll = open && ready.length > 1 && members.every((member) =>
    member.status === 'APPROVED' || member.status === 'COMPLETED');
  return (
    <div className="space-y-2 rounded-xl border border-current/15 px-3 py-2 text-sm">
      <p className="font-semibold">Nhóm #{booking.groupBookingId} · {members.length} bàn</p>
      <ul className="space-y-1">
        {members.map((member) => (
          <li className="flex items-center justify-between gap-2" key={member.bookingId}>
            <span>{member.tableName} {member.status === 'COMPLETED' && '· Đã nhận'}</span>
            {open && member.status === 'APPROVED' && (
              <button type="button" disabled={busy} onClick={() => onCheckIn(member.bookingId)}
                className="rounded-lg border border-current/20 px-2 py-1 text-xs font-semibold disabled:opacity-50"
                aria-label={`Check-in ${member.tableName}`}>Check-in</button>
            )}
          </li>
        ))}
      </ul>
      {canCheckInAll && (
        <button type="button" disabled={busy} onClick={() => onCheckInGroup(booking.groupBookingId)}
          className="rounded-lg bg-[#50351f] px-3 py-2 text-xs font-bold text-[#fff6e7] disabled:opacity-50">
          Check-in cả nhóm
        </button>
      )}
    </div>
  );
}
