import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionNotice, Body, Button, Card, Choice, DateTimeInput, Field, Heading, Label, LoadState, money,
  query, Row, rows, Scene, Sheet, shopDate, Tabs, useAction, useResource,
} from '@moon-coffee/mobile-common';

const base = '/admin/schedules';
const time = (value) => String(value ?? '').slice(0, 5);
const workerId = (entry) => entry.userId ?? entry.staffId ?? entry.id;
const scheduleId = (entry) => entry.scheduleId ?? entry.registrationId ?? entry.id;
const timeValid = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const weekdays = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'];
const dayLabel = (value) => weekdays[new Date(value + 'T00:00:00Z').getUTCDay()];
const statusLabel = { PENDING: 'Chờ duyệt', APPROVED: 'Đã xếp ca', IN_PROGRESS: 'Đang làm', COMPLETED: 'Đã hoàn thành', REJECTED: 'Từ chối' };
function daysFrom(value, days) {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
const monday = () => daysFrom(shopDate(), -((new Date(shopDate() + 'T00:00:00Z').getUTCDay() + 6) % 7));

const scheduleStyles = StyleSheet.create({
  weekCard: { gap: 13, padding: 13, borderRadius: 19, backgroundColor: '#fffdf9', borderColor: '#eadbc6' },
  weekNavigator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  weekArrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f5ecdf' },
  weekArrowText: { color: '#593b28', fontSize: 25, lineHeight: 28, fontWeight: '600' },
  weekTitleWrap: { flex: 1, alignItems: 'center', gap: 1 },
  eyebrow: { color: '#997852', fontSize: 9, lineHeight: 13, letterSpacing: 1.1, fontWeight: '900' },
  weekTitle: { color: '#39271b', fontSize: 17, lineHeight: 22, fontWeight: '900' },
  weekYear: { color: '#8a725a', fontSize: 10, lineHeight: 13, fontWeight: '700' },
  dayGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 3 },
  dayCell: { flex: 1, minWidth: 0, minHeight: 65, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, backgroundColor: '#faf5ec' },
  dayCellSelected: { backgroundColor: '#3b281e' },
  dayName: { color: '#92775c', fontSize: 8, lineHeight: 11, fontWeight: '800' },
  dayNameSelected: { color: '#dfc18e' },
  dayNumber: { color: '#39271b', fontSize: 15, lineHeight: 18, fontWeight: '900' },
  dayNumberSelected: { color: '#fff8ed' },
  dayDots: { height: 4, flexDirection: 'row', alignItems: 'center', gap: 2 },
  dayDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#bd9360' },
  dayDotSelected: { backgroundColor: '#e6c17f' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  dayHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, marginTop: 2 },
  emptyCard: { alignItems: 'center', gap: 8, padding: 22, borderStyle: 'dashed', backgroundColor: '#fffdf9' },
  emptyMark: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#f3e8d7' },
  emptyGlyph: { color: '#89623a', fontSize: 20, fontWeight: '800' },
  shiftCard: { gap: 11, padding: 12, borderRadius: 18, backgroundColor: '#fffdf9', borderColor: '#e9d9c4' },
  shiftHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#efe5d7' },
  shiftIcon: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f2e5d1' },
  shiftIconText: { color: '#8a6035', fontSize: 19, fontWeight: '800' },
  shiftTitleWrap: { flex: 1, gap: 2 },
  shiftTitle: { color: '#3b281e', fontSize: 15, lineHeight: 20, fontWeight: '900' },
  shiftHours: { color: '#806b55', fontSize: 11, lineHeight: 15, fontWeight: '600' },
  staffCount: { minWidth: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#f5ecdf' },
  staffCountText: { color: '#68492d', fontSize: 13, fontWeight: '900' },
  staffList: { gap: 8 },
  staffCard: { gap: 8, padding: 10, borderRadius: 14, backgroundColor: '#fbf6ed', borderWidth: 1, borderColor: '#f0e5d5' },
  staffIdentity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  staffAvatar: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#e7d4b8' },
  staffAvatarText: { color: '#513721', fontSize: 14, fontWeight: '900' },
  staffCopy: { flex: 1, minWidth: 0, gap: 1 },
  staffName: { color: '#38271d', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  staffRole: { color: '#8c765e', fontSize: 10, lineHeight: 13 },
  statusPill: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, fontSize: 9, lineHeight: 12, fontWeight: '800' },
  statusApproved: { color: '#216545', backgroundColor: '#e3f2e8' },
  statusPending: { color: '#805315', backgroundColor: '#fff0d5' },
  statusRejected: { color: '#923a39', backgroundColor: '#f9e5e2' },
  attendanceLine: { color: '#76614a', fontSize: 10, lineHeight: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 1 },
});

export default function ManagerSchedule({ api, profile }) {
  const [tab, setTab] = useState('week');
  const [startDate, setStartDate] = useState(monday);
  const [day, setDay] = useState(shopDate);
  const [edit, setEdit] = useState(null);
  const [reject, setReject] = useState(null);
  const [salaryStaff, setSalaryStaff] = useState(null);
  const [month, setMonth] = useState(shopDate().slice(0, 7));
  const [period, setPeriod] = useState(month);
  const has = (permission) => profile.permissions?.includes(permission);
  const canReview = has('SCHEDULE_REQUEST_APPROVE');
  const canEditAttendance = profile.permissions?.some((permission) => ['ATTENDANCE_UPDATE', 'SCHEDULE_UPDATE'].includes(permission));
  const endDate = daysFrom(startDate, 6);
  const load = useCallback(async (signal) => {
    const data = await api(tab === 'week' ? base + query({ startDate, endDate }) :
      tab === 'shifts' ? '/admin/shifts' : tab === 'requests' ? base + '/requests' : base + '/staff-list', { signal });
    return rows(data);
  }, [api, tab, startDate, endDate]);
  const view = useResource(load);
  const dayEntries = rows(view.data).filter((entry) => entry.workDate === day);
  const pendingDayCount = dayEntries.filter((entry) => entry.status === 'PENDING').length;
  const shiftGroups = Object.values(dayEntries.reduce((groups, entry) => {
    const start = time(entry.startTime ?? entry.scheduledStartTime);
    const end = time(entry.endTime ?? entry.scheduledEndTime);
    const key = [entry.shiftName, start, end].join('|');
    if (!groups[key]) groups[key] = { key, name: entry.shiftName ?? 'Ca làm', start, end, entries: [] };
    groups[key].entries.push(entry);
    return groups;
  }, {})).sort((a, b) => a.start.localeCompare(b.start));
  const action = useAction(view.refresh);
  const editOptions = useResource(useCallback(async (signal) => edit?.type === 'schedule'
    ? Promise.all([api(base + '/staff-list', { signal }), api('/admin/shifts', { signal })])
      .then(([people, shifts]) => ({ people: rows(people), shifts: rows(shifts) }))
    : null, [api, edit?.type]));
  const pay = useResource(useCallback((signal) => salaryStaff && tab === 'salary' ? api(base + '/salary/' + salaryStaff + query({
    year: period.slice(0, 4), month: Number(period.slice(5)),
  }), { signal }) : Promise.resolve(null), [api, salaryStaff, period, tab]));
  const changeWeek = (count) => {
    const next = daysFrom(startDate, count * 7);
    setStartDate(next);
    setDay(next);
  };
  const shiftEditor = (entry) => setEdit({ type: 'shift', id: entry?.id, name: entry?.name ?? '',
    startTime: time(entry?.startTime), endTime: time(entry?.endTime), maxCapacity: String(entry?.maxCapacity ?? 1) });
  const scheduleEditor = (entry) => setEdit({ type: 'schedule', id: entry && scheduleId(entry),
    shiftName: entry?.shiftName ?? '', userId: entry && workerId(entry), workDate: entry?.workDate ?? day });
  const save = () => action.run(() => {
    if (edit.type === 'shift') return api('/admin/shifts' + (edit.id ? '/' + edit.id : ''), {
      method: edit.id ? 'PUT' : 'POST', body: {
        name: edit.name.trim(), startTime: edit.startTime, endTime: edit.endTime, maxCapacity: Number(edit.maxCapacity),
      },
    });
    if (edit.type === 'attendance') return api(base + '/attendance/' + edit.id, { method: 'PUT', body: {
      checkInStr: edit.startTime || null, checkOutStr: edit.endTime || null, note: edit.note,
    } });
    return api(base + (edit.id ? '/' + edit.id : ''), { method: edit.id ? 'PUT' : 'POST', body: {
      userId: edit.userId, shiftName: edit.shiftName, workDate: edit.workDate, adminId: profile.id,
    } });
  }, 'Đã lưu thay đổi.', () => setEdit(null));
  const saveDisabled = !edit || action.pending || (edit.type === 'shift' && (!edit.name.trim() ||
    !timeValid(edit.startTime) || !timeValid(edit.endTime) || !(Number(edit.maxCapacity) > 0))) ||
    (edit.type === 'attendance' && ((edit.startTime && !timeValid(edit.startTime)) || (edit.endTime && !timeValid(edit.endTime)))) ||
    (edit.type === 'schedule' && (!edit.userId || !edit.shiftName));
  return <Scene>
    <Heading>Lịch làm & lương</Heading>
    <Tabs tabs={[{ id: 'week', label: 'Lịch làm' }, { id: 'shifts', label: 'Khuôn ca' },
      ...(canReview ? [{ id: 'requests', label: 'Chờ duyệt' }] : []),
      ...(has('SALARY_VIEW') || has('SCHEDULE_SALARY_VIEW') ? [{ id: 'salary', label: 'Bảng lương' }] : [])]}
      active={tab} onSelect={setTab} />
    <LoadState resource={view} /><ActionNotice action={action} />
    {tab === 'week' && <>
      <Card style={scheduleStyles.weekCard}>
        <View style={scheduleStyles.weekNavigator}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tuần trước" onPress={() => changeWeek(-1)} style={scheduleStyles.weekArrow}>
            <Text style={scheduleStyles.weekArrowText}>‹</Text>
          </Pressable>
          <View style={scheduleStyles.weekTitleWrap}>
            <Text style={scheduleStyles.eyebrow}>LỊCH PHÂN CA</Text>
            <Text style={scheduleStyles.weekTitle}>{startDate.slice(8)}/{startDate.slice(5, 7)} – {endDate.slice(8)}/{endDate.slice(5, 7)}</Text>
            <Text style={scheduleStyles.weekYear}>{startDate.slice(0, 4)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Tuần sau" onPress={() => changeWeek(1)} style={scheduleStyles.weekArrow}>
            <Text style={scheduleStyles.weekArrowText}>›</Text>
          </Pressable>
        </View>
        <View style={scheduleStyles.dayGrid}>{Array.from({ length: 7 }, (_, index) => {
          const date = daysFrom(startDate, index);
          const selected = date === day;
          const count = rows(view.data).filter((entry) => entry.workDate === date).length;
          return <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setDay(date)}
            style={({ pressed }) => [scheduleStyles.dayCell, selected && scheduleStyles.dayCellSelected, pressed && scheduleStyles.pressed]}>
            <Text style={[scheduleStyles.dayName, selected && scheduleStyles.dayNameSelected]}>{dayLabel(date)}</Text>
            <Text style={[scheduleStyles.dayNumber, selected && scheduleStyles.dayNumberSelected]}>{Number(date.slice(8))}</Text>
            <View style={scheduleStyles.dayDots}>{Array.from({ length: Math.min(count, 3) }, (_, dot) =>
              <View key={dot} style={[scheduleStyles.dayDot, selected && scheduleStyles.dayDotSelected]} />)}</View>
          </Pressable>;
        })}</View>
      </Card>

      <View style={scheduleStyles.dayHeading}>
        <View style={{ flex: 1, gap: 2 }}>
          <Heading>{dayLabel(day)} · {day.slice(8)}/{day.slice(5, 7)}</Heading>
          <Label>{dayEntries.length} ca đã xếp{pendingDayCount ? ` · ${pendingDayCount} chờ duyệt` : ''}</Label>
        </View>
        {has('SCHEDULE_CREATE') && <Button onPress={() => scheduleEditor(null)}>＋ Xếp ca</Button>}
      </View>

      {!view.pending && !view.error && shiftGroups.length === 0 && <Card style={scheduleStyles.emptyCard}>
        <View style={scheduleStyles.emptyMark}><Text style={scheduleStyles.emptyGlyph}>▦</Text></View>
        <Heading>Chưa có ca làm trong ngày</Heading>
        <Body>{has('SCHEDULE_CREATE') ? 'Xếp nhân viên vào ca để bắt đầu lập lịch cho ngày này.' : 'Chưa có nhân viên nào được xếp vào ngày này.'}</Body>
        {has('SCHEDULE_CREATE') && <Button secondary onPress={() => scheduleEditor(null)}>Xếp ca ngày này</Button>}
      </Card>}

      {shiftGroups.map((group) => <Card key={group.key} style={scheduleStyles.shiftCard}>
        <View style={scheduleStyles.shiftHeader}>
          <View style={scheduleStyles.shiftIcon}><Text style={scheduleStyles.shiftIconText}>◷</Text></View>
          <View style={scheduleStyles.shiftTitleWrap}>
            <Text style={scheduleStyles.shiftTitle}>{group.name}</Text>
            <Text style={scheduleStyles.shiftHours}>{group.start} – {group.end}{group.end && group.start && group.end < group.start ? ' · qua ngày' : ''}</Text>
          </View>
          <View style={scheduleStyles.staffCount}><Text style={scheduleStyles.staffCountText}>{group.entries.length}</Text></View>
        </View>
        <View style={scheduleStyles.staffList}>{group.entries.map((entry) => {
          const status = entry.status ?? 'APPROVED';
          return <View key={scheduleId(entry)} style={scheduleStyles.staffCard}>
            <View style={scheduleStyles.staffIdentity}>
              <View style={scheduleStyles.staffAvatar}><Text style={scheduleStyles.staffAvatarText}>{(entry.fullName ?? entry.staffName ?? entry.userName ?? '?').trim().slice(0, 1).toUpperCase()}</Text></View>
              <View style={scheduleStyles.staffCopy}>
                <Text numberOfLines={1} style={scheduleStyles.staffName}>{entry.fullName ?? entry.staffName ?? entry.userName}</Text>
                <Text style={scheduleStyles.staffRole}>{entry.roleName ?? entry.position ?? 'Nhân viên'}</Text>
              </View>
              <Text style={[scheduleStyles.statusPill, status === 'PENDING' ? scheduleStyles.statusPending
                : status === 'REJECTED' ? scheduleStyles.statusRejected : scheduleStyles.statusApproved]}>{statusLabel[status] ?? status}</Text>
            </View>
            {(entry.actualCheckIn || entry.checkInTime || entry.actualCheckOut || entry.checkOutTime) && <Text style={scheduleStyles.attendanceLine}>
              Vào {time(entry.actualCheckIn ?? entry.checkInTime) || '—'}  ·  Ra {time(entry.actualCheckOut ?? entry.checkOutTime) || '—'}
            </Text>}
            <View style={scheduleStyles.actions}>
              {canReview && status === 'PENDING' && <>
                <Button disabled={action.pending} onPress={() => action.run(() =>
                  api(base + '/' + scheduleId(entry) + '/status' + query({ status: 'APPROVED', adminId: profile.id }), { method: 'PATCH' }),
                'Đã duyệt lịch đăng ký.')}>Duyệt</Button>
                <Button secondary disabled={action.pending} onPress={() => action.run(() =>
                  api(base + '/' + scheduleId(entry) + '/status' + query({ status: 'REJECTED', adminId: profile.id }), { method: 'PATCH' }),
                'Đã từ chối lịch đăng ký.')}>Từ chối</Button>
              </>}
              {has('SCHEDULE_UPDATE') && <Button secondary onPress={() => scheduleEditor(entry)}>Sửa lịch</Button>}
              {canEditAttendance && <Button secondary onPress={() => setEdit({ type: 'attendance', id: scheduleId(entry),
                startTime: time(entry.checkInTime), endTime: time(entry.checkOutTime), note: entry.attendanceNote ?? '' })}>Chấm công</Button>}
              {has('SCHEDULE_DELETE') && <Button secondary onPress={() => setReject({ entry, operation: 'delete-schedule', reason: '' })}>Xóa</Button>}
            </View>
          </View>;
        })}</View>
      </Card>)}
    </>}
    {tab === 'shifts' && <>
      {has('SHIFT_CREATE') && <Button onPress={() => shiftEditor(null)}>Thêm khuôn ca</Button>}
      {rows(view.data).map((entry) => <Card key={entry.id}>
        <Heading>{entry.name}</Heading><Label>{time(entry.startTime)} – {time(entry.endTime)}
          {time(entry.endTime) < time(entry.startTime) ? ' (+1 ngày)' : ''} · {entry.maxCapacity} nhân viên</Label>
        <Row>{has('SHIFT_UPDATE') && <Button secondary onPress={() => shiftEditor(entry)}>Sửa</Button>}
          {has('SHIFT_DELETE') && <Button secondary onPress={() => setReject({ entry, operation: 'delete-shift', reason: '' })}>Xóa</Button>}</Row>
      </Card>)}
    </>}
    {tab === 'requests' && rows(view.data).map((entry) => <Card key={scheduleId(entry)}>
      <Heading>{entry.fullName ?? entry.staffName ?? 'Yêu cầu ca làm'}</Heading>
      <Body>{entry.shiftName} · {entry.workDate} · {entry.reason}</Body>
      <Row><Button disabled={action.pending} onPress={() => action.run(() =>
        api(base + '/requests/' + scheduleId(entry) + '/approve' + query({ requestType: entry.requestType, adminId: profile.id }), { method: 'PUT' }), 'Đã duyệt yêu cầu.')}>Duyệt</Button>
        <Button secondary disabled={action.pending} onPress={() => setReject({ entry, operation: 'reject-request', reason: '' })}>Từ chối</Button></Row>
    </Card>)}
    {tab === 'salary' && <>
      <DateTimeInput label="Tháng lương" mode="month" value={month} onChange={setMonth} />
      <Button secondary disabled={!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)} onPress={() => setPeriod(month)}>Xem tháng</Button>
      {rows(view.data).map((entry) => <Choice key={workerId(entry)} selected={salaryStaff === workerId(entry)}
        onPress={() => setSalaryStaff(workerId(entry))}>{entry.fullName ?? entry.name}</Choice>)}
      {salaryStaff && <LoadState resource={pay} />}
      {pay.data && <Card><Heading>{money(pay.data.totalSalary ?? pay.data.estimatedSalary)}</Heading><Label>{pay.data.totalHours ?? pay.data.totalWorkingHours ?? 0} giờ</Label></Card>}
    </>}
    {edit && <Sheet title={edit.type === 'shift' ? 'Khuôn ca' : edit.type === 'attendance' ? 'Chấm công' : 'Xếp ca'} onClose={() => setEdit(null)}>
      {edit.type === 'schedule' ? <>
        <LoadState resource={editOptions} />
        <Label>{edit.workDate}</Label>
        {editOptions.data?.people.map((entry) => <Choice key={workerId(entry)} selected={edit.userId === workerId(entry)}
          onPress={() => setEdit({ ...edit, userId: workerId(entry) })}>{entry.fullName ?? entry.name}</Choice>)}
        {editOptions.data?.shifts.map((entry) => <Choice key={entry.id} selected={edit.shiftName === entry.name}
          onPress={() => setEdit({ ...edit, shiftName: entry.name })}>{entry.name}</Choice>)}
      </> : <>
        {edit.type === 'shift' && <><Field text="Tên ca" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <Field text="Số người tối đa" value={edit.maxCapacity} keyboardType="number-pad" onChangeText={(maxCapacity) => {
            if (/^\d{0,4}$/.test(maxCapacity)) setEdit({ ...edit, maxCapacity });
          }} /></>}
        <DateTimeInput label="Giờ vào" mode="time" value={edit.startTime} onChange={(startTime) => setEdit({ ...edit, startTime })}
          allowEmpty={edit.type === 'attendance'} />
        <DateTimeInput label="Giờ ra" mode="time" value={edit.endTime} onChange={(endTime) => setEdit({ ...edit, endTime })}
          allowEmpty={edit.type === 'attendance'} />
        {edit.type === 'attendance' && <Field text="Ghi chú" value={edit.note} onChangeText={(note) => setEdit({ ...edit, note })} />}
      </>}
      <ActionNotice action={action} /><Button disabled={saveDisabled} onPress={save}>Lưu thay đổi</Button>
    </Sheet>}
    {reject && <Sheet title={reject.operation === 'reject-request' ? 'Từ chối yêu cầu' : 'Xác nhận xóa ca'} onClose={() => setReject(null)}>
      {reject.operation === 'reject-request' && <Field text="Lý do từ chối" value={reject.reason} onChangeText={(reason) => setReject({ ...reject, reason })} />}
      <ActionNotice action={action} />
      <Button disabled={action.pending || (reject.operation === 'reject-request' && !reject.reason.trim())} onPress={() => action.run(() => {
        const id = scheduleId(reject.entry);
        if (reject.operation === 'reject-request') return api(base + '/requests/' + id + '/reject' +
          query({ reason: reject.reason.trim(), adminId: profile.id }), { method: 'PUT' });
        return api((reject.operation === 'delete-shift' ? '/admin/shifts/' : base + '/') + id, { method: 'DELETE' });
      }, 'Đã xử lý yêu cầu.', () => setReject(null))}>Xác nhận</Button>
    </Sheet>}
  </Scene>;
}
