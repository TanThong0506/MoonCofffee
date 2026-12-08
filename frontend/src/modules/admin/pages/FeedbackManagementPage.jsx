import { getApiErrorMessage } from '../../../api/apiErrors';
import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import MediaImage from '../../../components/MediaImage';
import ImageFileField from '../../../components/ImageFileField';
import { RatingInput, RatingStars } from '../../../components/RatingStars';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, MessageSquare, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { adminFeedbackApi } from '../../../api/admin/adminFeedbackApi';

const inputClass = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 [color-scheme:dark]';
const initialFilters = { mode: 'all', start: '', end: '' };
const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const ratingFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const groupKey = ({ type, itemId }) => `${type}:${itemId ?? ''}`;
const formatDate = (value) => value ? dateTimeFormat.format(new Date(value)) : '—';
const localDate = (value) => new Date(`${value}Z`);
const isoLocal = (date) => date.toISOString().slice(0, 19);

function getPeriod({ mode, start, end }) {
  if (mode === 'all') return {};
  if (mode === 'month') {
    const first = localDate(`${start}-01T00:00:00`);
    const next = new Date(first);
    next.setUTCMonth(first.getUTCMonth() + 1);
    return { from: isoLocal(first), until: isoLocal(next) };
  }
  if (mode === 'year') {
    return { from: `${start}-01-01T00:00:00`, until: `${Number(start) + 1}-01-01T00:00:00` };
  }
  const byTime = mode === 'time';
  const startTime = byTime ? `${start}:00` : `${start}T00:00:00`;
  const last = mode === 'date' ? start : end;
  const endTime = byTime ? `${last}:00` : `${last}T00:00:00`;
  if (startTime > endTime) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  const inclusiveMinutes = byTime ? 1 : 24 * 60;
  return { from: startTime, until: isoLocal(new Date(+localDate(endTime) + inclusiveMinutes * 60_000)) };
}

function ProductReviewPicker({ selected, onSelect, disabled }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const keyword = query.trim();
  const current = result?.keyword === keyword && result.page === page ? result : null;

  useEffect(() => {
    if (!keyword || selected) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await adminFeedbackApi.searchReviewableProducts(keyword, page, controller.signal);
        if (!controller.signal.aborted) setResult({ keyword, page, ...data });
      } catch (err) {
        if (!controller.signal.aborted) {
          setResult({ keyword, page, error: getApiErrorMessage(err, 'Chưa tìm được sản phẩm. Vui lòng thử lại.') });
        }
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [keyword, page, selected]);

  const detail = (item) => [item.customerName || 'Khách hàng', `Hóa đơn #${item.orderDetailId}`,
    item.orderTime && formatDate(item.orderTime)].filter(Boolean).join(' · ');

  if (selected) return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 p-3">
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold">{selected.name}{selected.sizeName && ` · ${selected.sizeName}`}</p>
        <p className="mt-1 break-words text-xs text-slate-400">{detail(selected)}</p>
      </div>
      <button type="button" disabled={disabled} onClick={() => onSelect(null)} className="shrink-0 text-xs font-semibold underline disabled:opacity-50">Đổi sản phẩm</button>
    </div>
  );

  return (
    <div className="space-y-2">
      <label className="block space-y-1 text-sm font-medium">
        <span>Tìm sản phẩm</span>
        <span className="relative block">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto text-slate-400" />
          <input type="search" placeholder="Nhập tên sản phẩm" className={`${inputClass} pl-9`} value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        </span>
      </label>
      {keyword && (!current ? <p role="status" className="text-xs text-slate-400">Đang tìm sản phẩm…</p>
        : current.error ? <p role="alert" className="text-xs text-rose-300">{current.error}</p>
        : current.items?.length ? (
          <ul aria-label="Sản phẩm đủ điều kiện đánh giá" className="max-h-56 divide-y divide-slate-800 overflow-auto rounded-lg border border-slate-700">
            {current.items.map((item) => <li key={item.orderItemId}>
              <button type="button" onClick={() => onSelect(item)} className="block w-full px-3 py-2.5 text-left hover:bg-slate-800 focus-visible:-outline-offset-2">
                <span className="block break-words text-sm font-semibold">{item.name}{item.sizeName && ` · ${item.sizeName}`}</span>
                <span className="mt-1 block break-words text-xs text-slate-400">{detail(item)}</span>
              </button>
            </li>)}
          </ul>
        ) : <p role="status" className="text-xs text-slate-400">Không tìm thấy sản phẩm đủ điều kiện đánh giá.</p>)}
      {current && (page > 0 || current.hasMore) && <div className="flex justify-end gap-4 text-xs font-medium">
        {page > 0 && <button type="button" className="underline" onClick={() => setPage(page - 1)}>Trang trước</button>}
        {current.hasMore && <button type="button" className="underline" onClick={() => setPage(page + 1)}>Trang tiếp</button>}
      </div>}
    </div>
  );
}

