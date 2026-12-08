export const newsId = (article) => article?.id ?? article?.newsId ?? article?._id;
export const newsCoverKey = (id) => 'news-cover-' + id;
export const newsThumbnailKey = (id) => 'news-board-' + id;

export function newsPhotos(article) {
  const listed = Array.isArray(article?.imageUrls) ? article.imageUrls : [];
  return [...new Set([...listed, article?.imageUrl, article?.image2, article?.image3]
    .filter((photo) => typeof photo === 'string' && photo.trim()).map((photo) => photo.trim()))].slice(0, 3);
}

export function newsPreview(article) {
  const { title, summary, authorName, publishedAt, createdAt } = article;
  return { id: newsId(article), title, summary, authorName, publishedAt, createdAt, imageUrls: newsPhotos(article) };
}
