import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Choice, colors, Heading, Label, Notice, Row, Scene, Sheet } from './ui.jsx';
import { shopDate } from './orders.js';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
const minutes = ['00', '15', '30', '45'];
const readable = (value) => value.split('-').reverse().join('/');
const monthOf = (value) => value.slice(0, 7);
function monthGrid(month) {
  const first = new Date(month + '-01T00:00:00Z');
  const lead = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(first.getUTCMonth() + 1, 0);
  return Array.from({ length: lead + last.getUTCDate() }, (_, index) => {
    const day = index - lead + 1;
    return day > 0 ? `${month}-${String(day).padStart(2, '0')}` : null;
  });
}

export default function BookingSlotPicker({ date, time, error, onChange }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(date));
  const [day, setDay] = useState(date);
  const [hour, setHour] = useState(time?.slice(0, 2) || null);
  const [minute, setMinute] = useState(time?.slice(3, 5) || '00');
  const today = shopDate();
  const chooseMonth = (step) => {
    const next = new Date(month + '-01T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth() + step);
    setMonth(next.toISOString().slice(0, 7));
  };
  const chosenTime = hour ? `${hour}:${minute}` : null;
  const past = chosenTime && new Date(`${day}T${chosenTime}:00+07:00`).getTime() <= Date.now();
  const valid = chosenTime && !past;
  return <>
    <Pressable accessibilityRole="button" onPress={() => {
      setMonth(monthOf(date)); setDay(date); setHour(time?.slice(0, 2) || null);
      setMinute(time?.slice(3, 5) || '00'); setOpen(true);
    }} style={({ pressed }) => [s.current, error && s.invalid, pressed && s.pressed]}>
      <Text style={s.label}>Ngày và giờ hẹn</Text>
      <Text style={s.value}>{time ? `${readable(date)} · ${time}` : 'Chọn khung giờ'}</Text>
      {!!error && <Text style={s.error}>{error}</Text>}
    </Pressable>
    {open && <Sheet title="Chọn ngày và khung giờ" onClose={() => setOpen(false)} footer={
      <Button disabled={!valid} onPress={() => {
        if (!valid) return;
        onChange(day, chosenTime); setOpen(false);
      }}>{valid ? `Chọn ${readable(day)} · ${chosenTime}` : 'Chọn giờ đến'}</Button>
    }>
      <Scene key={month}>
        <Row><Button secondary disabled={month <= monthOf(today)} onPress={() => chooseMonth(-1)}>‹</Button>
          <Heading>Tháng {month.split('-').reverse().join('/')}</Heading>
          <Button secondary onPress={() => chooseMonth(1)}>›</Button></Row>
        <View style={s.grid}>{weekdays.map((label) => <View key={label} style={s.cell}><Text style={s.weekday}>{label}</Text></View>)}</View>
        <View style={s.grid}>{monthGrid(month).map((value, index) => value ? (
          <Pressable key={value} accessibilityRole="button" accessibilityLabel={readable(value)}
            accessibilityState={{ selected: value === day, disabled: value < today }} disabled={value < today}
            style={[s.cell, value === day && s.selected]} onPress={() => setDay(value)}>
            <Text style={[s.day, value === day && s.selectedText, value < today && s.disabled]}>{Number(value.slice(8))}</Text>
          </Pressable>
        ) : <View key={index} style={s.cell} />)}</View>
      </Scene>
      <Label>Giờ đến · 24/24</Label>
      <View style={s.times}>{hours.map((value) => <Pressable key={value} accessibilityRole="button"
        accessibilityLabel={`${value} giờ`} accessibilityState={{ selected: hour === value }} onPress={() => setHour(value)}
        style={[s.hour, hour === value && s.selected]}>
        <Text style={[s.day, hour === value && s.selectedText]}>{value}</Text>
      </Pressable>)}</View>
      {hour && <Row>{minutes.map((value) => <Choice key={value} selected={minute === value} onPress={() => setMinute(value)}>{value} phút</Choice>)}</Row>}
      {past && <Notice>Khung giờ này đã qua. Vui lòng chọn giờ khác.</Notice>}
    </Sheet>}
  </>;
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: colors.ink }, weekday: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  day: { color: colors.ink, fontWeight: '700' }, selectedText: { color: colors.surface }, disabled: { color: '#a7988b' },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  hour: { flexBasis: '15%', flexGrow: 1, minHeight: 42, borderRadius: 12, backgroundColor: '#f1e4d0', alignItems: 'center', justifyContent: 'center' },
  current: { padding: 14, gap: 4, borderRadius: 15, backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  invalid: { borderColor: colors.danger }, pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] }, label: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 17, fontWeight: '800' }, error: { color: colors.danger, fontSize: 12 },
});