function FeedbackEditor({ review, reviewGroup, onClose, onSaved }) {
  const dialog = useRef(null);
  const [selected, setSelected] = useState(null);
  const [rating, setRating] = useState(Number(review?.rating) || 0);
  const [imageFile, setImageFile] = useState(null);
  const [imageUrl, setImageUrl] = useState(review?.imageUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!review && !selected) {
      setError('Vui lòng chọn sản phẩm cần đánh giá.');
      return;
    }
    if (!rating) {
      setError('Vui lòng chọn số sao đánh giá.');
      return;
    }
    const form = new FormData(event.currentTarget);
    const content = String(form.get('content') || '').trim();
    if (!content) {
      setError('Vui lòng nhập nội dung đánh giá.');
      return;
    }
    const feedback = { rating, content, removeImage: Boolean(review?.imageUrl && !imageUrl && !imageFile) };
    setSaving(true);
    setError('');
    try {
      if (review) await adminFeedbackApi.update(review.id, feedback, imageFile);
      else await adminFeedbackApi.create({ ...feedback, orderDetailId: selected.orderDetailId, orderItemId: selected.orderItemId }, imageFile);
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Chưa lưu được đánh giá. Vui lòng thử lại.'));
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby="feedback-editor-title" onCancel={(event) => {
      event.preventDefault();
      if (!saving) onClose();
    }} className="m-auto max-h-[90dvh] w-[min(92vw,30rem)] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 backdrop:bg-black/55">
      <form onSubmit={submit} className="space-y-4">
        <h2 id="feedback-editor-title" className="text-lg font-bold">{review ? 'Sửa đánh giá' : 'Thêm đánh giá'}</h2>
        {review ? <p className="text-sm text-slate-300">Hóa đơn #{review.orderDetailId} · {review.productId || review.comboId ? reviewGroup?.name : 'Đánh giá hóa đơn'}</p>
          : <ProductReviewPicker selected={selected} disabled={saving} onSelect={(item) => { setSelected(item); setError(''); }} />}
        <fieldset hidden={!review && !selected} className="space-y-4" disabled={saving || (!review && !selected)}>
          <RatingInput label="Số sao" value={rating} onChange={(score) => { setRating(score); setError(''); }} disabled={saving} />
          <label className="block space-y-1 text-sm">
            <span>Nội dung</span>
            <textarea required name="content" rows={4} defaultValue={review?.content || ''} className={inputClass} />
          </label>
          <div>
            <ImageFileField label="Ảnh đánh giá" file={imageFile} existingUrl={imageUrl} onChange={setImageFile} disabled={saving} className="h-28" />
            {(imageFile || imageUrl) && <button type="button" className="mt-2 text-sm underline"
              onClick={() => { setImageFile(null); setImageUrl(''); }}>Bỏ ảnh</button>}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-2 text-sm">Đóng</button>
          <button type="submit" disabled={saving || (!review && !selected)} className="rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu đánh giá'}</button>
        </div>
      </form>
    </dialog>
  );
}

