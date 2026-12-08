import ActionNotice from '../../../components/ActionNotice';
import { Link } from 'react-router-dom';
import NewsImageFields from '../../shared/news/NewsImageFields';
import { prepareNewsImages } from '../../shared/news/newsImages';
import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import MediaImage from '../../../components/MediaImage';
import { isPendingNews, NewsStatus, NewsWorkflowControls } from '../../shared/news/NewsWorkflowControls';
import { NewsContent } from '../../shared/news/NewsContent';
import React, { useState, useEffect } from 'react';
import { staffNewsApi } from '../../../api/staff/staffNewsApi';
import { 
  ChevronLeft, Search, Plus, 
  Edit, Clock, FileText, CheckCircle2, X, Loader2, Maximize2, Trash2
} from 'lucide-react';

// COMPONENT HIỂN THỊ ALBUM ẢNH TIN TỨC CHUẨN TỶ LỆ & SANG TRỌNG
const DetailImageGallery = ({ images, onImageClick }) => {
  if (!images || images.length === 0) return null;

  // 1 ẢNH: Căn giữa, tỷ lệ gọn gàng, bỏ khung xám thừa
  if (images.length === 1) {
    return (
      <div className="w-full flex justify-center my-6">
        <div 
          onClick={() => onImageClick && onImageClick(images[0])}
          className="relative overflow-hidden rounded-2xl shadow-sm border border-slate-100 group cursor-pointer max-w-xl w-full max-h-[360px]"
        >
          <MediaImage 
            src={images[0]} 
            alt="News detail" 
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
          />
          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white gap-1.5 font-medium text-xs">
            <Maximize2 size={14} /> Click để phóng to
          </div>
        </div>
      </div>
    );
  }

  // 2 ẢNH: Xếp song song 2 bên nhỏ nhắn
  if (images.length === 2) {
    return (
      <div className="grid grid-cols-2 gap-3 my-6 max-w-xl mx-auto h-48 md:h-60 rounded-2xl overflow-hidden">
        {images.map((img, idx) => (
          <div 
            key={idx} 
            onClick={() => onImageClick && onImageClick(img)}
            className="relative overflow-hidden rounded-xl border border-slate-100 group cursor-pointer h-full"
          >
            <MediaImage src={img} alt={`Pic ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
              <Maximize2 size={14} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 3 ẢNH: Xếp 3 cột nhỏ nhắn xen kẽ cực kỳ hiện đại
  return (
    <div className="grid grid-cols-3 gap-2.5 my-6 max-w-xl mx-auto h-40 md:h-52 rounded-2xl overflow-hidden">
      {images.slice(0, 3).map((img, idx) => (
        <div 
          key={idx} 
          onClick={() => onImageClick && onImageClick(img)}
          className="relative overflow-hidden rounded-xl border border-slate-100 group cursor-pointer h-full shadow-sm"
        >
          <MediaImage src={img} alt={`Pic ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
            <Maximize2 size={14} />
          </div>
        </div>
      ))}
    </div>
  );
};

const StaffNewsPage = () => {
  const ask = useActionDialog();
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [canPublishDirectly, setCanPublishDirectly] = useState(false);
  const [publishOnSave, setPublishOnSave] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('ALL');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedNews, setSelectedNews] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const canPublishOnSave = selectedNews ? selectedNews.canPublishOnSave : canPublishDirectly;
  
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');

  const [images, setImages] = useState([]);

  const [notification, setNotification] = useState({ isOpen: false, type: 'success', message: '' });

  const showNotify = (type, message) => {
    setNotification({ isOpen: true, type, message });
  };

  const fetchNews = async () => {
    setLoading(true);
    try {
      const [res, capabilities] = await Promise.all([staffNewsApi.getAllNews(), staffNewsApi.getCapabilities()]);
      setCanPublishDirectly(capabilities.canPublishDirectly === true);
      let list = [];
      if (Array.isArray(res?.data?.data)) {
        list = res.data.data;
      } else if (Array.isArray(res?.data)) {
        list = res.data;
      } else if (Array.isArray(res)) {
        list = res;
      }
      setNews(list); 
    } catch (error) {
      showNotify('error', error.response?.data?.message || 'Không thể tải tin tức.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNews();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanTitle = (title || '').trim();
    const cleanSummary = (summary || '').trim();
    const cleanContent = (content || '').trim();

    if (!cleanTitle) {
      showNotify('error', 'Vui lòng nhập tiêu đề bài viết!');
      return;
    }
    if (!cleanSummary) {
      showNotify('error', 'Vui lòng nhập tóm tắt ngắn!');
      return;
    }
    if (!cleanContent) {
      showNotify('error', 'Vui lòng nhập nội dung chi tiết bài viết!');
      return;
    }

    setLoading(true);
    try {
      const { data: imageData, files } = prepareNewsImages(images);
      const submitData = { 
        title: cleanTitle,
        summary: cleanSummary,
        content: cleanContent,
        ...imageData,
        isPublished: canPublishOnSave ? publishOnSave : undefined
      };

      const result = selectedNews
        ? await staffNewsApi.updateNews(selectedNews.id, submitData, files)
        : await staffNewsApi.createNews(submitData, files);
      showNotify('success', result.reviewStatus === 'PENDING' ? 'Đã gửi yêu cầu chờ duyệt.' : 'Đã lưu bài viết.');
      setIsModalOpen(false);
      resetForm();
      fetchNews();
    } catch (error) {
      console.error("LỖI GỬI API CHI TIẾT:", error.response || error);
      const errData = error.response?.data;
      const errMessage = typeof errData === 'string' 
        ? errData 
        : (errData?.message || error.message || "Lưu thất bại! Kiểm tra lại thông tin.");
      showNotify('error', errMessage);
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (article) => {
    const source = article.revision || article;
    setSelectedNews(article);
    setTitle(source.title || '');
    setSummary(source.summary || '');
    setContent(source.content || '');
    setImages(source.imageUrls || []);
    setPublishOnSave(Boolean(article.isPublished));
    setIsModalOpen(true);
  };

  const resetForm = () => {
    setSelectedNews(null);
    setPublishOnSave(canPublishDirectly);
    setTitle('');
    setSummary('');
    setContent('');
    setImages([]);
  };

  const handleDelete = async (article) => {
    if (!(await ask({ title: 'Xóa bài viết', message: `Xác nhận xóa bài viết "${article.title}"?`, confirmLabel: 'Xóa bài viết', danger: true }))) return;
    try {
      await staffNewsApi.deleteNews(article.id);
      await fetchNews();
      showNotify('success', 'Đã xóa bài viết.');
    } catch (error) {
      showNotify('error', error.response?.data?.message || 'Không thể xóa bài viết.');
    }
  };

  const myNewsCount = news.filter(item => item.ownedByViewer).length;
  const displayedNews = news.filter(item => {
    const search = searchTerm.toLowerCase();
    const matchSearch = (item.revision?.title || item.title || '').toLowerCase().includes(search)
      || (item.summary || '').toLowerCase().includes(search);
    return matchSearch && (filter !== 'MINE' || item.ownedByViewer) && (filter !== 'PENDING' || isPendingNews(item));
  });


  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-8 lg:px-16 font-sans pb-24 text-slate-800">
      
      {/* HEADER SECTION */}
      <div className="max-w-4xl mx-auto mb-8 mt-2">
        <div className="flex items-center gap-3.5 mb-6">
          <Link to="/staff/dashboard" aria-label="Về trang chủ nhân viên" title="Trang chủ"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100">
            <ChevronLeft size={20} aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-2xl md:text-4xl font-black text-slate-900 tracking-tight">TIN TỨC NỘI BỘ</h1>
            <p className="text-sm md:text-base text-slate-500 font-medium mt-0.5">Tạo và theo dõi bài viết thông báo của cửa hàng</p>
          </div>
        </div>
        
        <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-3.5 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex flex-nowrap gap-2 p-1 bg-slate-100 rounded-xl w-full lg:w-fit max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button 
              onClick={() => setFilter('ALL')}
              className={`flex-none whitespace-nowrap px-5 py-2 rounded-lg text-sm font-bold transition-all ${filter === 'ALL' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              Tất cả bài viết ({news.length})
            </button>
            <button 
              onClick={() => setFilter('MINE')}
              className={`flex-none whitespace-nowrap px-5 py-2 rounded-lg text-sm font-bold transition-all ${filter === 'MINE' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              Bài viết của tôi ({myNewsCount})
            </button>
            <button type="button" onClick={() => setFilter('PENDING')}
              className={`flex-none whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold ${filter === 'PENDING' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              Chờ duyệt ({news.filter(isPendingNews).length})
            </button>
          </div>

          <div className="flex gap-3 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-64">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Tìm kiếm tin tức..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-sm font-medium"
              />
            </div>
            <button 
              onClick={() => { resetForm(); setIsModalOpen(true); }}
              className="bg-slate-900 text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-emerald-600 transition-all active:scale-95 shrink-0"
            >
              <Plus size={18} /> <span className="hidden md:inline">Viết bài mới</span>
            </button>
          </div>
        </div>
      </div>

      {/* FEED BÀI VIẾT - SẠCH SẼ, SANG TRỌNG */}
      <div className="max-w-4xl mx-auto space-y-4">
        {loading && news.length === 0 ? (
          <LoadingState tone="staff" message="Đang tải tin tức…" />
        ) : displayedNews.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-300">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <FileText size={28} className="text-slate-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-700 mb-1">Chưa có bài viết nào</h3>
            <p className="text-slate-500 text-sm">Hãy tạo bài viết đầu tiên ngay hôm nay nhé!</p>
          </div>
        ) : (
          displayedNews.map(article => (
            <article key={article.id} className="bg-white rounded-2xl p-5 md:p-6 shadow-sm hover:shadow-md border border-slate-100 transition-all">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-sm shadow-inner">
                    {article.authorName ? article.authorName.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{article.authorName || 'Người dùng ẩn danh'}</p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 font-medium">
                      <Clock size={11} /> {article.createdAt ? new Date(article.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: 'short', year: 'numeric' }) : '---'}
                    </p>
                  </div>
                </div>

                <NewsStatus item={article} />
              </div>

              {article.reviewNote && <p className="mb-2 break-words text-sm text-rose-700">{article.reviewNote}</p>}
              <div className="mb-3 flex flex-wrap gap-2">
                <NewsWorkflowControls item={article} applyAction={staffNewsApi.applyAction} onUpdated={fetchNews} light />
                {article.canEdit && <button type="button" onClick={() => openEditModal(article)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-blue-700" title="Sửa bài viết"><Edit size={15} /></button>}
                {article.canDelete && <button type="button" onClick={() => handleDelete(article)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-rose-700" title="Xóa bài viết"><Trash2 size={15} /></button>}
              </div>
              {/* CHỈ HIỂN THỊ TIÊU ĐỀ VÀ TÓM TẮT TRÊN MÀN HÌNH CHÍNH */}
              <div className="cursor-pointer group" onClick={() => { setSelectedNews(article); setIsDetailOpen(true); }}>
                <h2 className="text-lg md:text-xl font-bold text-slate-900 mb-1.5 group-hover:text-emerald-600 transition-colors leading-snug">
                  {article.revision?.title || article.title}
                </h2>
                <p className="text-slate-500 line-clamp-2 text-sm leading-relaxed whitespace-pre-line">
                  {article.revision?.summary ?? article.summary}
                </p>
              </div>
            </article>
          ))
        )}
      </div>

      {/* MODAL TẠO / SỬA BÀI VIẾT */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 md:px-6 md:py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
              <div>
                <h2 className="text-lg font-black text-slate-900">{selectedNews ? 'Chỉnh sửa bài viết' : 'Viết bài mới'}</h2>
                {!canPublishOnSave && <p className="text-xs font-medium text-slate-500">Bài mới và bản sửa sẽ được gửi tới người có quyền duyệt.</p>}
              </div>
              <button onClick={() => setIsModalOpen(false)} className="w-8 h-8 bg-slate-50 hover:bg-rose-50 hover:text-rose-500 rounded-full flex items-center justify-center text-slate-400 transition">
                <X size={18} />
              </button>
            </div>
            
            <div className="p-5 md:p-6 overflow-y-auto grow">
              <form id="news-form" onSubmit={handleSubmit} className="space-y-5">
                {selectedNews?.reviewNote && <p className="text-sm text-rose-700">{selectedNews.reviewNote}</p>}
                {canPublishOnSave && (
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={publishOnSave} onChange={(e) => setPublishOnSave(e.target.checked)} />
                    Công khai sau khi lưu
                  </label>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">TIÊU ĐỀ BÀI VIẾT <span className="text-rose-500">*</span></label>
                  <input 
                    required
                    type="text" 
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-3 text-slate-900 font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-slate-50 focus:bg-white transition"
                    placeholder="Nhập tiêu đề tin tức..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">TÓM TẮT NGẮN <span className="text-rose-500">*</span></label>
                  <textarea 
                    required
                    rows={2}
                    value={summary}
                    onChange={e => setSummary(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none bg-slate-50 focus:bg-white transition"
                    placeholder="Đoạn tóm tắt ngắn hiển thị ở màn hình chính..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">NỘI DUNG CHI TIẾT <span className="text-rose-500">*</span></label>
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    <textarea 
                      required
                      rows={8}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      className="w-full p-4 text-slate-800 text-base leading-relaxed focus:outline-none resize-y bg-white"
                      placeholder="Nhập nội dung chi tiết bài viết ở đây..."
                    />
                  </div>
                </div>

                <NewsImageFields images={images} onChange={setImages} disabled={loading} />
              </form>
            </div>

            <div className="px-5 py-3.5 md:px-6 md:py-4 border-t border-slate-100 bg-white flex gap-3 shrink-0">
              <button type="button" onClick={() => setIsModalOpen(false)} className="w-1/3 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition text-sm">
                Đóng
              </button>
              <button 
                form="news-form"
                type="submit" 
                disabled={loading} 
                className={`w-2/3 py-2.5 font-bold rounded-xl transition flex justify-center items-center gap-1.5 text-sm ${loading ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-md shadow-emerald-600/20 active:scale-95'}`}
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : (
                  <>
                    <CheckCircle2 size={16} />
                    {canPublishOnSave ? 'Lưu bài viết' : 'Gửi duyệt'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT BÀI VIẾT (GIAO DIỆN XEM NÂNG CẤP ĐẸP MẮT & TINH TẾ) */}
      {isDetailOpen && selectedNews && (
        <div className="fixed inset-0 bg-white z-[60] overflow-y-auto animate-in fade-in duration-200">
          <div className="sticky top-0 bg-white/90 backdrop-blur-md border-b border-slate-100 z-50 px-4 py-3 md:px-8 shadow-sm">
            <div className="max-w-2xl mx-auto flex justify-between items-center">
              <button aria-label="Quay lại danh sách tin tức" 
                onClick={() => setIsDetailOpen(false)} 
                className="flex items-center gap-2 px-3 py-1.5 -ml-3 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition font-bold text-sm"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-w-2xl mx-auto px-4 md:px-6 pt-6 pb-24">
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 mb-4 leading-snug tracking-tight">{selectedNews.title}</h1>
            
            <div className="flex items-center gap-3 mb-6 border-b border-slate-100 pb-5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-base shadow-inner">
                {selectedNews.authorName ? selectedNews.authorName.charAt(0).toUpperCase() : 'U'}
              </div>
              <div>
                <p className="font-bold text-slate-900 text-sm">{selectedNews.authorName || 'Người dùng ẩn danh'}</p>
                <p className="text-[11px] text-slate-400 font-medium">{selectedNews.createdAt ? new Date(selectedNews.createdAt).toLocaleString('vi-VN', { dateStyle: 'full', timeStyle: 'short' }) : '---'}</p>
              </div>
            </div>

            {selectedNews.summary && (
              <div className="mb-6 border-l-4 border-emerald-500 pl-3.5 py-2.5 bg-slate-50/90 rounded-r-xl pr-3">
                <p className="text-sm md:text-base text-slate-600 font-medium italic leading-relaxed whitespace-pre-line">
                  "{selectedNews.summary}"
                </p>
              </div>
            )}

            {/* ALBUM ẢNH CHUẨN TỶ LỆ, SẠCH VIỀN XÁM */}
            <DetailImageGallery 
              images={selectedNews.imageUrls} 
              onImageClick={(imgUrl) => setPreviewImage(imgUrl)}
            />

            {/* NỘI DUNG CHÍNH BÀI VIẾT */}
            <NewsContent content={selectedNews.content} className="mt-6 whitespace-pre-line text-base leading-relaxed text-slate-700 md:text-lg" />
          </div>
        </div>
      )}

      {/* LIGHTBOX PHÓNG TO ẢNH TRONG BÀI VIẾT CHI TIẾT */}
      {previewImage && (
        <div 
          className="fixed inset-0 bg-black/90 z-[80] flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewImage(null)}
        >
          <button 
            onClick={() => setPreviewImage(null)} 
            className="absolute top-5 right-5 w-10 h-10 bg-white/20 hover:bg-white/30 text-white rounded-full flex items-center justify-center transition"
          >
            <X size={20} />
          </button>
          <MediaImage 
            deliveryWidth={1600} src={previewImage} 
            alt="Full view" 
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl" 
          />
        </div>
      )}

      {notification.isOpen && <ActionNotice {...notification} noticeKey={notification} floating />}
    </div>
  );
};

export default StaffNewsPage;
