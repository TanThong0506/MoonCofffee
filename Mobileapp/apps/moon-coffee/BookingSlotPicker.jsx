import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Choice, colors, Heading, Label, Notice, Row, Scene, Sheet, shopDate } from '@moon-coffee/mobile-common';
import { serif } from './CustomerPresentation';

const weekdayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
const minutes = ['00', '15', '30', '45'];
const toMonth = (value) => value.slice(0, 7);
const readable = (value) => value.split('-').reverse().join('/');
function monthGrid(month) {
  const start = new Date(month + '-01T00:00:00Z');
  const lead = (start.getUTCDay() + 6) % 7;
  const next = new Date(start);
  next.setUTCMonth(start.getUTCMonth() + 1, 0);
  return Array.from({ length: lead + next.getUTCDate() }, (_, index) => {
    const day = index - lead + 1;
    return day > 0 ? month + '-' + String(day).padStart(2, '0') : null;
  });
}

export default function BookingSlotPicker({ date, time, error, onChange }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(toMonth(date));
  const [day, setDay] = useState(date);
  const [hour, setHour] = useState(time?.slice(0, 2) || null);
  const [minute, setMinute] = useState(time?.slice(3, 5) || '00');
  const currentDate = shopDate();
  const chooseMonth = (step) => {
    const next = new Date(month + '-01T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth() + step);
    setMonth(next.toISOString().slice(0, 7));
  };
  const monthLabel = month.split('-').reverse().join('/');
  const selected = hour ? `${hour}:${minute}` : null;
  const clockIsPast = selected && new Date(day + 'T' + selected + ':00+07:00').getTime() <= Date.now();
  const canSelect = selected && !clockIsPast;
  return <>
    <Pressable accessibilityRole="button" onPress={() => {
      setMonth(toMonth(date));
      setDay(date);
      setHour(time?.slice(0, 2) || null);
      setMinute(time?.slice(3, 5) || '00');
      setOpen(true);
    }} style={({ pressed }) => [styles.current, error && styles.invalid, pressed && styles.pressed]}>
      <Text style={styles.currentLabel}>Giờ đến</Text>
      <Text style={styles.currentTime}>{time || 'Chọn giờ'}</Text>
      <Text style={styles.currentLabel}>{readable(date)}</Text>
    </Pressable>
    <Notice>{error}</Notice>
    {open && <Sheet title="Chọn khung giờ" onClose={() => setOpen(false)} footer={<Button disabled={!canSelect} onPress={() => {
      if (new Date(day + 'T' + selected + ':00+07:00').getTime() <= Date.now()) return;
      onChange(day, selected);
      setOpen(false);
    }}>{canSelect ? readable(day) + ' · ' + selected : 'Chọn giờ này'}</Button>}>
      <Scene key={month}>
        <Row><Button secondary disabled={month <= toMonth(currentDate)} onPress={() => chooseMonth(-1)}>‹</Button>
          <Heading>Tháng {monthLabel}</Heading><Button secondary onPress={() => chooseMonth(1)}>›</Button></Row>
        <View style={styles.grid}>{weekdayLabels.map((label) => <View key={label} style={styles.cell}>
          <Text style={styles.weekday}>{label}</Text>
        </View>)}</View>
        <View style={styles.grid}>{monthGrid(month).map((value, index) => value ? (
          <Pressable key={value} accessibilityRole="button" accessibilityLabel={readable(value)}
            accessibilityState={{ selected: value === day, disabled: value < currentDate }} disabled={value < currentDate}
            style={[styles.cell, value === day && styles.selected]} onPress={() => setDay(value)}>
            <Text style={[styles.day, value === day && styles.selectedText, value < currentDate && styles.disabled]}>{Number(value.slice(8))}</Text>
          </Pressable>
        ) : <View key={index} style={styles.cell} />)}</View>
      </Scene>
      <Label>Giờ đến · 24/24</Label>
      <View style={styles.times}>{hours.map((value) => <Pressable key={value} accessibilityRole="button"
        accessibilityLabel={value + ' giờ'} accessibilityState={{ selected: hour === value }} onPress={() => setHour(value)}
        style={[styles.hour, hour === value && styles.selected]}>
        <Text style={[styles.day, hour === value && styles.selectedText]}>{value}</Text>
      </Pressable>)}</View>
      {hour && <Row>{minutes.map((value) => <Choice key={value} selected={minute === value} onPress={() => setMinute(value)}>{value} phút</Choice>)}</Row>}
      {clockIsPast && <Notice>Giờ này đã qua. Vui lòng chọn giờ khác.</Notice>}
    </Sheet>}
  </>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: colors.ink },
  weekday: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  day: { color: colors.ink, fontWeight: '700' },
  selectedText: { color: colors.surface },
  disabled: { color: '#a7988b' },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  hour: { flexBasis: '15%', flexGrow: 1, minHeight: 44, borderRadius: 12, backgroundColor: '#f1e4d0',
    alignItems: 'center', justifyContent: 'center' },
  current: { padding: 16, gap: 2, borderRadius: 19, backgroundColor: '#f1e4d0', borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  invalid: { borderColor: colors.danger },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  currentLabel: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  currentTime: { fontFamily: serif, fontSize: 33, color: colors.ink },
});
