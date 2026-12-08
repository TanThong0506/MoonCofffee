import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import { StyleSheet, View } from 'react-native';

export function makeQr(value) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  return qr;
}

export default function QrCode({ value, label }) {
  const matrix = useMemo(() => {
    const qr = makeQr(value);
    return Array.from({ length: qr.getModuleCount() }, (_, row) => {
      const runs = [];
      for (let column = 0; column < qr.getModuleCount(); column++) {
        const dark = qr.isDark(row, column);
        const previous = runs.at(-1);
        if (previous?.dark === dark) previous.width++;
        else runs.push({ dark, width: 1 });
      }
      return runs;
    });
  }, [value]);
  return <View accessibilityRole="image" accessibilityLabel={label} style={styles.code}>
    {matrix.map((runs, row) => <View key={row} style={styles.row}>
      {runs.map(({ dark, width }, index) => <View key={index} style={{ flex: width, backgroundColor: dark ? '#181311' : '#fff' }} />)}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  code: { width: 216, height: 216, padding: 15, backgroundColor: '#fff', alignSelf: 'center' },
  row: { flex: 1, flexDirection: 'row' },
});
