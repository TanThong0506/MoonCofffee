import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, Share2 } from 'lucide-react';
import { CoffeePageLoading } from '../../../components/CoffeePour';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import { publicNewsApi } from '../../../api/public/publicNewsApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { NewsContent } from '../../shared/news/NewsContent';
import CustomerNotice from '../components/CustomerNotice';
import { getCatalogImage, getMenuAnchor, isCatalogClick, transitionCatalogImage } from '../components/catalogMotion';
import { newsCoverKey, newsId, newsPhotos, newsPreview } from '../components/newsPresentation';
import '../components/customerEditorial.css';

function decodeText(value) {
  const decoder = document.createElement('textarea');
  decoder.innerHTML = String(value ?? '');
  return decoder.value;
}

function readDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('vi-VN');
}

export default function CustomerNewsDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [result, setResult] = useState(null);
  const [related, setRelated] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let alive = true;
    publicNewsApi.getById(id).then((response) => {
      if (!alive) return;
      const data = response?.result ?? response?.data?.data ?? response?.data ?? response;
      setResult(data?.title ? { id, data } : { id, error: 'Không tìm thấy bài viết.' });
    }).catch((error) => {
      if (alive) setResult({ id, error: getApiErrorMessage(error, 'Chưa tải được bài viết.') });
    });
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    let alive = true;
    publicNewsApi.getAll(0, 6).then((response) => {
      const payload = response?.result ?? response?.data?.data ?? response?.data ?? response;
      const items = payload?.content ?? payload;
      if (alive) setRelated(Array.isArray(items) ? items.filter((item) => newsId(item) != null) : []);
    }).catch(() => {
      if (alive) setRelated([]);
    });
    return () => { alive = false; };
  }, []);

  const { homeIndex, homeKey, homeImageKey, preview } = location.state ?? {};
  const current = result?.id === id ? result : null;
  const matchingPreview = String(newsId(preview)) === id ? preview : null;
  const article = current ? current.data : matchingPreview;
  const title = decodeText(article?.title);
  const photos = newsPhotos(article);
  const cover = photos[0];

  const goBack = () => {
    const current = window.history.state?.idx;
    const canReturn = Number.isInteger(homeIndex) && Number.isInteger(current) && current > homeIndex;
    transitionCatalogImage({
      source: getCatalogImage(newsCoverKey(id)),
      targetKey: canReturn ? homeImageKey : null,
      direction: cover ? 'news-back' : 'news-text-back',
      scrollY: canReturn ? getMenuAnchor(homeKey)?.scrollY ?? null : null,
      navigate: () => canReturn ? navigate(homeIndex - current) : navigate('/#bang-tin'),
    });
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setNotice({ type: 'success', message: 'Đã sao chép liên kết bài viết.' });
    } catch (error) {
      if (error.name !== 'AbortError') setNotice({ type: 'error', message: 'Chưa thể chia sẻ bài viết.' });
    }
  };

  const published = article?.publishedAt || article?.createdAt;
  const date = readDate(published);
  const latest = (related ?? []).filter((entry) => String(newsId(entry)) !== id).slice(0, 5);

  const renderRelated = (entry) => {
    const path = '/news/' + newsId(entry);
    const state = { homeIndex, homeKey, homeImageKey, preview: newsPreview(entry) };
    const [photo] = state.preview.imageUrls;
    const entryPublished = entry.publishedAt || entry.createdAt;
    const entryDate = readDate(entryPublished);
    return (
      <Link to={path} state={state} onClick={(event) => {
        if (!isCatalogClick(event)) return;
        event.preventDefault();
        transitionCatalogImage({
          source: photo ? event.currentTarget.querySelector('img') : event.currentTarget,
          targetKey: newsCoverKey(newsId(entry)),
          direction: photo ? 'news-open' : 'news-text-open',
          navigate: () => navigate(path, { state }),
        });
      }}>
        {photo && <MediaImage src={photo} alt="" deliveryWidth={240} className="coffee-news-related-photo" />}
        <span className="coffee-news-related-copy">
          <strong>{decodeText(entry.title)}</strong>
          {entryDate && <time dateTime={entryPublished}>{entryDate}</time>}
        </span>
        <ArrowUpRight size={17} className="coffee-news-related-arrow" aria-hidden="true" />
      </Link>
    );
  };

  if (!current && !article) return <CoffeePageLoading message="Đang tải bài viết…" />;

  return (
    <div className="coffee-news-page">
      <div className="coffee-news-toolbar">
        <button aria-label="Về bảng tin" className="coffee-customer-pill coffee-customer-icon-button" type="button" onClick={goBack}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        {article && <button className="coffee-customer-pill" type="button" onClick={handleShare}>
          <Share2 size={16} aria-hidden="true" /> Chia sẻ
        </button>}
      </div>
      {notice && <CustomerNotice {...notice} noticeKey={notice} floating onClose={() => setNotice(null)} />}

      {!article ? (
        <div className="coffee-customer-surface mt-5 p-5">
          <p role="alert" className="text-sm text-[var(--coffee-muted)]">{current.error}</p>
        </div>
      ) : (
        <div key={id} className="coffee-news-edition" data-has-latest={related === null || latest.length > 0}>
          <article className="coffee-news-sheet" aria-labelledby="news-title">
            <header className="coffee-news-heading" data-catalog-image={cover ? undefined : newsCoverKey(id)}>
              <h1 className="coffee-customer-title" id="news-title">{title}</h1>
              <div className="coffee-news-meta">
                {article.authorName && <span>{article.authorName}</span>}
                {date && <time dateTime={published}>{date}</time>}
              </div>
              {article.summary && <p className="coffee-news-summary">{decodeText(article.summary)}</p>}
            </header>
            <div className="coffee-news-reading">
              <NewsContent content={current ? article.content || 'Nội dung bài viết đang được cập nhật.' : ''}
                photos={current ? photos : photos.slice(0, 1)}
                photoKey={newsCoverKey(id)}
                className="coffee-news-article whitespace-pre-line" />
              {!current && <LoadingState variant="inline" message="Đang tải nội dung bài viết…" />}
            </div>
          </article>
          {latest.length > 0 && <nav aria-labelledby="news-latest-title" className="coffee-news-related">
            <h2 id="news-latest-title">Tin mới</h2>
            <ul>{latest.map((entry) => <li key={newsId(entry)}>{renderRelated(entry)}</li>)}</ul>
          </nav>}
        </div>
      )}
    </div>
  );
}
