import { useEffect, useRef, useState } from 'react';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Animated, Easing, Linking, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Button, Notice, tableFromQr } from '@moon-coffee/mobile-common';
import { Title, useCustomerReducedMotion } from './CustomerPresentation';

export default function TableScanner({ onRead }) {
  const { width } = useWindowDimensions();
  const scanSize = Math.min(192, Math.round(width * 0.46));
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState('');
  const [cameraError, setCameraError] = useState(false);
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);
  const accepted = useRef(false);
  const camera = Platform.OS !== 'web' && permission?.granted && !cameraError;

  const accept = (table) => {
    if (accepted.current) return;
    accepted.current = true;
    onRead(table);
  };
  const pick = async () => {
    if (busy.current || accepted.current) return;
    busy.current = true;
    setPicking(true);
    setError('');
    let asset;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], selectionLimit: 1, quality: 1 });
      if (result.canceled) return;
      asset = result.assets?.[0];
      if (!asset?.uri) { setError('Ảnh đã chọn không đọc được. Vui lòng chọn lại.'); return; }
      const codes = await scanFromURLAsync(asset.uri, ['qr']);
      const tables = [...new Set(codes.map(({ data }) => tableFromQr(data)).filter(Boolean))];
      if (tables.length === 1) accept(tables[0]);
      else if (tables.length > 1) setError('Ảnh có mã của nhiều bàn. Vui lòng chọn ảnh chỉ có mã của bàn bạn ngồi.');
      else setError(codes.length ? 'Mã trong ảnh không dẫn đến bàn của MOON COFFEE.' : 'Không tìm thấy mã QR trong ảnh. Hãy chọn ảnh rõ và đủ bốn góc mã.');
    } catch {
      setError(asset ? 'Không đọc được mã từ ảnh này. Vui lòng chọn ảnh khác.' : 'Chưa mở được thư viện ảnh. Bạn có thể kiểm tra quyền truy cập ảnh.');
    } finally {
      busy.current = false;
      setPicking(false);
    }
  };
  const allow = async () => {
    setError('');
    try {
      if (permission?.canAskAgain === false) await Linking.openSettings();
      else if (!(await requestPermission()).granted) setError('Cần quyền camera để quét. Bạn vẫn có thể chọn ảnh mã QR.');
    } catch { setError('Chưa mở được camera. Bạn vẫn có thể chọn ảnh mã QR.'); }
  };

  return <View style={styles.shell}>
    <Title small style={styles.title}>Quét mã bàn</Title>
    <Text style={styles.help}>Đưa mã QR trên bàn vào khung.</Text>
    {Platform.OS !== 'web' && <View style={[styles.preview, { height: scanSize + 54 }]}>
      {camera && !picking && <CameraView style={StyleSheet.absoluteFill} facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onMountError={() => {
          setCameraError(true);
          setError('Camera chưa mở được. Bạn có thể thử lại hoặc chọn ảnh.');
        }}
        onBarcodeScanned={({ data }) => {
          if (busy.current || accepted.current) return;
          const table = tableFromQr(data);
          if (table) accept(table);
          else setError('Mã QR này không dẫn đến bàn của MOON COFFEE.');
        }} />}
      <View pointerEvents="none" style={[styles.window, { width: scanSize, height: scanSize }]}>
        <View style={[styles.corner, styles.topLeft]} /><View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} /><View style={[styles.corner, styles.bottomRight]} />
        {camera && !picking && <ScanLine distance={scanSize - 20} />}
      </View>
      {!camera && <Text style={styles.cameraMessage}>{cameraError ? 'Camera chưa sẵn sàng'
        : permission ? 'Bật camera để quét mã' : 'Đang kiểm tra quyền camera…'}</Text>}
    </View>}
    <Notice>{error}</Notice>
    <View style={styles.actions}>
      {Platform.OS !== 'web' && !permission?.granted && <Button secondary disabled={picking} onPress={allow}>
        {permission?.canAskAgain === false ? 'Mở cài đặt camera' : 'Bật camera'}
      </Button>}
      {cameraError && <Button secondary disabled={picking} onPress={() => { setCameraError(false); setError(''); }}>Thử lại camera</Button>}
      <Button disabled={picking} onPress={pick}>{picking ? 'Đang đọc ảnh…' : 'Chọn ảnh mã QR'}</Button>
    </View>
  </View>;
}

function ScanLine({ distance }) {
  const progress = useRef(new Animated.Value(0)).current;
  const reduced = useCustomerReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const line = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1850, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web',
    }));
    line.start();
    return () => line.stop();
  }, [progress, reduced]);
  if (reduced) return null;
  return <Animated.View style={[styles.line, { transform: [{ translateY: progress.interpolate({
    inputRange: [0, 1], outputRange: [0, distance],
  }) }] }]} />;
}

const styles = StyleSheet.create({
  shell: { padding: 16, gap: 9, borderRadius: 24, backgroundColor: '#32231b' },
  title: { color: '#fff3dd' },
  help: { color: '#ead2ad', fontSize: 14, lineHeight: 20 },
  preview: { width: '100%', overflow: 'hidden', borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#201813' },
  window: { backgroundColor: 'transparent' },
  cameraMessage: { position: 'absolute', alignSelf: 'center', color: '#eed8b5',
    paddingHorizontal: 12, fontSize: 13, textAlign: 'center' },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: '#f1d09a' },
  topLeft: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 11 },
  topRight: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 11 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 11 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 11 },
  line: { position: 'absolute', top: 10, left: 10, right: 10, height: 2, backgroundColor: '#ffe0a4', opacity: 0.83 },
  actions: { gap: 8, marginTop: 3 },
});
