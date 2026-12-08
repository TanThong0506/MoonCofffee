import { StyleSheet, View } from 'react-native';
import { CoffeeImage, colors } from '@moon-coffee/mobile-common';
import { photos } from './CustomerPresentation';

export function newsPhotos(entry) {
  const images = (entry.imageUrls ?? entry.images ?? [])
    .map((image) => typeof image === 'string' ? image : image?.imageUrl).filter(Boolean);
  return images.length ? images : [entry.imageUrl, entry.image2, entry.image3].filter(Boolean);
}

export default function NewsPhoto({ uri, frameStyle, imageStyle }) {
  return <View style={[styles.frame, frameStyle]}>
    <CoffeeImage uri={uri} fallback={photos.house} style={[styles.image, imageStyle]} />
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 10, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.tint },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});
