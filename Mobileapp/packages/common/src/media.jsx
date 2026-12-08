import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { Button, Notice } from './ui.jsx';

export function ImageField({ image, onChange, disabled = false, frame = false, previewUri }) {
  const [error, setError] = useState('');
  const choose = async () => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .85 });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.fileSize > 5 * 1024 * 1024) {
        setError('Vui lòng chọn ảnh nhỏ hơn 5 MB.');
        return;
      }
      onChange(asset);
    } catch {
      setError('Chưa mở được thư viện ảnh.');
    }
  };
  if (frame) return <>
    <Pressable accessibilityRole="button" accessibilityLabel={previewUri || image ? 'Thay ảnh minh họa' : 'Thêm ảnh minh họa'}
      disabled={disabled} onPress={choose} style={{ minHeight: 150, borderRadius: 16, overflow: 'hidden', borderWidth: 1,
        borderColor: '#d8c2a5', borderStyle: 'dashed', backgroundColor: '#f3e8d7', alignItems: 'center', justifyContent: 'center' }}>
      {(image?.uri || previewUri) ? <>
        <Image source={{ uri: image?.uri ?? previewUri }} resizeMode="cover" style={{ width: '100%', height: 190 }} />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 10, alignSelf: 'center', paddingHorizontal: 12,
          paddingVertical: 7, borderRadius: 20, backgroundColor: 'rgba(49,34,25,0.82)' }}>
          <Text style={{ color: '#fffaf2', fontWeight: '700', fontSize: 12 }}>Chạm vào ảnh để thay</Text>
        </View>
      </> : <View style={{ alignItems: 'center', gap: 6, padding: 18 }}>
        <Text style={{ color: '#6c4328', fontSize: 28 }}>＋</Text>
        <Text style={{ color: '#6c4328', fontWeight: '700' }}>Chạm vào khung để thêm ảnh</Text>
        <Text style={{ color: '#745b47', fontSize: 12 }}>JPG, PNG, WEBP · tối đa 5 MB</Text>
      </View>}
    </Pressable>
    {error ? <Notice>{error}</Notice> : null}
  </>;
  return <><Button secondary disabled={disabled} onPress={choose}>{image ? 'Đổi ảnh' : 'Chọn ảnh'}</Button>
    {image && <Button secondary disabled={disabled} onPress={() => onChange(null)}>Bỏ ảnh vừa chọn</Button>}
    <Notice>{error}</Notice></>;
}

export function appendImage(form, field, asset) {
  const file = asset.file ?? { uri: asset.uri, name: asset.fileName ?? 'image.jpg', type: asset.mimeType ?? 'image/jpeg' };
  form.append(field, file);
}

export async function imageRequest(api, path, { method, data, image, field = 'imageFile', multipart = false, extraImages = [] }) {
  if (!image && !multipart && !extraImages.length) return api(path, { method, body: data });
  const body = new FormData();
  if (image) appendImage(body, field, image);
  extraImages.forEach(({ name, asset }) => appendImage(body, name, asset));
  const json = JSON.stringify(data);
  if (Platform.OS === 'web') {
    body.append('request', new Blob([json], { type: 'application/json' }));
    return api(path, { method, body });
  }
  const local = new File(Paths.cache, `moon-request-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  local.write(json);
  try {
    body.append('request', { uri: local.uri, type: 'application/json', name: 'request.json' });
    return await api(path, { method, body });
  } finally {
    try { if (local.exists) local.delete(); } catch { /* The cache can be cleared by the device. */ }
  }
}
