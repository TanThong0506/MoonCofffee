export function prepareNewsImages(images) {
  const imageUrls = [];
  const imageFilePositions = [];
  const files = [];
  images.filter(Boolean).forEach((image, position) => {
    if (typeof image === 'string') {
      imageUrls.push(image);
    } else {
      imageFilePositions.push(position);
      files.push(image);
    }
  });
  return { data: { replaceImages: true, imageUrls, imageFilePositions }, files };
}
