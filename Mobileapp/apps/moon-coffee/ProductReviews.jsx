import { useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Card, CoffeeImage, bookingTime, colors } from '@moon-coffee/mobile-common';
import { Title, useCustomerReducedMotion } from './CustomerPresentation';

const filters = [0, 5, 4, 3, 2, 1];

export default function ProductReviews({ product }) {
  const [expanded, setExpanded] = useState(false);
  const [star, setStar] = useState(0);
  const reduced = useCustomerReducedMotion();
  const feedback = product.feedbacks ?? [];
  const total = product.totalReviews ?? feedback.length;
  const visible = expanded ? feedback.filter((entry) => !star || Number(entry.rating) === star) : feedback.slice(0, 5);
  const toggle = () => {
    if (!reduced && Platform.OS !== 'web') LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
    setStar(0);
  };
  return <View style={styles.section}>
    <View style={styles.header}>
      <View style={styles.copy}>
        <Title small>Đánh giá</Title>
        {total > 0 && <Text style={styles.summary}>★ {Number(product.averageRating ?? 0).toFixed(1)} · {total} lượt</Text>}
      </View>
      {feedback.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        onPress={toggle} style={styles.filter}>
        <Text style={styles.filterLabel}>{expanded ? 'Thu gọn' : feedback.length > 5 ? 'Xem tất cả' : 'Lọc theo sao'}</Text>
      </Pressable>}
    </View>
    {expanded && <View style={styles.filters}>{filters.map((value) => <Pressable key={value} accessibilityRole="button"
      accessibilityState={{ selected: value === star }} onPress={() => setStar(value)} style={[styles.filter, value === star && styles.active]}>
      <Text style={[styles.filterLabel, value === star && styles.activeLabel]}>{value ? value + ' ★' : 'Tất cả'}</Text>
    </Pressable>)}</View>}
    {!visible.length && <Body>{expanded ? 'Chưa có đánh giá theo bộ lọc này.' : 'Món này chưa có đánh giá.'}</Body>}
    {visible.map((entry, index) => <Card key={entry.id ?? index}>
      <View style={styles.header}>
        <Text style={[styles.copy, styles.name]}>{entry.customerName || 'Khách hàng ẩn danh'}</Text>
        <Text accessibilityLabel={entry.rating + ' sao'} style={styles.score}>
          {'★'.repeat(Math.min(5, Math.max(0, Number(entry.rating) || 0)))}
        </Text>
      </View>
      {!!entry.createdAt && <Text style={styles.date}>{bookingTime(entry.createdAt)}</Text>}
      {!!entry.content && <Body>{entry.content}</Body>}
      {!!entry.imageUrl && <CoffeeImage uri={entry.imageUrl} style={styles.photo} />}
    </Card>)}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 11, paddingTop: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  copy: { flex: 1 },
  summary: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  filter: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  active: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterLabel: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  activeLabel: { color: colors.surface },
  name: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  score: { color: '#95602f', fontSize: 14 },
  date: { color: colors.muted, fontSize: 12 },
  photo: { width: 110, maxWidth: '100%', height: 90, borderRadius: 12 },
});
