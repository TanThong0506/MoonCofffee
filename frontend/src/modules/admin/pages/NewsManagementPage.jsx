import ActionNotice from '../../../components/ActionNotice';
import NewsImageFields from '../../shared/news/NewsImageFields';
import { prepareNewsImages } from '../../shared/news/newsImages';
import { getApiErrorMessage } from '../../../api/apiErrors';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../components/imageDelivery';
import { isPendingNews, NewsStatus, NewsWorkflowControls } from '../../shared/news/NewsWorkflowControls';
import React, { useState, useEffect } from 'react';
import { adminNewsApi } from '../../../api/admin/adminNewsApi';
import { 
  Newspaper, Plus, Edit, Trash2, Search, Loader2, 
  CheckCircle2, AlertCircle, X, Clock
} from 'lucide-react';
import ReactQuill from 'react-quill-new'; 
import 'react-quill-new/dist/quill.snow.css';

const DEFAULT_NEWS_IMAGE = LOCAL_IMAGE;

const quillModules = {
  toolbar: [
    [{ 'header': [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [{ 'align': [] }],
    [{ 'list': 'ordered'}, { 'list': 'bullet' }, { 'indent': '-1'}, { 'indent': '+1'}],
    [{ 'color': [] }, { 'background': [] }],
    ['link'],
    ['clean']
  ],
};

const quillFormats = [
  'header', 'bold', 'italic', 'underline', 'strike', 'blockquote',
  'align', 'list', 'bullet', 'indent', 'color', 'background', 'link', 'image'
];

const NewsManagementPage = () => {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [canPublishDirectly, setCanPublishDirectly] = useState(false);
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'PENDING'

  // Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('CREATE');
  const [formData, setFormData] = useState({
    id: null, title: '', summary: '', content: '', isPublished: true
  });
  
  const [images, setImages] = useState([]);

  // Modal State
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedNews, setSelectedNews] = useState(null);
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const showAlert = (type, title, message) => setAlert({ isOpen: true, type, title, message });

  const fetchNews = async () => {
    setLoading(true);
    try {
      const [res, capabilities] = await Promise.all([adminNewsApi.getAll(), adminNewsApi.getCapabilities()]);
      setCanPublishDirectly(capabilities.canPublishDirectly === true);
      const nList = res?.data?.data || res?.data || res || [];
      setNews(Array.isArray(nList) ? nList : []);
    } catch (error) {
      showAlert('error', 'Lỗi tải dữ liệu', 'Không thể lấy danh sách bài viết!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchNews(); }, []);

  const handleOpenCreate = () => {
    setFormMode('CREATE');
    setFormData({ id: null, title: '', summary: '', content: '', isPublished: canPublishDirectly, canPublish: canPublishDirectly });
    setImages([]);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (item) => {
    const source = item.revision || item;
    setFormMode('EDIT');
    setFormData({
      id: item.id, 
      title: source.title || '', 
      summary: source.summary || '', 
      content: source.content || '', 
      canPublish: item.canPublishOnSave,
      isPublished: Boolean(item.isPublished),
      reviewNote: item.reviewNote
    });
    setImages(source.imageUrls || []);
    setIsFormOpen(true);
  };

  const handleInlineImage = (event) => {
    const transfer = event.clipboardData || event.dataTransfer;
    if (!transfer) return;
    const hasImageFile = Array.from(transfer.items || []).some((item) => item.type.startsWith('image/'));
    const hasImageHtml = /<img\b/i.test(transfer.getData('text/html'));
    if (!hasImageFile && !hasImageHtml) return;
    event.preventDefault();
    showAlert('error', 'Chọn ảnh từ máy', 'Bấm vào khung ảnh minh họa để chọn ảnh từ máy.');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (
      !formData.title.trim() || 
      !formData.summary.trim() || 
      !formData.content || 
      formData.content === '<p><br></p>'
    ) {
      return showAlert('error', 'Lỗi', 'Vui lòng điền đầy đủ thông tin vào tất cả các ô bắt buộc!');
    }

    setSaving(true);
    try {
      const { data: imageData, files } = prepareNewsImages(images);
      const requestData = {
        title: formData.title.trim(),
        summary: formData.summary.trim(),
        content: formData.content,
        ...imageData, 
        isPublished: formData.canPublish ? Boolean(formData.isPublished) : undefined
      };

      const result = formMode === 'CREATE'
        ? await adminNewsApi.create(requestData, files)
        : await adminNewsApi.update(formData.id, requestData, files);
      showAlert('success', 'Thành công', isPendingNews(result) ? 'Đã gửi yêu cầu chờ duyệt.' : 'Đã lưu bài viết.');
      setIsFormOpen(false);
      setImages([]);
      fetchNews();
    } catch (err) {
      showAlert('error', 'Thất bại', getApiErrorMessage(err, 'Đã xảy ra lỗi khi lưu bài viết!'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!selectedNews) return;
    setSaving(true);
    try {
      await adminNewsApi.delete(selectedNews.id);
      showAlert('success', 'Đã xóa', 'Bài viết đã bị xóa.');
      setIsDeleteOpen(false);
      fetchNews();
    } catch (err) {
      showAlert('error', 'Lỗi xóa', 'Không thể xóa bài viết này!');
    } finally {
      setSaving(false);
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '---';
    return new Intl.DateTimeFormat('vi-VN', { 
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' 
    }).format(new Date(dateStr));
  };

  // Lọc theo Tab và từ khóa tìm kiếm
  const filteredNews = news.filter(item => {
    const matchSearch = (item.revision?.title || item.title).toLowerCase().includes(search.toLowerCase());
    const matchTab = activeTab === 'ALL' || (activeTab === 'PENDING' && isPendingNews(item));
    return matchSearch && matchTab;
  });

  const pendingCount = news.filter(isPendingNews).length;

  return (
    <div className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-100px)] pb-4 overflow-hidden">
      
      <style>{`
        .quill-custom-wrapper .ql-toolbar.ql-snow {
          background-color: var(--workspace-sand) !important;
          border-color: var(--workspace-edge) !important;
          border-radius: 0.75rem 0.75rem 0 0;
          padding: 12px !important;
        }
        .quill-custom-wrapper .ql-stroke { stroke: var(--workspace-muted) !important; }
        .quill-custom-wrapper .ql-fill { fill: var(--workspace-muted) !important; }
        .quill-custom-wrapper .ql-picker { color: var(--workspace-ink) !important; }
        .quill-custom-wrapper :is(button, .ql-picker-label):is(:hover, .ql-active) .ql-stroke {
          stroke: var(--workspace-bronze) !important;
        }
        .quill-custom-wrapper .ql-picker-options {
          background-color: var(--workspace-paper) !important;
          border-color: var(--workspace-edge) !important;
          color: var(--workspace-ink) !important;
        }
        .quill-custom-wrapper .ql-container.ql-snow {
          border-color: var(--workspace-edge) !important;
          background-color: var(--workspace-paper) !important;
          border-radius: 0 0 0.75rem 0.75rem;
          color: var(--workspace-ink) !important;
          font-size: 15px;
        }
        .quill-custom-wrapper .ql-editor {
          min-height: 320px !important;
          max-height: 480px !important;
          overflow-y: auto !important;
          padding: 18px !important;
          line-height: 1.7 !important;
        }
        .quill-custom-wrapper .ql-editor.ql-blank::before {
          color: var(--workspace-muted) !important;
          font-style: normal;
        }
      `}</style>

      {/* HEADER & THANH TÌM KIẾM */}
      <div className="flex-shrink-0 mb-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
              <Newspaper className="text-amber-500" /> Quản Lý Tin Tức & Duyệt Bài
            </h1>
            <p className="text-sm text-slate-400 mt-1">Quản lý nội dung sự kiện và xét duyệt bài viết do nhân viên gửi lên.</p>
          </div>
          <button onClick={handleOpenCreate} className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2.5 rounded-xl font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20">
            <Plus size={18} /> Viết Bài Mới
          </button>
        </div>

        {/* BỘ LỌC TAB VÀ TÌM KIẾM */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 w-full sm:w-auto">
            <button 
              onClick={() => setActiveTab('ALL')}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'ALL' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Tất cả bài viết ({news.length})
            </button>
            <button 
              onClick={() => setActiveTab('PENDING')}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${activeTab === 'PENDING' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <Clock size={14} /> Chờ duyệt
              {pendingCount > 0 && (
                <span className="bg-rose-500 text-white px-1.5 py-0.2 rounded-full text-[10px] font-black">{pendingCount}</span>
              )}
            </button>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
            <input type="text" placeholder="Tìm kiếm tiêu đề bài viết..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2 pl-10 pr-4 text-sm text-slate-100 focus:border-amber-500 transition"/>
          </div>
        </div>
      </div>

      {/* DANH SÁCH BÀI VIẾT */}
      <div className="flex-1 min-h-0 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse relative">
            <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 font-bold shadow-sm">
              <tr>
                <th className="p-4 pl-6">Bài Viết</th>
                <th className="p-4">Tác Giả</th>
                <th className="p-4 text-center">Trạng Thái Duyệt</th>
                <th className="p-4">Ngày Đăng</th>
                <th className="p-4 text-right pr-6">Hành Động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loading ? (
                <tr><td colSpan="5" className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải danh sách bài viết…" /></td></tr>
              ) : filteredNews.length === 0 ? (
                <tr><td colSpan="5" className="p-8 text-center text-slate-400">Không có bài viết nào trong danh sách này!</td></tr>
              ) : (
                filteredNews.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30 transition group">
                    <td className="p-4 pl-6">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-12 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden flex-shrink-0">
                          <MediaImage 
                            src={item.imageUrls?.[0] || DEFAULT_NEWS_IMAGE}
                            alt={item.title} 
                            className="w-full h-full object-cover" 
                          />
                        </div>
                        <div>
                          <p className="font-bold text-slate-200 line-clamp-1">{item.revision?.title || item.title}</p>
                          {item.reviewNote && <p className="mt-1 break-words text-xs text-rose-300">{item.reviewNote}</p>}
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{item.summary || 'Không có mô tả'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-slate-300 font-medium">{item.authorName || 'Quản trị viên'}</td>
                    <td className="p-4 text-center">
                      <NewsStatus item={item} />
                    </td>
                    <td className="p-4 text-sm text-slate-400">{formatDateTime(item.createdAt)}</td>
                    <td className="p-4 pr-6 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <NewsWorkflowControls item={item} applyAction={adminNewsApi.applyAction} onUpdated={fetchNews} />
                        {item.canEdit && <button onClick={() => handleOpenEdit(item)} className="rounded-lg bg-slate-800 p-2 text-slate-400 hover:text-amber-400" title="Chỉnh sửa"><Edit size={16} /></button>}
                        {item.canDelete && <button onClick={() => { setSelectedNews(item); setIsDeleteOpen(true); }} className="rounded-lg bg-slate-800 p-2 text-slate-400 hover:text-rose-400" title="Xóa"><Trash2 size={16} /></button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL THÊM / SỬA */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-5xl rounded-3xl p-6 md:p-8 shadow-2xl relative my-6 max-h-[92vh] overflow-y-auto">
            <button onClick={() => { setIsFormOpen(false); setImages([]); }} className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 p-1"><X size={22} /></button>
            <h2 className="text-xl font-bold text-amber-500 mb-6 flex items-center gap-2">
              {formMode === 'CREATE' ? <Plus size={22} /> : <Edit size={22} />} {formMode === 'CREATE' ? 'Đăng Bài Viết Mới' : 'Cập Nhật Bài Viết'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Tiêu Đề <span className="text-rose-500">*</span></label>
                <input type="text" required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-3 px-4 text-sm text-slate-100 focus:border-amber-500 transition" placeholder="Nhập tiêu đề bài viết..." />
              </div>
              
              {formData.reviewNote && <p className="text-sm text-rose-300">{formData.reviewNote}</p>}
              {formData.canPublish ? (
              <div className="flex items-center pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={formData.isPublished} onChange={e => setFormData({...formData, isPublished: e.target.checked})} className="w-5 h-5 accent-amber-500 rounded" />
                  <span className="text-sm font-bold text-slate-300">Công khai bài viết ngay sau khi lưu </span>
                </label>
              </div>
              ) : <p className="text-sm text-amber-300">Bài viết sẽ được gửi duyệt khi lưu.</p>}


              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Tóm Tắt Ngắn (Summary) <span className="text-rose-500">*</span></label>
                <textarea rows="2" required value={formData.summary} onChange={e => setFormData({...formData, summary: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 resize-none" placeholder="Viết mô tả tóm tắt thu hút người đọc..."></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Nội Dung Bài Viết <span className="text-rose-500">*</span></label>
                <div className="quill-custom-wrapper" onPasteCapture={handleInlineImage} onDropCapture={handleInlineImage}>
                  <ReactQuill 
                    theme="snow" 
                    value={formData.content} 
                    onChange={(content) => setFormData({...formData, content})} 
                    modules={quillModules}
                    formats={quillFormats}
                    placeholder="Soạn thảo bài viết của bạn tại đây..."
                  />
                </div>
              </div>

              <NewsImageFields images={images} onChange={setImages} disabled={saving} />

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800 mt-6">
                <button type="button" onClick={() => { setIsFormOpen(false); setImages([]); }} className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition">Hủy</button>
                <button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-8 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-amber-500/20">
                  {saving && <Loader2 className="animate-spin" size={16} />} Lưu Bài Viết
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XÓA */}
      {isDeleteOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center">
            <div className="flex justify-center mb-4"><div className="p-3 bg-rose-500/10 text-rose-500 rounded-full"><Trash2 size={40} /></div></div>
            <h3 className="text-lg font-bold text-slate-100 mb-2">Xóa bài viết?</h3>
            <p className="text-sm text-slate-400 mb-6">Bạn có chắc muốn xóa bài <b>{selectedNews?.title}</b>? Hành động này không thể hoàn tác.</p>
            <div className="flex gap-3">
              <button onClick={() => setIsDeleteOpen(false)} className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition">Hủy</button>
              <button onClick={confirmDelete} disabled={saving} className="flex-1 py-2.5 rounded-xl font-bold bg-rose-500 text-white hover:bg-rose-600 transition flex items-center justify-center gap-2">
                {saving && <Loader2 className="animate-spin" size={16} />} Xóa ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT POPUP */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
};

export default NewsManagementPage;
