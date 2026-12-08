import { useState } from 'react';
import { DEFAULT_IMAGE, optimizedImageUrl } from './imageDelivery';

function ImageWithFallback({ sources, srcSet, crossOrigin, loading = 'lazy', alt = '', ...props }) {
  const [attempt, setAttempt] = useState(0);
  const src = sources[attempt];
  const isCloudinaryImage = /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//i.test(src);

  return (
    <img {...props} alt={alt} loading={loading}
      crossOrigin={crossOrigin ?? (isCloudinaryImage ? 'anonymous' : undefined)}
      src={src}
      srcSet={attempt === 0 ? srcSet : undefined}
      onError={() => setAttempt((current) => Math.min(current + 1, sources.length - 1))} />
  );
}

export default function MediaImage({ src, deliveryWidth = 960, fallback = DEFAULT_IMAGE, ...props }) {
  const original = typeof src === 'string' ? src.trim() : '';
  const sources = [...new Set([optimizedImageUrl(original, deliveryWidth), original, fallback, DEFAULT_IMAGE].filter(Boolean))];
  return <ImageWithFallback key={JSON.stringify(sources)} sources={sources} {...props} />;
}
