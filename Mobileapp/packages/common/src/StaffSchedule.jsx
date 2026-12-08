import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { bookingTime, money, query, rows, useAction, useResource } from './data.js';
import { shopDate } from './orders.js';
import { ActionNotice, Body, Button, Card, Choice, Field, Heading, Label, LoadState, Row, Scene, Sheet, StatusPill, Tabs } from './ui.jsx';

const base = '/staff/attendance';
const utc = (value) => new Date(value + 'T00:00:00Z');
function move(date, days) {
  const value = utc(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
function monday(value) { return move(value, -((utc(value).getUTCDay() + 6) % 7)); }
const short = (value) => value.split('-').reverse().slice(0, 2).join('/');
const idOf = (entry) => entry.registrationId ?? entry.scheduleId ?? entry.id;
const stateText = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối', COMPLETED: 'Đã hoàn thành',
  ON_LEAVE: 'Đã nghỉ', IN_PROGRESS: 'Đang trong ca' };
const attendanceText = { ON_TIME: 'Đúng giờ', LATE: 'Đi trễ', LEFT_EARLY: 'Về sớm', LEFT_LATE: 'Về trễ',
  NO_SHOW: 'Bỏ ca', MISSING_CHECKOUT: 'Thiếu giờ ra', COMPLETED: 'Đã hoàn thành' };
const shiftTime = (entry) => {
  const start = (entry.scheduledStartTime ?? entry.startTime ?? '').slice(0, 5);
  const end = (entry.scheduledEndTime ?? entry.endTime ?? '').slice(0, 5);
  return start && end ? `${start} – ${end}${end < start ? ' (+1 ngày)' : ''}` : '';
};
const monthNames = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
const statusTone = { PENDING: 'warning', APPROVED: 'good', REJECTED: 'danger', COMPLETED: 'info', ON_LEAVE: 'neutral', IN_PROGRESS: 'info' };

function ShiftSwap({ api, profile, target, mine, onClose, refresh }) {
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const action = useAction(refresh);
  return <Sheet title={'Đổi ca với ' + (target.staffName ?? target.fullName ?? 'đồng nghiệp')} onClose={onClose}>
    {mine.map((entry) => <Choice key={idOf(entry)} selected={idOf(entry) === selected} onPress={() => setSelected(idOf(entry))}>
      {entry.shiftName} · {short(entry.workDate)}
    </Choice>)}
    {!mine.length && <Body>Bạn chưa có ca đã duyệt sắp tới để đổi.</Body>}
    <Field text="Lý do đổi ca" value={reason} onChangeText={setReason} />
    <ActionNotice action={action} />
    <Button disabled={!selected || action.pending} onPress={() => action.run(() => api(base + '/swap', {
      method: 'PATCH', body: { myRegistrationId: selected, myId: profile.id, targetRegistrationId: idOf(target),
        targetUserId: target.staffId ?? target.userId, reason: reason.trim() },
    }), 'Đã gửi yêu cầu đổi ca.', onClose)}>Gửi yêu cầu đổi ca</Button>
  </Sheet>;
}

export function StaffSchedule({ api, profile }) {
  const today = shopDate();
  const currentWeek = monday(today);
  const [week, setWeek] = useState(currentWeek);
  const [day, setDay] = useState(today);
  const [view, setView] = useState('team');
  const [dayPickerOpen, setDayPickerOpen] = useState(true);
  const [registration, setRegistration] = useState(null);
  const [leave, setLeave] = useState(null);
  const [swap, setSwap] = useState(null);
  const load = useCallback((signal) => api(base + '/my-schedule' + query({ startDate: week }), { signal }), [api, week]);
  const resource = useResource(load);
  const shiftList = useResource(useCallback((signal) => api(base + '/shifts', { signal }), [api]));
  const incoming = useResource(useCallback((signal) => view === 'swap' ? api(base + '/swap-requests/incoming/' + profile.id, { signal })
    : Promise.resolve([]), [api, profile.id, view]));
  const action = useAction(resource.refresh);
  const mine = rows(resource.data?.schedules);
  const team = rows(resource.data?.teamShifts);
  const teamByPersonAndSlot = new Map();
  [...team, ...mine.filter((entry) => !['CANCELLED', 'REJECTED'].includes(entry.status))].forEach((entry) => {
    const personId = entry.staffId ?? entry.userId ?? entry.employeeId ??
      (mine.includes(entry) ? profile.id : idOf(entry));
    const key = `${personId}:${entry.workDate}:${entry.shiftName}`;
    teamByPersonAndSlot.set(key, { ...teamByPersonAndSlot.get(key), ...entry });
  });
  const fullTeam = [...teamByPersonAndSlot.values()];
  const completedSchedules = mine.filter((entry) => entry.schedulePhase === 'PAST')
    .sort((a, b) => b.workDate.localeCompare(a.workDate)
      || String(b.scheduledStartTime ?? '').localeCompare(String(a.scheduledStartTime ?? '')));
  const options = rows(shiftList.data);
  const dateTabs = Array.from({ length: 7 }, (_, index) => {
    const date = move(week, index);
    return { id: date, dayName: ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][index] };
  });
  const newWeek = (days) => { const date = move(week, days); setWeek(date); setDay(date); setDayPickerOpen(true); };
  const maySwap = (entry) => (entry.canRequestLeaveOrSwap ?? true) && entry.workDate >= today && entry.status === 'APPROVED' && !entry.actualCheckIn &&
    !entry.checkInTime && !entry.actualCheckOut && !entry.checkOutTime &&
    Date.parse(entry.workDate + 'T' + (entry.scheduledStartTime ?? entry.startTime ?? '00:00') + '+07:00') > Date.now();
  const swappable = mine.filter(maySwap);
  const selectedRows = (view === 'team' ? fullTeam : mine).filter((entry) => entry.workDate === day);
  const countForDay = (date) => (view === 'team' ? fullTeam : mine).filter((entry) => entry.workDate === date).length;
  const weekLabel = week === currentWeek ? 'TUẦN HIỆN TẠI' : week > currentWeek ? 'TUẦN SẮP TỚI' : 'LỊCH TUẦN TRƯỚC';
  const renderShift = (entry, index) => {
    const staffId = entry.staffId ?? entry.userId;
    const own = view === 'mine' || Number(staffId) === Number(profile.id);
    const hasAttendance = Boolean(entry.actualCheckIn || entry.checkInTime || entry.actualCheckOut || entry.checkOutTime);
    const displayStatus = entry.status === 'APPROVED' && (entry.actualCheckOut || entry.checkOutTime) ? 'COMPLETED'
      : entry.status === 'APPROVED' && (entry.actualCheckIn || entry.checkInTime) ? 'IN_PROGRESS' : entry.status;
    return <Card key={idOf(entry) ?? index} style={scheduleStyles.shiftCard}>
      <View style={scheduleStyles.shiftHeader}>
        <View style={[scheduleStyles.shiftGlyph, own && scheduleStyles.shiftGlyphOwn]}><Text style={scheduleStyles.shiftGlyphText}>◷</Text></View>
        <View style={scheduleStyles.shiftCopy}>
          <Text style={scheduleStyles.shiftTitle}>{own
            ? view === 'team' ? 'Ca của bạn · ' + entry.shiftName : entry.shiftName
            : entry.staffName ?? entry.fullName ?? entry.shiftName}</Text>
          <Text style={scheduleStyles.shiftSub}>{!own && entry.shiftName ? entry.shiftName + ' · ' : ''}{shiftTime(entry)}</Text>
        </View>
        <StatusPill tone={statusTone[displayStatus] ?? 'neutral'}>{stateText[displayStatus] ?? entry.roleLabel ?? 'Đã xếp ca'}</StatusPill>
      </View>
      {own && hasAttendance && <View style={scheduleStyles.attendanceRow}>
        {(entry.actualCheckIn || entry.checkInTime) && <Text style={scheduleStyles.attendanceTime}>Vào <Text style={scheduleStyles.attendanceStrong}>{bookingTime(entry.actualCheckIn ?? entry.checkInTime).split(' · ')[0]}</Text></Text>}
        {(entry.actualCheckOut || entry.checkOutTime) && <Text style={scheduleStyles.attendanceTime}>Ra <Text style={scheduleStyles.attendanceStrong}>{bookingTime(entry.actualCheckOut ?? entry.checkOutTime).split(' · ')[0]}</Text></Text>}
      </View>}
      {own && entry.status === 'REJECTED' && !!entry.rejectionReason && <Text style={scheduleStyles.reason}>Lý do: {entry.rejectionReason}</Text>}
      {(own && week > currentWeek && entry.status === 'PENDING' || own && maySwap(entry)) && <View style={scheduleStyles.actionRow}>
        {own && week > currentWeek && entry.status === 'PENDING' && <Button secondary onPress={() => setRegistration({ id: idOf(entry), date: entry.workDate, name: entry.shiftName })}>Sửa đăng ký</Button>}
        {own && week > currentWeek && entry.status === 'PENDING' && <Button secondary disabled={action.pending} onPress={() => action.run(() =>
          api(base + '/register/' + idOf(entry) + query({ staffId: profile.id }), { method: 'DELETE' }), 'Đã xóa đăng ký ca.')}>Xóa đăng ký</Button>}
        {own && maySwap(entry) && <Button secondary onPress={() => setLeave({ id: idOf(entry), reason: '' })}>Xin nghỉ ca</Button>}
      </View>}
      {!own && staffId && Number(staffId) !== profile.id && entry.canRequestSwap && <Button secondary onPress={() => setSwap(entry)}>Đổi ca với đồng nghiệp</Button>}
    </Card>;
  };
  return <Scene>
    <View style={scheduleStyles.intro}>
      <Text accessibilityRole="header" style={scheduleStyles.title}>Lịch làm</Text>
      <Text style={scheduleStyles.subtitle}>Chọn ngày để xem ca đã xếp và thao tác đổi ca.</Text>
    </View>
    <View style={scheduleStyles.weekCard}>
      <Pressable accessibilityRole="button" accessibilityLabel="Tuần trước" onPress={() => newWeek(-7)} style={scheduleStyles.weekArrow}>
        <Text style={scheduleStyles.weekArrowText}>‹</Text>
      </Pressable>
      <View style={scheduleStyles.weekCopy}>
        <Text style={scheduleStyles.weekEyebrow}>{weekLabel}</Text>
        <Text style={scheduleStyles.weekRange}>{short(week)} – {short(move(week, 6))}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Tuần sau" onPress={() => newWeek(7)} style={scheduleStyles.weekArrow}>
        <Text style={scheduleStyles.weekArrowText}>›</Text>
      </Pressable>
    </View>
    <Tabs stretch tabs={[{ id: 'team', label: 'Toàn đội' }, { id: 'mine', label: 'Lịch của tôi' },
      { id: 'results', label: 'Kết quả ca' }, { id: 'swap', label: 'Đổi ca' }]} active={view} onSelect={(next) => {
      setView(next); setDayPickerOpen(next === 'team' || next === 'mine');
    }} />
    <LoadState resource={resource} />
    <ActionNotice action={action} />
    {view === 'swap' ? <>
      <View style={scheduleStyles.sectionHead}><Text style={scheduleStyles.sectionTitle}>Yêu cầu đổi ca</Text><Label>{rows(incoming.data).length} yêu cầu</Label></View>
      <Label>Yêu cầu từ đồng nghiệp cùng vai trò</Label>
      <LoadState resource={incoming} empty="Chưa có yêu cầu đổi ca." />
      {rows(incoming.data).map((entry) => <Card key={entry.requesterScheduleId ?? entry.id}>
        <View style={scheduleStyles.requestHeader}>
          <View style={scheduleStyles.personMark}><Text style={scheduleStyles.personMarkText}>{(entry.requesterName ?? entry.staffName ?? 'NV').slice(0, 1).toUpperCase()}</Text></View>
          <View style={scheduleStyles.requestCopy}><Heading>{entry.requesterName ?? entry.staffName ?? 'Yêu cầu đổi ca'}</Heading>
            <Label>{entry.shiftName} · {short(entry.workDate)}</Label></View>
          <StatusPill tone="warning">Chờ phản hồi</StatusPill>
        </View>
        {!!entry.reason && <Text style={scheduleStyles.reason}>“{entry.reason}”</Text>}
        <Row>{[true, false].map((accept) => <Button key={String(accept)} secondary={!accept} disabled={action.pending}
          onPress={() => action.run(() => api(base + '/swap/' + (entry.requesterScheduleId ?? entry.id) + '/respond', {
            method: 'PATCH', body: { accept, targetUserId: profile.id },
          }), 'Đã phản hồi yêu cầu.', () => void incoming.refresh())}>{accept ? 'Đồng ý' : 'Từ chối'}</Button>)}</Row>
      </Card>)}
    </> : view === 'results' ? <>
      <View style={scheduleStyles.sectionHead}>
        <Text style={scheduleStyles.sectionTitle}>Kết quả ca của bạn</Text>
        <Label>{completedSchedules.length} ca</Label>
      </View>
      {!resource.pending && completedSchedules.length === 0 && <View style={scheduleStyles.empty}>
        <Text style={scheduleStyles.emptyGlyph}>◷</Text>
        <Text style={scheduleStyles.emptyTitle}>Tuần này chưa có kết quả ca</Text>
        <Text style={scheduleStyles.emptyCopy}>Chọn tuần khác để xem giờ vào, giờ ra và kết quả chấm công của bạn.</Text>
      </View>}
      {completedSchedules.map((entry) => {
        const attendanceStatus = entry.attendanceStatus ?? entry.status;
        const resultLabel = entry.attendanceStatusLabel ?? attendanceText[attendanceStatus] ?? stateText[entry.status] ?? 'Chưa ghi nhận';
        const hours = entry.totalHours == null ? '—' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(entry.totalHours))} giờ`;
        return <Card key={idOf(entry)} style={scheduleStyles.resultCard}>
          <View style={scheduleStyles.resultHeader}>
            <View style={scheduleStyles.shiftCopy}>
              <Text style={scheduleStyles.shiftTitle}>{entry.shiftName} · {entry.workDate.split('-').reverse().join('/')}</Text>
              <Text style={scheduleStyles.shiftSub}>{shiftTime(entry)}</Text>
            </View>
            <StatusPill tone={attendanceStatus === 'NO_SHOW' ? 'danger' : attendanceStatus === 'LATE' || attendanceStatus === 'LEFT_EARLY' || attendanceStatus === 'MISSING_CHECKOUT' ? 'warning' : 'good'}>
              {resultLabel}
            </StatusPill>
          </View>
          <View style={scheduleStyles.resultMetrics}>
            {[
              ['Giờ vào', entry.actualCheckIn ?? entry.checkInTime],
              ['Giờ ra', attendanceStatus === 'MISSING_CHECKOUT' ? null : entry.actualCheckOut ?? entry.checkOutTime],
              ['Giờ tính công', hours],
            ].map(([label, value]) => <View key={label} style={scheduleStyles.resultMetric}>
              <Text style={scheduleStyles.resultLabel}>{label}</Text>
              <Text style={scheduleStyles.resultValue}>{label === 'Giờ tính công' ? value : value ? bookingTime(value) : '—'}</Text>
            </View>)}
          </View>
        </Card>;
      })}
    </> : <>
      <View style={scheduleStyles.dayList}>
        {dateTabs.map((entry) => {
          const count = countForDay(entry.id);
          const selected = entry.id === day;
          const expanded = selected && dayPickerOpen;
          return <View key={entry.id} style={scheduleStyles.dayAccordion}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected, expanded }} onPress={() => {
              if (selected && dayPickerOpen) setDayPickerOpen(false);
              else { setDay(entry.id); setDayPickerOpen(true); }
            }} style={[scheduleStyles.dayOption, expanded && scheduleStyles.dayOptionSelected]}>
              <View style={[scheduleStyles.dayIndex, expanded && scheduleStyles.dayIndexSelected]}>
                <Text style={[scheduleStyles.dayIndexText, expanded && scheduleStyles.dayIndexTextSelected]}>{entry.dayName}</Text>
              </View>
              <Text style={[scheduleStyles.dayOptionDate, expanded && scheduleStyles.dayOptionDateSelected]}>{short(entry.id)}</Text>
              <View style={scheduleStyles.dayOptionCount}><Text style={scheduleStyles.dayOptionCountText}>{count}</Text>
                <Text style={scheduleStyles.dayOptionCountLabel}>ca</Text></View>
              <Text style={[scheduleStyles.dayOptionChevron, expanded && scheduleStyles.dayOptionDateSelected]}>{expanded ? '⌃' : '⌄'}</Text>
            </Pressable>
            {expanded && <View style={scheduleStyles.dayAccordionBody}>
              <View style={scheduleStyles.sectionHead}>
                <Text style={scheduleStyles.sectionTitle}>{view === 'team' ? 'Ca đã xếp trong ngày' : 'Lịch ca của bạn'}</Text>
                <Label>{view === 'team' ? `${selectedRows.length} ca` : `${options.length} khung ca`}</Label>
              </View>
              {view === 'mine' && <LoadState resource={shiftList} empty="Chưa có khung ca để hiển thị." />}
              {view === 'mine' && options.map((shift, shiftIndex) => {
                const assigned = selectedRows.find((entry) => entry.shiftName === shift.name);
                return assigned ? renderShift(assigned, shiftIndex) : <Card key={shift.id ?? shift.name} style={scheduleStyles.shiftCard}>
                  <View style={scheduleStyles.shiftHeader}>
                    <View style={[scheduleStyles.shiftGlyph, scheduleStyles.shiftGlyphOwn]}><Text style={scheduleStyles.shiftGlyphText}>◷</Text></View>
                    <View style={scheduleStyles.shiftCopy}>
                      <Text style={scheduleStyles.shiftTitle}>{shift.name}</Text>
                      <Text style={scheduleStyles.shiftSub}>{shiftTime(shift)}</Text>
                    </View>
                    <StatusPill tone="neutral">{week > currentWeek ? 'Chưa đăng ký' : 'Không có ca'}</StatusPill>
                  </View>
                  {week > currentWeek && <Button secondary onPress={() => setRegistration({ date: day, name: shift.name, id: null })}>Đăng ký ca này</Button>}
                </Card>;
              })}
              {view === 'mine' && selectedRows.filter((entry) => !options.some((shift) => shift.name === entry.shiftName)).map(renderShift)}
              {view === 'team' && selectedRows.length === 0 && !resource.pending && <View style={scheduleStyles.empty}>
                <Text style={scheduleStyles.emptyGlyph}>{view === 'team' ? '◷' : '☕'}</Text>
                <Text style={scheduleStyles.emptyTitle}>Ngày này chưa có ca được xếp</Text>
                <Text style={scheduleStyles.emptyCopy}>Chọn ngày khác trong tuần để xem lịch làm.</Text>
              </View>}
              {view === 'team' && selectedRows.map(renderShift)}
            </View>}
          </View>;
        })}
      </View>
    </>}
    {registration && <Sheet title={registration.id ? 'Sửa ca đăng ký' : 'Đăng ký ca làm'} onClose={() => setRegistration(null)}>
      <Label>Ngày {short(registration.date)}</Label>
      <LoadState resource={shiftList} />
      {options.map((entry) => <Choice key={entry.id} selected={registration.name === entry.name}
        onPress={() => setRegistration({ ...registration, name: entry.name })}>{entry.name} · {shiftTime(entry)}</Choice>)}
      <ActionNotice action={action} />
      <Button disabled={!registration.name || action.pending} onPress={() => action.run(() => {
        const body = { workDate: registration.date, shiftName: registration.name };
        return registration.id ? api(base + '/register/' + registration.id + query({ staffId: profile.id }), { method: 'PUT', body })
          : api(base + '/register-week' + query({ staffId: profile.id }), { method: 'POST', body: [body] });
      }, 'Đã gửi ca để duyệt.', () => setRegistration(null))}>Lưu ca</Button>
    </Sheet>}
    {leave && <Sheet title="Xin nghỉ ca" onClose={() => setLeave(null)}>
      <Field text="Lý do xin nghỉ" value={leave.reason} onChangeText={(reason) => setLeave({ ...leave, reason })} />
      <Button disabled={action.pending || !leave.reason.trim()} onPress={() => action.run(async () => {
        try {
          return await api(base + '/leave', {
            method: 'PATCH',
            body: { registrationId: leave.id, staffId: profile.id, reason: leave.reason.trim() },
            // Leave requests also write audit/notification records. Give the
            // server enough time so the mobile client doesn't time out, leave
            // the sheet open, and let a second tap submit an already-processed request.
            timeoutMs: 60_000,
          });
        } catch (error) {
          // Reconcile the schedule in case the server committed the request
          // but its response was interrupted.
          await resource.refresh();
          throw error;
        }
      }, 'Đã gửi đơn xin nghỉ.', () => setLeave(null))}>Gửi đơn xin nghỉ</Button>
      <ActionNotice action={action} />
    </Sheet>}
    {swap && <ShiftSwap api={api} profile={profile} target={swap} mine={swappable} refresh={resource.refresh} onClose={() => setSwap(null)} />}
  </Scene>;
}

const scheduleStyles = StyleSheet.create({
  intro: { gap: 2, paddingHorizontal: 2, paddingTop: 0 },
  title: { color: '#3b281e', fontFamily: 'Georgia', fontSize: 25, lineHeight: 31 },
  subtitle: { color: '#806950', fontSize: 12, lineHeight: 17 },
  salaryMonthButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 9,
    borderRadius: 14, borderWidth: 1, borderColor: '#e9d9c4', backgroundColor: '#fffdf9' },
  salaryMonthCopy: { flex: 1, gap: 2 },
  salaryMonthText: { color: '#3b281e', fontSize: 15, fontWeight: '800' },
  salaryMonthChevron: { color: '#8a633e', fontSize: 22, lineHeight: 25, paddingHorizontal: 4 },
  salaryYearPicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  salaryYearArrow: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f4ead9' },
  salaryYearArrowText: { color: '#6c4328', fontSize: 27, lineHeight: 31 },
  salaryYearTap: { alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 10 },
  salaryYearText: { color: '#3b281e', fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  salaryYearHint: { color: '#92765a', fontSize: 10 },
  salaryMonthGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  salaryMonthOption: { width: '31%', minHeight: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 12,
    borderWidth: 1, borderColor: '#eadcc9', backgroundColor: '#fbf7f0' },
  salaryMonthOptionActive: { backgroundColor: '#c99e60', borderColor: '#c99e60' },
  salaryMonthOptionText: { color: '#6c5140', fontSize: 12, fontWeight: '700' },
  salaryMonthOptionTextActive: { color: '#38251a', fontWeight: '800' },
  weekCard: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7,
    padding: 7, backgroundColor: '#fffdf9', borderRadius: 15, borderWidth: 1, borderColor: '#e9d9c4' },
  weekArrow: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f4ead9' },
  weekArrowText: { color: '#6c4328', fontSize: 25, lineHeight: 29, fontWeight: '500' },
  weekCopy: { flex: 1, alignItems: 'center', gap: 0 },
  weekEyebrow: { color: '#9a7149', fontSize: 8, lineHeight: 11, fontWeight: '800', letterSpacing: 0.9 },
  weekRange: { color: '#3b281e', fontSize: 14, lineHeight: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sectionHead: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 2, marginTop: 0 },
  sectionTitle: { color: '#493326', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  sectionGlyph: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0e2cc' },
  sectionGlyphText: { color: '#895c32', fontSize: 20, lineHeight: 24, fontWeight: '700' },
  sectionCopy: { flex: 1, minWidth: 0, gap: 1 },
  selectedDay: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 14,
    backgroundColor: '#fffdf9', borderWidth: 1, borderColor: '#e9d9c4' },
  selectedDayDate: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  selectedDayName: { color: '#3b281e', fontSize: 14, fontWeight: '800' },
  selectedDayStamp: { color: '#92765a', fontSize: 11, fontWeight: '600' },
  selectedDayCount: { minWidth: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: '#f4ead9' },
  selectedDayCountValue: { color: '#8b5b2d', fontSize: 13, lineHeight: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  selectedDayCountLabel: { color: '#806950', fontSize: 10, lineHeight: 14, fontWeight: '600' },
  pickerChevron: { width: 20, textAlign: 'center', color: '#8a633e', fontSize: 18, lineHeight: 22 },
  dayList: { padding: 4, borderRadius: 14, backgroundColor: '#fffdf9', borderWidth: 1, borderColor: '#e9d9c4', gap: 1 },
  dayAccordion: { overflow: 'hidden', borderRadius: 10 },
  dayAccordionBody: { gap: 8, paddingHorizontal: 8, paddingTop: 7, paddingBottom: 10, backgroundColor: '#fcf8f1' },
  dayOption: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 7, borderRadius: 10 },
  dayOptionSelected: { backgroundColor: '#f4ead9' },
  dayIndex: { minWidth: 70, height: 28, paddingHorizontal: 7, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5eee4' },
  dayIndexSelected: { backgroundColor: '#c99e60' },
  dayIndexText: { color: '#765e47', fontSize: 10, lineHeight: 14, fontWeight: '800', textAlign: 'center' },
  dayIndexTextSelected: { color: '#38251a' },
  dayOptionDate: { flex: 1, color: '#493326', fontSize: 12, fontWeight: '700' },
  dayOptionDateSelected: { color: '#805128' },
  dayOptionCount: { minWidth: 44, flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  dayOptionCountText: { color: '#493326', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dayOptionCountLabel: { color: '#92765a', fontSize: 11 },
  dayOptionChevron: { width: 18, color: '#b28c5d', fontSize: 17, textAlign: 'center' },
  registerBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, borderRadius: 14,
    backgroundColor: '#f1e0c5', borderWidth: 1, borderColor: '#dfc49f' },
  registerMark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c99e60' },
  registerMarkText: { color: '#38251a', fontSize: 24, lineHeight: 29, fontWeight: '500' },
  registerCopy: { flex: 1, gap: 2 },
  registerTitle: { color: '#3b281e', fontSize: 13, lineHeight: 17, fontWeight: '800' },
  registerSubtitle: { color: '#795b3d', fontSize: 11, lineHeight: 15 },
  registerChevron: { color: '#8b5b2d', fontSize: 22, lineHeight: 25 },
  empty: { alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 18, borderRadius: 15,
    backgroundColor: '#fffdf9', borderWidth: 1, borderColor: '#eee2d1' },
  emptyGlyph: { color: '#bf9a6b', fontSize: 28, lineHeight: 34 },
  emptyTitle: { color: '#493326', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyCopy: { color: '#92765a', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  shiftCard: { padding: 11, gap: 8, borderRadius: 15 },
  resultCard: { padding: 12, gap: 11, borderRadius: 15 },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 9, borderTopWidth: 1, borderTopColor: '#eee2d1' },
  resultMetric: { flexGrow: 1, flexBasis: '30%', minWidth: 90, gap: 3 },
  resultLabel: { color: '#80664e', fontSize: 10, lineHeight: 14 },
  resultValue: { color: '#38251a', fontSize: 12, lineHeight: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  salaryStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  salaryStat: { width: '31%', minHeight: 55, padding: 9, gap: 4, borderRadius: 12, backgroundColor: '#f7efe3' },
  salaryValue: { color: '#3b281e', fontSize: 16, fontWeight: '800' },
  shiftHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shiftGlyph: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2e4cf' },
  shiftGlyphOwn: { backgroundColor: '#e8efe5' },
  shiftGlyphText: { color: '#956c40', fontSize: 21, lineHeight: 25, fontWeight: '700' },
  shiftCopy: { flex: 1, minWidth: 60, gap: 1 },
  shiftTitle: { color: '#38251a', fontSize: 14, lineHeight: 18, fontWeight: '800' },
  shiftSub: { color: '#80664e', fontSize: 11, lineHeight: 15, fontVariant: ['tabular-nums'] },
  attendanceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, paddingTop: 7, borderTopWidth: 1, borderTopColor: '#eee2d1' },
  attendanceTime: { color: '#80664e', fontSize: 11, lineHeight: 15 },
  attendanceStrong: { color: '#493326', fontWeight: '800' },
  encouragement: { color: '#36584b', fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  requestHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  personMark: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ead6b6' },
  personMarkText: { color: '#58391f', fontSize: 15, fontWeight: '800' },
  requestCopy: { flex: 1, minWidth: 85, gap: 2 },
  reason: { color: '#735943', fontSize: 13, lineHeight: 19, padding: 10, borderRadius: 12, backgroundColor: '#f8f3ea' },
});

export function StaffAttendance({ api, profile, state, action, compact = false, expandedInitially = false }) {
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState(expandedInitially);
  const list = rows(state.data?.schedules ?? state.data);
  const today = list.filter((entry) => entry.canCheckIn || entry.canCheckOut || entry.workDate === shopDate());
  const activeShiftEntry = today.find((entry) => entry.canCheckOut);
  const activeShift = Boolean(activeShiftEntry);
  const submitAttendance = async (entry) => {
    const checkingOut = Boolean(entry.canCheckOut);
    const path = base + (checkingOut ? '/check-out' : '/check-in');
    const body = { staffId: profile.id, scheduleId: idOf(entry) };
    try {
      return await api(path, { method: 'POST', body });
    } catch (error) {
      // A lost response does not mean the server rolled back the attendance write.
      // Re-read this schedule before showing a connection failure or allowing a duplicate tap.
      try {
        const latestData = await api(base + '/my-schedule/' + profile.id);
        const latest = rows(latestData?.schedules ?? latestData).find((item) => idOf(item) === idOf(entry));
        const recorded = checkingOut
          ? Boolean(latest?.actualCheckOut ?? latest?.checkOutTime)
          : Boolean(latest?.actualCheckIn ?? latest?.checkInTime ?? latest?.canCheckOut);
        if (recorded) return null;
      } catch {
        // Keep the original request error when the status read also cannot reach the server.
      }
      throw error;
    }
  };
  if (compact) return <View style={attendanceStyles.compactWrap}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)}
      style={({ pressed }) => [attendanceStyles.compactBar, pressed && attendanceStyles.compactPressed]}>
      <View style={attendanceStyles.compactMark}><Text style={attendanceStyles.compactMarkText}>✓</Text></View>
      <View style={attendanceStyles.compactCopy}>
        <Text style={attendanceStyles.compactTitle}>Chấm công</Text>
        <Text numberOfLines={1} style={attendanceStyles.compactSubtitle}>
          {state.error ? 'Không tải được lịch ca' : state.pending ? 'Đang tải ca hôm nay…' : activeShift ? 'Đã vào ca · Chúc bạn làm việc vui vẻ' : today.length ? `${today.length} ca làm hôm nay` : 'Hôm nay bạn không có ca làm'}
        </Text>
      </View>
      <Text style={attendanceStyles.compactChevron}>{expanded ? '⌃' : '⌄'}</Text>
    </Pressable>
    {expanded && <View style={attendanceStyles.compactDetails}>
      {(state.error || state.pending && state.data === null) && <LoadState resource={state} />}
      <ActionNotice action={action} />
      {!state.pending && !state.error && !today.length && <Body>Hôm nay bạn không có ca làm.</Body>}
      {!state.pending && !state.error && today.map((entry) => <Card key={idOf(entry)} style={attendanceStyles.todayShift}>
        <View style={attendanceStyles.todayShiftTop}>
          <View style={attendanceStyles.todayShiftCopy}>
            <Heading>{entry.shiftName}</Heading>
            <Label>{shiftTime(entry)}</Label>
          </View>
          <StatusPill tone={entry.canCheckOut ? 'info' : entry.canCheckIn ? 'warning' : 'good'}>
            {entry.canCheckOut ? 'Đang trong ca' : entry.canCheckIn ? 'Chưa vào ca' : 'Đã chấm công'}
          </StatusPill>
        </View>
        {!!entry.actualCheckIn && <Body>Vào ca {bookingTime(entry.actualCheckIn)}</Body>}
        {!!entry.actualCheckOut && <Body>Ra ca {bookingTime(entry.actualCheckOut)}</Body>}
        {entry.canCheckOut && <Text style={attendanceStyles.encouragement}>Chúc bạn có một ngày làm việc vui vẻ!</Text>}
        {entry.canCheckOut && <Button disabled={action.pending} onPress={() => setSelected(entry)}>Chấm công ra ca</Button>}
        {entry.canCheckIn && activeShiftEntry && idOf(activeShiftEntry) !== idOf(entry)
          ? <Label>Checkout ca {activeShiftEntry.shiftName} trước khi vào ca này.</Label>
          : entry.canCheckIn && <Button disabled={action.pending} onPress={() => setSelected(entry)}>Chấm công vào ca</Button>}
      </Card>)}
    </View>}
    {selected && <Sheet title={selected.shiftName} onClose={() => setSelected(null)}>
      <Label>{shiftTime(selected)}</Label>
      <ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() => submitAttendance(selected), selected.canCheckOut ? 'Cảm ơn bạn đã cống hiến hôm nay!' : 'Chúc bạn có một ngày làm việc vui vẻ!', () => setSelected(null))}>{selected.canCheckOut ? 'Chấm công ra ca' : 'Chấm công vào ca'}</Button>
    </Sheet>}
  </View>;
  return <Scene><Heading>Chấm công</Heading><LoadState resource={state} /><ActionNotice action={action} />
    {(state.error || state.pending && state.data === null) && <LoadState resource={state} />}
    {!state.pending && !state.error && !today.length && <Body>Hôm nay bạn không có ca làm.</Body>}
    {today
      .map((entry) => <Card key={idOf(entry)}>
        <Heading>{entry.shiftName}</Heading><Label>{shiftTime(entry)}</Label>
        {!!entry.actualCheckIn && <Body>Vào ca {bookingTime(entry.actualCheckIn)}</Body>}
        {!!entry.actualCheckOut && <Body>Ra ca {bookingTime(entry.actualCheckOut)}</Body>}
        {entry.canCheckOut && <Button onPress={() => setSelected(entry)}>Chấm công ra ca</Button>}
        {entry.canCheckIn && activeShiftEntry && idOf(activeShiftEntry) !== idOf(entry)
          ? <Label>Checkout ca {activeShiftEntry.shiftName} trước khi vào ca này.</Label>
          : entry.canCheckIn && <Button onPress={() => setSelected(entry)}>Chấm công vào ca</Button>}
      </Card>)}
    {selected && <Sheet title={selected.shiftName} onClose={() => setSelected(null)}>
      <Label>{shiftTime(selected)}</Label>
      <ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() => submitAttendance(selected), selected.canCheckOut ? 'Cảm ơn bạn đã cống hiến hôm nay!' : 'Chúc bạn có một ngày làm việc vui vẻ!', () => setSelected(null))}>{selected.canCheckOut ? 'Chấm công ra ca' : 'Chấm công vào ca'}</Button>
    </Sheet>}
  </Scene>;
}

const attendanceStyles = StyleSheet.create({
  compactWrap: { overflow: 'hidden', borderRadius: 17, borderWidth: 1, borderColor: '#e8d4b8', backgroundColor: '#fffdf9' },
  compactBar: { minHeight: 66, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactPressed: { opacity: 0.92, backgroundColor: '#fbf4e9', transform: [{ scale: 0.995 }] },
  compactMark: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2e4cf' },
  compactMarkText: { color: '#8d5e31', fontSize: 20, fontWeight: '800' },
  compactCopy: { flex: 1, gap: 2 },
  compactTitle: { color: '#3b281e', fontSize: 15, fontWeight: '800' },
  compactSubtitle: { color: '#92765a', fontSize: 11, lineHeight: 15 },
  compactChevron: { color: '#8d5e31', width: 20, textAlign: 'center', fontSize: 20, fontWeight: '700' },
  compactDetails: { gap: 8, paddingHorizontal: 11, paddingBottom: 11 },
  todayShift: { padding: 11, gap: 8, borderRadius: 14 },
  todayShiftTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  todayShiftCopy: { flex: 1, gap: 2 },
});

export function StaffSalary({ api, profile }) {
  const currentMonth = shopDate().slice(0, 7);
  const [selected, setSelected] = useState(currentMonth);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(Number(currentMonth.slice(0, 4)));
  const [pickerMonth, setPickerMonth] = useState(Number(currentMonth.slice(5, 7)));
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [yearRangeStart, setYearRangeStart] = useState(Math.floor(Number(currentMonth.slice(0, 4)) / 12) * 12);
  const load = useCallback((signal) => {
    const [year, monthValue] = selected.split('-');
    const monthEnd = new Date(Date.UTC(Number(year), Number(monthValue), 0)).toISOString().slice(0, 10);
    const firstWeek = monday(selected + '-01');
    const weeks = [];
    for (let start = firstWeek; start <= monthEnd; start = move(start, 7)) weeks.push(start);
    return api(base + '/summary/' + profile.id + query({ year, month: Number(monthValue) }), { signal })
      .then(async (summary) => {
        try {
          const weekResults = await Promise.all(weeks.map((startDate) =>
            api(base + '/my-schedule' + query({ startDate }), { signal })));
          return {
            summary,
            schedules: weekResults.flatMap((week) => rows(week?.schedules))
              .filter((entry) => entry.workDate >= selected + '-01' && entry.workDate <= monthEnd),
          };
        } catch (error) {
          if (signal?.aborted) throw error;
          return { summary, schedules: [], scheduleError: error.message };
        }
      });
  }, [api, selected, profile.id]);
  const report = useResource(load);
  const summary = report.data?.summary;
  const [year, monthValue] = selected.split('-');
  const selectedLabel = `${monthNames[Number(monthValue) - 1]} ${year}`;
  return <Scene>
    <Heading>Lương & chấm công</Heading>
    <Pressable accessibilityRole="button" accessibilityLabel={'Chọn tháng, hiện tại ' + selectedLabel}
      onPress={() => {
        setPickerYear(Number(year));
        setPickerMonth(Number(monthValue));
        setYearPickerOpen(false);
        setMonthPickerOpen(true);
      }} style={scheduleStyles.salaryMonthButton}>
      <View style={scheduleStyles.salaryMonthCopy}>
        <Label>THÁNG ĐANG XEM</Label>
        <Text style={scheduleStyles.salaryMonthText}>{selectedLabel}</Text>
      </View>
      <Text style={scheduleStyles.salaryMonthChevron}>⌄</Text>
    </Pressable>
    <LoadState resource={report} />
    {summary && <Card>
      <Label>LƯƠNG TÍNH THEO GIỜ</Label>
      <Heading>{money(summary.currentSalary)}</Heading>
      <Body>{money(summary.hourlyWage)} / giờ · {summary.totalWorkedHours ?? 0} giờ hợp lệ</Body>
      <View style={scheduleStyles.salaryStats}>
        <View style={scheduleStyles.salaryStat}><Label>Ca hợp lệ</Label><Text style={scheduleStyles.salaryValue}>{summary.completedShifts ?? 0}/{summary.totalShifts ?? 0}</Text></View>
        <View style={scheduleStyles.salaryStat}><Label>Đúng giờ</Label><Text style={scheduleStyles.salaryValue}>{summary.onTimeCount ?? 0}</Text></View>
        <View style={scheduleStyles.salaryStat}><Label>Đi trễ</Label><Text style={scheduleStyles.salaryValue}>{summary.lateCount ?? 0}</Text></View>
        <View style={scheduleStyles.salaryStat}><Label>Về sớm</Label><Text style={scheduleStyles.salaryValue}>{summary.earlyLeaveCount ?? 0}</Text></View>
        <View style={scheduleStyles.salaryStat}><Label>Thiếu checkout</Label><Text style={scheduleStyles.salaryValue}>{summary.missingCheckoutCount ?? 0}</Text></View>
        <View style={scheduleStyles.salaryStat}><Label>Vắng ca</Label><Text style={scheduleStyles.salaryValue}>{summary.noShowCount ?? 0}</Text></View>
      </View>
    </Card>}
    {summary && <>
      <View style={scheduleStyles.sectionHead}>
        <Text style={scheduleStyles.sectionTitle}>Chi tiết từng ca</Text>
        <Label>{report.data.schedules.length} ca</Label>
      </View>
      {!!report.data.scheduleError && <Body>Chưa tải được chi tiết ca làm. Hãy kiểm tra quyền xem lịch hoặc thử tải lại.</Body>}
      {!report.data.scheduleError && !report.data.schedules.length && <Body>Tháng này chưa có ca làm.</Body>}
      {report.data.schedules.map((entry) => {
        const status = entry.attendanceStatus ?? entry.status;
        const completed = Boolean(entry.actualCheckIn && entry.actualCheckOut)
          && status !== 'NO_SHOW' && status !== 'MISSING_CHECKOUT';
        const attendanceLabel = completed
          ? 'Đã hoàn thành · ' + (entry.attendanceStatusLabel ?? 'Hoàn thành ca')
          : entry.attendanceStatusLabel ?? stateText[entry.status] ?? entry.status;
        const tone = status === 'NO_SHOW' || status === 'MISSING_CHECKOUT' ? 'danger'
          : status?.startsWith('LATE_') || status?.includes('EARLY_OUT') || status?.includes('LATE_OUT') ? 'warning'
            : status === 'ON_TIME' ? 'good' : status === 'WORKING' ? 'info' : 'neutral';
        return <Card key={entry.scheduleId} style={scheduleStyles.shiftCard}>
          <View style={scheduleStyles.shiftHeader}>
            <View style={scheduleStyles.shiftCopy}>
              <Text style={scheduleStyles.shiftTitle}>{entry.shiftName} · {short(entry.workDate)}</Text>
              <Text style={scheduleStyles.shiftSub}>{shiftTime(entry)}</Text>
            </View>
            <StatusPill tone={tone}>{attendanceLabel}</StatusPill>
          </View>
          {(entry.actualCheckIn || entry.actualCheckOut) && <View style={scheduleStyles.attendanceRow}>
            {entry.actualCheckIn && <Text style={scheduleStyles.attendanceTime}>Vào {bookingTime(entry.actualCheckIn)}</Text>}
            {entry.actualCheckOut && <Text style={scheduleStyles.attendanceTime}>Ra {bookingTime(entry.actualCheckOut)}</Text>}
            {entry.attendanceStatus === 'MISSING_CHECKOUT' && <Text style={scheduleStyles.attendanceTime}>Chưa ghi nhận giờ ra</Text>}
            <Text style={scheduleStyles.attendanceStrong}>{entry.totalHours ?? 0} giờ tính công</Text>
          </View>}
        </Card>;
      })}
    </>}
    {monthPickerOpen && <Sheet title="Chọn tháng tính lương" onClose={() => setMonthPickerOpen(false)}
      footer={<Button onPress={() => {
        setSelected(`${pickerYear}-${String(pickerMonth).padStart(2, '0')}`);
        setMonthPickerOpen(false);
      }}>Xem lương tháng {pickerMonth}/{pickerYear}</Button>}>
      {!yearPickerOpen ? <>
        <View style={scheduleStyles.salaryYearPicker}>
          <Pressable accessibilityRole="button" accessibilityLabel="Năm trước" onPress={() => setPickerYear((value) => value - 1)}
            style={scheduleStyles.salaryYearArrow}><Text style={scheduleStyles.salaryYearArrowText}>‹</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Chọn năm" onPress={() => {
            setYearRangeStart(Math.floor(pickerYear / 12) * 12);
            setYearPickerOpen(true);
          }} style={scheduleStyles.salaryYearTap}>
            <Text style={scheduleStyles.salaryYearText}>{pickerYear}</Text>
            <Text style={scheduleStyles.salaryYearHint}>Chạm để chọn năm</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Năm sau" onPress={() => setPickerYear((value) => value + 1)}
            style={scheduleStyles.salaryYearArrow}><Text style={scheduleStyles.salaryYearArrowText}>›</Text></Pressable>
        </View>
        <View style={scheduleStyles.salaryMonthGrid}>
          {monthNames.map((name, index) => {
            const value = index + 1;
            const active = pickerMonth === value;
            return <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => setPickerMonth(value)} style={[scheduleStyles.salaryMonthOption, active && scheduleStyles.salaryMonthOptionActive]}>
              <Text style={[scheduleStyles.salaryMonthOptionText, active && scheduleStyles.salaryMonthOptionTextActive]}>{name}</Text>
            </Pressable>;
          })}
        </View>
      </> : <>
        <View style={scheduleStyles.salaryYearPicker}>
          <Pressable accessibilityRole="button" accessibilityLabel="12 năm trước" onPress={() => setYearRangeStart((value) => value - 12)}
            style={scheduleStyles.salaryYearArrow}><Text style={scheduleStyles.salaryYearArrowText}>‹</Text></Pressable>
          <Text style={scheduleStyles.salaryYearText}>{yearRangeStart} – {yearRangeStart + 11}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="12 năm sau" onPress={() => setYearRangeStart((value) => value + 12)}
            style={scheduleStyles.salaryYearArrow}><Text style={scheduleStyles.salaryYearArrowText}>›</Text></Pressable>
        </View>
        <View style={scheduleStyles.salaryMonthGrid}>
          {Array.from({ length: 12 }, (_, index) => yearRangeStart + index).map((value) => {
            const active = pickerYear === value;
            return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => { setPickerYear(value); setYearPickerOpen(false); }}
              style={[scheduleStyles.salaryMonthOption, active && scheduleStyles.salaryMonthOptionActive]}>
              <Text style={[scheduleStyles.salaryMonthOptionText, active && scheduleStyles.salaryMonthOptionTextActive]}>{value}</Text>
            </Pressable>;
          })}
        </View>
      </>}
    </Sheet>}
  </Scene>;
}
