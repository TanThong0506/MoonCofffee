import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, colors, Label } from './ui.jsx';
import { shopDate } from './orders.js';

const pad = (value) => String(value).padStart(2, '0');
const dateParts = (value) => String(value ?? '').slice(0, 10).split('-').map(Number);
const timeParts = (value) => String(value ?? '').slice(0, 5).split(':').map(Number);
const monthShift = (month, amount) => {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + amount, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
};

function initialDraft(value, mode) {
  const currentDate = shopDate();
  const currentTime = `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
  const [year, month, day] = dateParts(value || currentDate);
  const timeValue = mode === 'time' ? value : String(value ?? '').slice(11, 16);
  const [hour, minute] = timeParts(timeValue);
  return {
    date: `${year}-${pad(month)}-${pad(Number.isFinite(day) ? day : 1)}`,
    month: mode === 'month' ? String(value || currentDate).slice(0, 7) : `${year}-${pad(month)}`,
    hour: timeValue && Number.isFinite(hour) ? hour : Number(currentTime.slice(0, 2)),
    minute: timeValue && Number.isFinite(minute) ? minute : Number(currentTime.slice(3, 5)),
  };
}

function formatValue(value, mode) {
  if (!value) return '';
  if (mode === 'month') {
    const [year, month] = value.split('-').map(Number);
    return `Tháng ${month} · ${year}`;
  }
  if (mode === 'time') return value.slice(0, 5);
  const [year, month, day] = value.slice(0, 10).split('-');
  const date = `${day}/${month}/${year}`;
  return mode === 'date' ? date : `${date} · ${value.slice(11, 16)}`;
}

export default function DateTimeInput({ label, value, onChange, mode = 'date', minDate, allowEmpty = false }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => initialDraft(value, mode));
  const displayedMonth = mode === 'month' ? draft.month : draft.date.slice(0, 7);
  const days = useMemo(() => {
    const [year, month] = displayedMonth.split('-').map(Number);
    const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return [...Array(firstWeekday).fill(null), ...Array.from({ length: count }, (_, index) =>
      `${year}-${pad(month)}-${pad(index + 1)}`)];
  }, [displayedMonth]);
  const openPicker = () => { setDraft(initialDraft(value, mode)); setOpen(true); };
  const commit = () => {
    if (mode === 'month') onChange(draft.month);
    else if (mode === 'date') onChange(draft.date);
    else if (mode === 'time') onChange(`${pad(draft.hour)}:${pad(draft.minute)}`);
    else onChange(`${draft.date} ${pad(draft.hour)}:${pad(draft.minute)}`);
    setOpen(false);
  };
  const title = mode === 'month' ? displayedMonth : new Date(displayedMonth + '-01T00:00:00Z')
    .toLocaleDateString('vi-VN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return <View style={s.group}>
    <Label>{label}</Label>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={openPicker} style={s.field}>
      <Text style={[s.fieldValue, !value && s.placeholder]}>{formatValue(value, mode) || 'Chọn ' + label.toLowerCase()}</Text>
      <Text style={s.fieldIcon}>{mode === 'time' ? '◷' : mode === 'month' ? '▦' : '▣'}</Text>
    </Pressable>
    {open && <View style={s.picker}>
      {mode === 'month' ? <>
        <View style={s.monthHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Năm trước" onPress={() => setDraft({ ...draft, month: monthShift(draft.month, -12) })} style={s.arrow}><Text style={s.arrowText}>‹</Text></Pressable>
          <Text style={s.monthTitle}>{displayedMonth.slice(0, 4)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Năm sau" onPress={() => setDraft({ ...draft, month: monthShift(draft.month, 12) })} style={s.arrow}><Text style={s.arrowText}>›</Text></Pressable>
        </View>
        <View style={s.monthGrid}>{Array.from({ length: 12 }, (_, index) => {
          const month = `${displayedMonth.slice(0, 4)}-${pad(index + 1)}`;
          const selected = month === draft.month;
          return <Pressable key={month} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setDraft({ ...draft, month })}
            style={[s.monthChoice, selected && s.selected]}><Text style={[s.choiceText, selected && s.selectedText]}>
              {new Date(month + '-01T00:00:00Z').toLocaleDateString('vi-VN', { month: 'short', timeZone: 'UTC' })}
            </Text></Pressable>;
        })}</View>
      </> : mode !== 'time' && <>
        <View style={s.monthHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tháng trước" onPress={() => {
            const month = monthShift(displayedMonth, -1);
            const [year, number] = month.split('-').map(Number);
            const date = `${month}-${pad(Math.min(Number(draft.date.slice(8, 10)), new Date(Date.UTC(year, number, 0)).getUTCDate()))}`;
            setDraft({ ...draft, month, date });
          }} style={s.arrow}><Text style={s.arrowText}>‹</Text></Pressable>
          <Text style={s.monthTitle}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Tháng sau" onPress={() => {
            const month = monthShift(displayedMonth, 1);
            const [year, number] = month.split('-').map(Number);
            const date = `${month}-${pad(Math.min(Number(draft.date.slice(8, 10)), new Date(Date.UTC(year, number, 0)).getUTCDate()))}`;
            setDraft({ ...draft, month, date });
          }} style={s.arrow}><Text style={s.arrowText}>›</Text></Pressable>
        </View>
        <View style={s.calendarGrid}>{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) =>
          <Text key={day} style={s.weekday}>{day}</Text>)}
          {days.map((date, index) => {
            const disabled = !date || (minDate && date < minDate);
            const selected = date === draft.date;
            return <Pressable key={date ?? 'empty-' + index} disabled={disabled} onPress={() => setDraft({ ...draft, date })}
              style={[s.day, selected && s.selected, disabled && s.disabled]}>
              <Text style={[s.choiceText, selected && s.selectedText, disabled && s.disabledText]}>{date ? Number(date.slice(8)) : ''}</Text>
            </Pressable>;
          })}
        </View>
      </>}
      {['time', 'datetime'].includes(mode) && <>
        <Label>Giờ · phút</Label>
        <View style={s.hourGrid}>{Array.from({ length: 24 }, (_, hour) => {
          const selected = hour === draft.hour;
          return <Pressable key={hour} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setDraft({ ...draft, hour })}
            style={[s.hourChoice, selected && s.selected]}><Text style={[s.choiceText, selected && s.selectedText]}>{pad(hour)}</Text></Pressable>;
        })}</View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.minuteRow}>
          {Array.from({ length: 60 }, (_, minute) => {
            const selected = minute === draft.minute;
            return <Pressable key={minute} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setDraft({ ...draft, minute })}
              style={[s.minuteChoice, selected && s.selected]}><Text style={[s.choiceText, selected && s.selectedText]}>{pad(minute)}</Text></Pressable>;
          })}
        </ScrollView>
      </>}
      <View style={s.actions}>
        {allowEmpty && value ? <Button secondary onPress={() => { onChange(''); setOpen(false); }}>
          {mode === 'time' ? 'Xóa giờ' : 'Xóa ngày'}
        </Button> : <Button secondary onPress={() => setOpen(false)}>Hủy</Button>}
        <Button onPress={commit}>Chọn</Button>
      </View>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  group: { gap: 5 },
  field: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    paddingHorizontal: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fffdf9' },
  fieldValue: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' },
  placeholder: { color: colors.muted, fontWeight: '400' },
  fieldIcon: { color: colors.accent, fontSize: 20, fontWeight: '800' },
  picker: { gap: 10, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: '#f8f0e4' },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthTitle: { flex: 1, textAlign: 'center', color: colors.ink, fontSize: 15, fontWeight: '800', textTransform: 'capitalize' },
  arrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#fffdf9' },
  arrowText: { color: colors.accent, fontSize: 23, lineHeight: 27, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' },
  weekday: { width: '14.285%', paddingVertical: 6, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '800' },
  day: { width: '14.285%', minHeight: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: '#c99e60' },
  disabled: { opacity: 0.3 },
  disabledText: { color: colors.muted },
  choiceText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  selectedText: { color: '#2f2018', fontWeight: '900' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  monthChoice: { width: '23%', minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#fffdf9' },
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  hourChoice: { width: '15%', minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#fffdf9' },
  minuteRow: { gap: 6, paddingVertical: 2 },
  minuteChoice: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#fffdf9' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
});
