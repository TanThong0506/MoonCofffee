import MediaImage from '../../../components/MediaImage';
import ActionNotice from '../../../components/ActionNotice';
import { useId, useState } from 'react';
import { NewsContent } from './NewsContent';

const pendingLabels = {
  PUBLISH: 'Chờ duyệt đăng',
  UNPUBLISH: 'Chờ duyệt gỡ',
  REVISION: 'Chờ duyệt bản sửa',
};
export const isPendingNews = (item) => item.reviewStatus === 'PENDING';

export function NewsStatus({ item }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5 text-xs font-semibold">
      <span className={`rounded-md px-2 py-1 ${item.isPublished ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-slate-500/15 text-slate-500'}`}>
        {item.isPublished ? 'Công khai' : 'Đang ẩn'}
      </span>
      {isPendingNews(item) && <span className="rounded-md bg-amber-500/15 px-2 py-1 text-amber-600" title={item.reviewNote || undefined}>{pendingLabels[item.pendingAction] || 'Chờ duyệt'}</span>}
      {item.reviewStatus === 'CHANGES_REQUESTED' && <span className="rounded-md bg-rose-500/15 px-2 py-1 text-rose-500" title={item.reviewNote || undefined}>Cần sửa</span>}
    </div>
  );
}

export function NewsWorkflowControls({ item, applyAction, onUpdated, light = false }) {
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const titleId = useId();
  const article = item.revision || item;
  const labels = {
    APPROVE: { PUBLISH: 'Duyệt đăng', UNPUBLISH: 'Duyệt gỡ', REVISION: 'Duyệt bản sửa' }[item.pendingAction] || 'Duyệt bài',
    REQUEST_CHANGES: 'Yêu cầu sửa',
    CANCEL_REQUEST: 'Hủy yêu cầu',
    PUBLISH: item.canPublishOnSave ? 'Đăng bài' : 'Yêu cầu đăng',
    UNPUBLISH: item.canPublishOnSave || item.ownedByViewer ? 'Gỡ bài' : 'Yêu cầu gỡ',
  };

  const submit = async (event) => {
    event.preventDefault();
    if (selected === 'REQUEST_CHANGES' && !note.trim()) {
      setError('Nhập nội dung cần sửa.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await applyAction(item.id, { action: selected, note: note.trim() || undefined, expectedUpdatedAt: item.updatedAt });
      setSelected(null);
      onUpdated();
    } catch (err) {
      const data = err.response?.data;
      setError((typeof data === 'string' ? data : data?.message || data?.error) || 'Thao tác chưa thành công. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const approveImmediately = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await applyAction(item.id, { action: 'APPROVE', expectedUpdatedAt: item.updatedAt });
      const author = item.authorName && !item.ownedByViewer ? ` của ${item.authorName}` : '';
      setNotice({ type: 'success', message: `Đã duyệt bài “${item.title}”${author}; tác giả đã được thông báo.` });
      onUpdated();
    } catch (err) {
      const data = err.response?.data;
      setNotice({
        type: 'error',
        message: (typeof data === 'string' ? data : data?.message || data?.error)
          || 'Không thể duyệt bài. Vui lòng tải lại và thử lại.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {(item.availableActions || []).map((action) => (
        <button key={action} type="button"
          disabled={action === 'APPROVE' && busy}
          onClick={() => {
            if (action === 'APPROVE') return approveImmediately();
            setSelected(action); setNote(''); setError('');
          }}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${action === 'APPROVE'
            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
            : light ? 'border border-slate-200 text-slate-700 hover:bg-slate-100' : 'border border-slate-700 text-slate-200 hover:bg-slate-800'}`}>
          {labels[action]}
        </button>
      ))}
      {selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 text-left">
          <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby={titleId}
            className={`w-full max-w-2xl space-y-4 rounded-2xl p-5 shadow-2xl ${light ? 'bg-white text-slate-900' : 'border border-slate-700 bg-slate-900 text-slate-100'}`}>
            <h2 id={titleId} className="text-lg font-bold">{labels[selected]}</h2>
            <p className="font-semibold">{article.title}</p>
            {['APPROVE', 'REQUEST_CHANGES'].includes(selected) && (
              <div className="max-h-[45vh] space-y-2 overflow-auto rounded-lg border border-slate-500/30 p-3 text-sm">
                {article.summary && <p className="text-slate-500">{article.summary}</p>}
                <NewsContent content={article.content} className="whitespace-pre-line break-words [&_img]:max-h-40 [&_img]:max-w-full" />
                {article.imageUrls?.length > 0 && <div className="flex flex-wrap gap-2">
                  {article.imageUrls.filter((url) => /^https?:\/\//i.test(url)).map((url, index) => (
                    <MediaImage key={index} src={url} alt="" className="h-20 max-w-32 rounded-md object-cover" />
                  ))}
                </div>}
              </div>
            )}
            {selected === 'REQUEST_CHANGES' && (
              <label className="block space-y-1 text-sm">
                <span>Nội dung cần sửa</span>
                <textarea autoFocus rows={3} required maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-500/40 bg-transparent p-2" />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" disabled={busy} onClick={() => setSelected(null)} className="rounded-lg px-3 py-2 text-sm font-semibold">Đóng</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60">
                {busy ? 'Đang xử lý…' : labels[selected]}
              </button>
            </div>
          </form>
        </div>
      )}
      {notice && <ActionNotice {...notice} noticeKey={`${item.id}:${notice.type}:${notice.message}`} floating />}
    </>
  );
}
