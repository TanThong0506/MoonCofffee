import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Body, Card, colors, Label, Sheet } from '@moon-coffee/mobile-common';
import { useCustomerReducedMotion } from './CustomerPresentation';

const bellSound = require('./assets/order-bell.wav');

export function useOrderAlerts() {
  const [alerts, setAlerts] = useState([]);
  const sequence = useRef(0);
  const add = useCallback((message) => {
    if (!message?.trim()) return;
    const at = Date.now();
    const id = ++sequence.current;
    setAlerts((previous) => {
      if (previous[0]?.message === message && at - previous[0].at < 2000) return previous;
      return [{ id, message, at, unread: true }, ...previous].slice(0, 20);
    });
  }, []);
  const markRead = useCallback(() => setAlerts((previous) =>
    previous.some((entry) => entry.unread) ? previous.map((entry) => ({ ...entry, unread: false })) : previous), []);
  return { alerts, add, markRead };
}

export default function OrderBell({ title, feed }) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useCustomerReducedMotion();
  const motion = useRef(new Animated.Value(0)).current;
  const unread = feed.alerts.filter((entry) => entry.unread).length;
  const latest = feed.alerts[0]?.unread ? feed.alerts[0].id : null;
  const player = useAudioPlayer(bellSound);
  const { isLoaded } = useAudioPlayerStatus(player);
  const played = useRef(null);
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);
  useEffect(() => {
    if (latest == null || !isLoaded || played.current === latest) return;
    played.current = latest;
    if (AppState.currentState !== 'active') return;

    let active = true;
    const ring = async () => {
      try {
        await player.seekTo(0);
        if (active && AppState.currentState === 'active') player.play();
      } catch {
        // Keep the visual alert when audio is interrupted.
      }
    };
    void ring();
    return () => { active = false; };
  }, [isLoaded, latest, player]);
  useEffect(() => {
    if (latest == null || reducedMotion) return;
    motion.setValue(0);
    const animation = Animated.sequence([-1, 1, -0.65, 0.45, 0].map((toValue) =>
      Animated.timing(motion, { toValue, duration: 85, useNativeDriver: Platform.OS !== 'web' })));
    animation.start();
    return () => { animation.stop(); motion.setValue(0); };
  }, [latest, motion, reducedMotion]);

  const close = () => { feed.markRead(); setOpen(false); };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? `${title}, ${unread} tin mới` : title}
      accessibilityState={{ expanded: open }} onPress={() => { feed.markRead(); setOpen(true); }}
      style={({ pressed }) => [s.bell, pressed && s.pressed]}>
      <Animated.View style={[s.glyph, { transform: [{ rotate: motion.interpolate({
        inputRange: [-1, 1], outputRange: ['-17deg', '17deg'],
      }) }] }]}>
        <View style={s.dome} /><View style={s.base} /><View style={s.dot} />
      </Animated.View>
      {unread > 0 && <Text style={s.badge}>{unread}</Text>}
    </Pressable>
    {open && <Sheet title={title} onClose={close}>
      {feed.alerts.length === 0 && <Body>Chưa có thông báo mới.</Body>}
      {feed.alerts.map((entry) => <Card key={entry.id}>
        <Body>{entry.message}</Body>
        <Label>{new Date(entry.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</Label>
      </Card>)}
    </Sheet>}
  </>;
}

const s = StyleSheet.create({
  bell: { position: 'relative', width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  glyph: { alignItems: 'center', justifyContent: 'center' },
  dome: { width: 13, height: 13, borderWidth: 1.7, borderBottomWidth: 0,
    borderColor: colors.ink, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  base: { width: 17, height: 1.7, borderRadius: 1, backgroundColor: colors.ink },
  dot: { width: 4, height: 2, borderRadius: 1, marginTop: 2, backgroundColor: colors.ink },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 19, height: 19, lineHeight: 19,
    borderRadius: 10, overflow: 'hidden', paddingHorizontal: 4, color: colors.surface, textAlign: 'center',
    backgroundColor: colors.accent, fontSize: 11, fontWeight: '800' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
