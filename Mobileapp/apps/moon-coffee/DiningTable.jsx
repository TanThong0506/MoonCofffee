import { StyleSheet, View } from 'react-native';

const chairs = [
  { x: 27, y: 1, angle: '0deg' },
  { x: 56, y: 30, angle: '90deg' },
  { x: 27, y: 59, angle: '180deg' },
  { x: -2, y: 30, angle: '270deg' },
];

export default function DiningTable({ size = 68, selected = false }) {
  const scale = size / 72;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.plan, { width: size, height: size }]}>
    {chairs.map(({ x, y, angle }) => <View key={angle} style={[styles.chair, {
      left: x * scale, top: y * scale, width: 18 * scale, height: 12 * scale,
      borderWidth: Math.max(0.65, scale), borderRadius: 5 * scale, transform: [{ rotate: angle }],
    }]}>
      <View style={[styles.backrest, { height: 3 * scale }]} />
    </View>)}
    <View style={[styles.top, selected && styles.selectedTop, {
      width: 40 * scale, height: 40 * scale, borderWidth: Math.max(0.75, 2 * scale),
    }]}>
      <View style={[styles.inset, { borderWidth: Math.max(0.55, scale) }]} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  plan: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chair: { position: 'absolute', overflow: 'hidden', borderColor: '#9d724a', backgroundColor: '#dfbe95' },
  backrest: { backgroundColor: '#b3875b' },
  top: { borderRadius: 999, borderColor: '#805434', backgroundColor: '#ad774c', padding: '4%' },
  selectedTop: { borderColor: '#623e25', backgroundColor: '#945e38' },
  inset: { flex: 1, borderRadius: 999, borderColor: '#e0b388' },
});