function ReviewDetails({ group: { type, itemId }, request, canDelete, onDeleted, onEdit }) {
  const ask = useActionDialog();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    adminFeedbackApi.getGroupDetails({ type, itemId }, request.period, controller.signal)
      .then((data) => {
        if (!Array.isArray(data)) throw new TypeError('Invalid feedback list');
        if (!controller.signal.aborted) setReviews(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setReviews([]);
        setError(err.response?.status === 403
          ? 'Bạn không có quyền xem thông tin liên hệ của khách.'
          : 'Không thể tải chi tiết đánh giá. Vui lòng mở lại dòng sản phẩm.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [type, itemId, request]);

  const deleteReview = async (id) => {
    if (!(await ask({ title: 'Xóa đánh giá', message: 'Xác nhận xóa đánh giá này khỏi hệ thống?', confirmLabel: 'Xóa đánh giá', danger: true }))) return;
    setDeletingId(id);
    try {
      await adminFeedbackApi.delete(id);
      onDeleted();
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể xóa đánh giá. Vui lòng thử lại.'));
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) return <LoadingState tone="dark" variant="inline" className="px-4 py-5" message="Đang tải chi tiết đánh giá…" />;

  return (
    <div className="border-t border-slate-800 bg-slate-950/50 px-4">
      {error && <p role="alert" className="py-4 text-sm text-rose-300">{error}</p>}
      {!error && reviews.length === 0 && <p className="py-4 text-sm text-slate-400">Không có đánh giá trong khoảng đã chọn.</p>}
      <ul className="divide-y divide-slate-800">
        {reviews.map((review) => (
          <li key={review.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-slate-100">{review.customerName || 'Khách hàng'}</p>
              <p className="text-xs text-slate-400">{formatDate(review.createdAt)} · Hóa đơn #{review.orderDetailId}</p>
              <dl className="mt-2 space-y-1">
                <div>
                  <dt className="inline text-slate-400">SĐT </dt>
                  <dd className="inline">
                    {review.phone ? <a className="text-amber-300 hover:underline" href={`tel:${review.phone}`}>{review.phone}</a> : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-slate-400">Email </dt>
                  <dd className="inline break-all">
                    {review.email ? <a className="text-amber-300 hover:underline" href={`mailto:${review.email}`}>{review.email}</a> : '—'}
                  </dd>
                </div>
              </dl>
            </div>
            <div className="min-w-0 space-y-2 text-sm">
              <RatingStars value={review.rating} size={16} />
              {review.content && <p className="whitespace-pre-wrap break-words text-slate-200">{review.content}</p>}
              {/^https?:\/\//i.test(review.imageUrl || '') && (
                <a href={review.imageUrl} target="_blank" rel="noreferrer" className="inline-block rounded-md focus-visible:outline-amber-400">
                  <MediaImage src={review.imageUrl} alt="Ảnh đính kèm đánh giá" loading="lazy" className="h-16 w-16 rounded-md object-cover" />
                </a>
              )}
            </div>
            <div className="flex items-start gap-1">
            {onEdit && <button type="button" aria-label="Sửa đánh giá" onClick={() => onEdit(review)} className="rounded-lg p-2 text-amber-300 hover:bg-amber-500/10"><Pencil size={18} /></button>}
            {canDelete && (
              <button type="button" aria-label={`Xóa đánh giá #${review.id}`} disabled={deletingId !== null}
                onClick={() => deleteReview(review.id)} className="self-start justify-self-start rounded-lg p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50">
                <Trash2 size={18} />
              </button>
            )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function FeedbackManagementPage({ canDelete = true, canManage = true }) {
  const [editing, setEditing] = useState(null);
  const [filters, setFilters] = useState(initialFilters);
  const [request, setRequest] = useState({ period: {} });
  const [product, setProduct] = useState('');
  const [openGroup, setOpenGroup] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterError, setFilterError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    adminFeedbackApi.getGroups(request.period, controller.signal)
      .then((data) => {
        if (!Array.isArray(data)) throw new TypeError('Invalid feedback group list');
        if (!controller.signal.aborted) setGroups(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setGroups([]);
        setLoadError(error.response?.status === 403
          ? 'Bạn không có quyền xem đánh giá.'
          : 'Không thể tải danh sách đánh giá. Vui lòng thử lại.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request]);

  const applyFilters = (event) => {
    event.preventDefault();
    try {
      const period = getPeriod(filters);
      setOpenGroup(null);
      setFilterError('');
      setRequest({ period });
    } catch (error) {
      setFilterError(error instanceof RangeError ? 'Vui lòng nhập khoảng thời gian hợp lệ.' : error.message);
    }
  };

  const range = ['range', 'time'].includes(filters.mode);
  const dateInputType = filters.mode === 'time' ? 'datetime-local' : filters.mode === 'month' ? 'month' : filters.mode === 'year' ? 'number' : 'date';
  const visibleGroups = product ? groups.filter((group) => groupKey(group) === product) : groups;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 pb-20 text-slate-100 sm:px-6">
      {editing && <FeedbackEditor review={editing.review} reviewGroup={editing.group} onClose={() => setEditing(null)} onSaved={() => {
        setEditing(null);
        setRequest((current) => ({ ...current }));
      }} />}
      <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="flex items-center gap-3 text-2xl font-bold sm:text-3xl">
        <MessageSquare className="text-amber-400" aria-hidden="true" /> Đánh giá khách hàng
      </h1>
      {canManage && <button type="button" onClick={() => setEditing({})} className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950"><Plus size={16} /> Thêm đánh giá</button>}
      </header>
      <p className="text-sm text-slate-400">Đánh giá mới hiển thị ở sản phẩm được chọn trong hóa đơn.</p>
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
            <label className="min-w-40 space-y-1 text-xs font-medium text-slate-300">
              <span>Thời gian</span>
              <select value={filters.mode} className={inputClass}
                onChange={(e) => { setFilterError(''); setFilters({ ...initialFilters, mode: e.target.value }); }}>
                <option value="all">Tất cả thời gian</option>
                <option value="date">Theo ngày</option>
                <option value="range">Khoảng ngày</option>
                <option value="time">Khoảng ngày và giờ</option>
                <option value="month">Theo tháng</option>
                <option value="year">Theo năm</option>
              </select>
            </label>
            {filters.mode !== 'all' && (
              <label className="space-y-1 text-xs font-medium text-slate-300">
                <span>{range ? 'Từ' : filters.mode === 'month' ? 'Tháng' : filters.mode === 'year' ? 'Năm' : 'Ngày'}</span>
                <input className={inputClass} type={dateInputType} required value={filters.start}
                  min={filters.mode === 'year' ? 2000 : undefined} max={filters.mode === 'year' ? 2100 : undefined}
                  onChange={(e) => setFilters({ ...filters, start: e.target.value })} />
              </label>
            )}
            {range && (
              <label className="space-y-1 text-xs font-medium text-slate-300">
                <span>Đến</span>
                <input className={inputClass} type={dateInputType} required value={filters.end}
                  min={filters.start || undefined} onChange={(e) => setFilters({ ...filters, end: e.target.value })} />
              </label>
            )}
            <button type="submit" disabled={loading} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60">
              Áp dụng
            </button>
          </form>
          <label className="min-w-48 flex-1 space-y-1 text-xs font-medium text-slate-300 sm:max-w-xs">
            <span>Sản phẩm</span>
            <select value={product} className={inputClass} onChange={(e) => { setProduct(e.target.value); setOpenGroup(null); }}>
              <option value="">Tất cả sản phẩm</option>
              {product && !visibleGroups.length && <option value={product}>Sản phẩm đã chọn</option>}
              {groups.map((group) => <option key={groupKey(group)} value={groupKey(group)}>{group.name}{group.type === 'COMBO' ? ' (Combo)' : ''}</option>)}
            </select>
          </label>
        </div>
        {filterError && <p role="alert" className="mt-3 text-sm text-rose-300">{filterError}</p>}
      </section>
      <section aria-label="Đánh giá theo sản phẩm" className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="hidden grid-cols-[minmax(0,2fr)_1fr_1fr_auto] gap-4 bg-slate-900 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 sm:grid">
          <span>Sản phẩm</span><span>Điểm đánh giá</span><span>Đánh giá gần nhất</span><span className="w-4" aria-hidden="true" />
        </div>
        {loading && <LoadingState tone="dark" className="border-t border-slate-800 p-6" message="Đang tải đánh giá…" />}
        {!loading && loadError && <p role="alert" className="border-t border-slate-800 p-6 text-sm text-rose-300">{loadError}</p>}
        {!loading && !loadError && visibleGroups.length === 0 && <p className="border-t border-slate-800 p-6 text-sm text-slate-400">Không có đánh giá phù hợp với bộ lọc.</p>}
        <ul className={loading ? 'hidden' : 'divide-y divide-slate-800 border-t border-slate-800'}>
          {visibleGroups.map((group) => {
            const key = groupKey(group);
            const expanded = openGroup === key;
            return (
              <li key={key}>
                <button type="button" aria-expanded={expanded} aria-controls={`review-${key}`}
                  onClick={() => setOpenGroup(expanded ? null : key)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-800/70 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
                  <span className="min-w-0 break-words font-semibold">{group.name}{group.type === 'COMBO' && <small className="ml-2 text-slate-400">Combo</small>}</span>
                  <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-1 text-sm text-amber-300 sm:col-auto sm:row-auto">
                    <RatingStars value={group.averageRating} size={13} />
                    <span>{ratingFormat.format(group.averageRating)} <span className="text-slate-400">({group.reviewCount})</span></span>
                  </span>
                  <span className="col-start-1 row-start-3 text-xs text-slate-400 sm:col-auto sm:row-auto">{formatDate(group.latestReviewAt)}</span>
                  <ChevronDown size={16} className={`col-start-2 row-start-1 text-slate-400 sm:col-auto sm:row-auto ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <div id={`review-${key}`} hidden={!expanded}>
                  {expanded && <ReviewDetails group={group} request={request} canDelete={canDelete} onEdit={canManage ? (review) => setEditing({ review, group }) : undefined} onDeleted={() => setRequest({ ...request })} />}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
