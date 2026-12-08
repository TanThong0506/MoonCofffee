import CustomerNotice from '../components/CustomerNotice';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import ImageFileField from '../../../components/ImageFileField';
import { RatingInput, RatingStars } from '../../../components/RatingStars';
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import customerOrderApi from '../../../api/public/publicCustomerOderapi';
import customerFeedbackApi from '../../../api/public/customerFeedbackApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import {
  ChevronLeft,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Receipt,
  Coffee,
  User,
  Edit3,
  Save,
  X
} from 'lucide-react';

const unwrapData = (res) => res?.result ?? res?.data ?? res;
const reviewable = (item) => item.id && (item.productId || item.comboId) && ['SERVED', 'COMPLETED'].includes(item.status);

const RATING_LABELS = {
  1: 'Rất tệ',
  2: 'Không hài lòng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Tuyệt vời!'
};

const CustomerFeedbackPage = () => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const orderId = searchParams.get('orderId');
  const productId = searchParams.get('productId');
  const orderItemParam = searchParams.get('orderItemId');
  const initialMode = searchParams.get('mode') || 'create'; // 'create' | 'view' | 'edit'
  const returnTableId = searchParams.get('returnTableId');

  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [orderDetail, setOrderDetail] = useState(null);
  const [orderItemId, setOrderItemId] = useState('');
  const [myReview, setMyReview] = useState(null);
  const [productReviews, setProductReviews] = useState(null);
  const [eligibilityError, setEligibilityError] = useState('');

  // Form state
  const [rating, setRating] = useState(0);
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [toast, setToast] = useState(null);

  const storedUser = JSON.parse(localStorage.getItem('user_info') || localStorage.getItem('user') || '{}');
  const currentUserId = storedUser.id || storedUser.userId || null;

  const showToast = (type, message) => {
    setToast({ type, message });
  };

  const handleBack = () => {
    if (returnTableId && /^[1-9][0-9]*$/.test(returnTableId)) {
      navigate(`/order/table/${returnTableId}`, {
        replace: true,
        state: { feedbackReceiptOrderId: orderId },
      });
      return;
    }

    const search = orderId ? `?${new URLSearchParams({ orderId })}` : '';
    navigate(`/orders${search}`, { replace: true });
  };

  const syncFormWithReview = (review) => {
    if (!review) return;
    setRating(Number(review.rating) || 0);
    setContent(review.content || '');
    setImageUrl(review.imageUrl || '');
    setImageFile(null);
  };

  useEffect(() => {
    const initPageData = async () => {
      setLoading(true);
      setEligibilityError('');

      try {
        if (orderId) {
          const orderRes = await customerOrderApi.getOrderDetailById(orderId).catch(() => null);
          const detail = unwrapData(orderRes);
          setOrderDetail(detail);
          const choices = (detail?.items ?? []).filter(reviewable);
          const initialItem = choices.find((item) => String(item.id) === orderItemParam)
            ?? choices.find((item) => item.productId != null && String(item.productId) === productId);
          setOrderItemId(initialItem ? String(initialItem.id) : '');

          const existingRes = await customerFeedbackApi.getFeedbackByOrder(orderId).catch(() => null);
          const existingData = existingRes ? unwrapData(existingRes) : null;

          if (existingData && existingData.id) {
            setMyReview(existingData);
            syncFormWithReview(existingData);
            setMode(initialMode === 'edit' ? 'edit' : 'view');
          } else {
            setMyReview(null);
            setRating(0);
            setContent('');
            setImageUrl('');
            setImageFile(null);
            const eligRes = await customerFeedbackApi.checkEligibility(orderId, currentUserId).catch((err) => {
              const msg = err.response?.data?.message || err.response?.data || 'Bạn chưa đủ điều kiện đánh giá đơn hàng này.';
              setEligibilityError(typeof msg === 'string' ? msg : 'Không đủ điều kiện đánh giá.');
              return null;
            });

            const eligData = eligRes ? unwrapData(eligRes) : null;
            if (eligData && eligData.eligible === false) {
              setEligibilityError(eligData.reason || 'Đơn hàng chưa đủ điều kiện đánh giá.');
            }
            setMode('create');
          }
        }

      } catch (err) {
        console.error('Lỗi tải dữ liệu trang đánh giá:', err);
      } finally {
        setLoading(false);
      }
    };

    initPageData();
  }, [orderId, productId, orderItemParam]);

  const handleDelete = async () => {
    if (!myReview?.id || submitting) return;
    setSubmitting(true);
    try {
      await customerFeedbackApi.deleteFeedback(myReview.id);
      setConfirmDelete(false);
      setMyReview(null);
      setMode('create');
      setContent('');
      setRating(0);
      setImageUrl('');
      setImageFile(null);
      setOrderItemId('');
      showToast('success', 'Đã xóa đánh giá.');
    } catch (error) {
      showToast('error', getApiErrorMessage(error, 'Chưa xóa được đánh giá. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = () => {
    setConfirmDelete(false);
    syncFormWithReview(myReview);
    setMode('edit');
  };

  const handleCancelEdit = () => {
    syncFormWithReview(myReview);
    setMode('view');
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (mode === 'create' && !orderItemId) return showToast('error', 'Vui lòng chọn sản phẩm cần đánh giá.');
    if (!rating) return showToast('error', 'Vui lòng chọn số sao đánh giá.');
    if (!content.trim()) {
      return showToast('error', 'Vui lòng nhập cảm nhận của bạn!');
    }

    setSubmitting(true);
    try {
      let savedReview = null;

      if (mode === 'edit' && myReview?.id) {
        const res = await customerFeedbackApi.updateFeedback(myReview.id, {
          orderDetailId: Number(orderId),
          customerId: currentUserId,
          rating,
          content: content.trim(),
          imageFile,
          removeImage: !imageUrl && !imageFile && Boolean(myReview?.imageUrl)
        });
        savedReview = unwrapData(res);
        showToast('success', 'Đã cập nhật đánh giá của bạn thành công!');
      } else {
        const res = await customerFeedbackApi.createFeedback({
          orderDetailId: Number(orderId),
          orderItemId: Number(orderItemId),
          customerId: currentUserId,
          rating,
          content: content.trim(),
          imageFile,
          removeImage: !imageUrl && !imageFile && Boolean(myReview?.imageUrl)
        });
        savedReview = unwrapData(res);
        showToast('success', 'Cảm ơn bạn! Đánh giá của bạn đã được ghi nhận.');
      }

      setMyReview(savedReview);
      syncFormWithReview(savedReview);
      setMode('view');

    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data || 'Thao tác thất bại!';
      showToast('error', typeof msg === 'string' ? msg : 'Thao tác thất bại!');
    } finally {
      setSubmitting(false);
    }
  };

  const orderItems = Array.isArray(orderDetail?.items)
    ? orderDetail.items.filter((i) => String(i.status || '').toUpperCase() !== 'CANCELLED')
    : [];

  const choices = orderItems.filter(reviewable);
  const highlightedItem = mode === 'create'
    ? choices.find((item) => String(item.id) === orderItemId)
    : orderItems.find((item) => (myReview?.productId != null && item.productId === myReview.productId)
        || (myReview?.comboId != null && item.comboId === myReview.comboId));
  const reviewedProductId = myReview?.productId ?? highlightedItem?.productId;

  useEffect(() => {
    let active = true;
    setProductReviews(null);
    if (reviewedProductId) {
      customerFeedbackApi.getFeedbacksByProduct(reviewedProductId)
        .then((response) => { if (active) setProductReviews(unwrapData(response)); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [reviewedProductId, myReview]);

  return (
    <div className="coffee-customer-frame coffee-customer-page">
      <header className="coffee-customer-page-header">
        <div className="flex min-w-0 items-center gap-3">
          <button aria-label="Quay lại hóa đơn" type="button" onClick={handleBack} className="coffee-customer-pill coffee-customer-icon-button">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <h1 className="coffee-customer-title min-w-0">
            {mode === 'view' ? 'Đánh giá của bạn' : mode === 'edit' ? 'Chỉnh sửa đánh giá' : 'Đánh giá thức uống'}
          </h1>
        </div>
      </header>

      {/* TOAST */}
      {toast && <CustomerNotice {...toast} noticeKey={toast} floating onClose={() => setToast(null)} />}

      <div className="coffee-feedback-layout grid gap-6">
        {loading ? (
          <LoadingState message="Đang tải thông tin đánh giá…" />
        ) : (
          <>
            {/* THÔNG TIN HÓA ĐƠN & MÓN ĐÃ CHỌN */}
            {orderId && (
              <div className="coffee-feedback-order coffee-customer-surface space-y-3 p-5">
                <div className="flex items-center justify-between text-xs text-[#7A6250] border-b border-dashed border-[#E5DBCB] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1C140E]">
                    <Receipt size={15} className="text-[#8C6239]" />
                    Hóa đơn #{orderId}
                  </span>
                </div>

                {highlightedItem ? (
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#FBF6EE] border border-[#EADFCF] flex items-center justify-center overflow-hidden shrink-0">
                      {(highlightedItem.productImage || highlightedItem.imageUrl || highlightedItem.product?.imageUrl) ? (
                        <MediaImage
                          src={highlightedItem.productImage || highlightedItem.imageUrl || highlightedItem.product?.imageUrl}
                          alt={highlightedItem.productName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Coffee size={24} className="text-[#8C6239]" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-extrabold text-[#1C140E] text-sm">
                        {highlightedItem.productName || highlightedItem.product?.name}
                        {highlightedItem.sizeName && ` (${highlightedItem.sizeName})`}
                      </h3>
                    </div>
                  </div>
                ) : myReview && <p className="text-xs text-[#7A6250]">Đánh giá hóa đơn #{orderId}</p>}
              </div>
            )}

            {/* CHẾ ĐỘ 1: XEM LẠI ĐÁNH GIÁ CỦA MÌNH + NÚT SỬA */}
            {mode === 'view' && myReview ? (
              <div className="coffee-feedback-main coffee-customer-surface space-y-4 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15803D] bg-[#DCFCE7] border border-[#BBF7D0] px-3 py-1 rounded-full">
                    <CheckCircle2 size={14} /> Đã đánh giá hóa đơn này
                  </span>
                  <span className="text-xs text-[#7A6250]">
                    {myReview.createdAt
                      ? new Date(myReview.createdAt).toLocaleString('vi-VN')
                      : ''}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <RatingStars value={myReview.rating} size={24} />
                  <span className="text-sm font-extrabold text-[#8C6239]">
                    {RATING_LABELS[myReview.rating] || `${myReview.rating} sao`}
                  </span>
                </div>

                {Array.isArray(myReview.orderedItems) && myReview.orderedItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {myReview.orderedItems.map((itemLabel, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] font-bold bg-[#FBF6EE] border border-[#EADFCF] text-[#5A4333] px-2.5 py-1 rounded-lg"
                      >
                        {itemLabel}
                      </span>
                    ))}
                  </div>
                )}

                <div className="bg-[#FCFAF7] p-4 rounded-2xl border border-[#EADFCF] text-sm text-[#2C1E16] leading-relaxed whitespace-pre-line">
                  {myReview.content}
                </div>

                {myReview.imageUrl && (
                  <div className="rounded-2xl overflow-hidden border border-[#EADFCF] max-h-72">
                    <MediaImage
                      src={myReview.imageUrl}
                      alt="Ảnh đánh giá"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button aria-label="Quay lại hóa đơn"
                    type="button"
                    onClick={handleBack}
                    className="coffee-customer-pill coffee-customer-icon-button"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="coffee-customer-pill coffee-customer-primary flex-1"
                  >
                    <Edit3 size={15} />
                    <span>Sửa đánh giá</span>
                  </button>
                </div>
                {confirmDelete ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5DBCB] p-3 text-sm">
                    <p className="grow">Bạn muốn xóa đánh giá này?</p>
                    <button type="button" disabled={submitting} onClick={() => setConfirmDelete(false)} className="coffee-customer-pill">Giữ lại</button>
                    <button type="button" disabled={submitting} onClick={handleDelete} className="coffee-customer-pill text-red-800">Xác nhận xóa</button>
                  </div>
                ) : <button type="button" onClick={() => setConfirmDelete(true)} className="text-sm font-semibold text-red-800 underline underline-offset-4">Xóa đánh giá</button>}
              </div>
            ) : eligibilityError && mode === 'create' ? (
              /* TRƯỜNG HỢP CHƯA ĐỦ ĐIỀU KIỆN ĐÁNH GIÁ */
              <div className="coffee-customer-surface space-y-4 p-6 text-center">
                <AlertCircle size={40} className="mx-auto text-red-500" />
                <h3 className="font-serif font-bold text-lg text-[#1C140E]">Chưa thể gửi đánh giá</h3>
                <p className="text-sm text-[#5A4333]">{eligibilityError}</p>
                <button aria-label="Quay lại hóa đơn"
                  type="button"
                  onClick={handleBack}
                  className="coffee-customer-pill coffee-customer-icon-button"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
              </div>
            ) : orderId ? (
              /* CHẾ ĐỘ 2 & 3: FORM ĐÁNH GIÁ MỚI HOẶC CHỈNH SỬA ĐÁNH GIÁ */
              <form
                onSubmit={handleSubmitForm}
                className="coffee-feedback-main coffee-customer-surface space-y-5 p-4 sm:p-6"
              >
                {mode === 'create' && <label className="block space-y-1 text-sm font-semibold">
                  <span>Sản phẩm cần đánh giá</span>
                  <select value={orderItemId} required disabled={submitting} onChange={(event) => setOrderItemId(event.target.value)}
                    className="w-full rounded-xl border border-[#E5DBCB] bg-[#FCFAF7] p-2.5">
                    <option value="">Chọn sản phẩm</option>
                    {choices.map((item) => <option key={item.id} value={item.id}>
                      {item.productName}{item.sizeName ? ` · ${item.sizeName}` : ''}
                    </option>)}
                  </select>
                </label>}
                <RatingInput className="text-center" label="Bạn đánh giá trải nghiệm thế nào?"
                  value={rating} onChange={setRating} labels={RATING_LABELS} disabled={submitting} />

                <div>
                  <label className="block text-[11px] font-extrabold text-[#7A6250] uppercase tracking-wider mb-1.5">
                    Cảm nhận của bạn *
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Chia sẻ hương vị đồ uống, thái độ phục vụ hoặc không gian quán..."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full bg-[#FCFAF7] rounded-2xl border border-[#E5DBCB] p-3.5 text-sm text-[#1C140E] focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/30 focus:border-[#9C7649] resize-none"
                    required
                  />
                </div>

                <div>
                  <ImageFileField label="ảnh đánh giá" file={imageFile} existingUrl={imageUrl} onChange={setImageFile}
                    disabled={submitting} className="h-32 text-[#7A6250] [&>img]:object-contain" />
                  {(imageFile || imageUrl) && (
                    <div className="mt-2">
                      <button type="button" disabled={submitting}
                        onClick={() => { setImageFile(null); setImageUrl(''); }}
                        className="text-xs font-semibold text-rose-700 hover:underline">Bỏ ảnh</button>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 pt-2">
                  {mode === 'edit' ? (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="coffee-customer-pill flex-1"
                    >
                      <X size={15} />
                      <span>Hủy sửa</span>
                    </button>
                  ) : (
                    <button aria-label="Không đánh giá, quay lại hóa đơn"
                      type="button"
                      onClick={handleBack}
                      className="coffee-customer-pill coffee-customer-icon-button"
                    >
                      <ChevronLeft size={20} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="coffee-customer-pill coffee-customer-primary flex-1 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : mode === 'edit' ? (
                      <>
                        <Save size={15} />
                        <span>Lưu cập nhật</span>
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        <span>Gửi đánh giá</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : null}

            {/* ĐÁNH GIÁ TỪ KHÁCH HÀNG KHÁC VỀ SẢN PHẨM NÀY */}
            {productReviews && (
              <div className="coffee-feedback-others coffee-customer-surface space-y-4 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E5DBCB] pb-3">
                  <div>
                    <h3 className="font-serif font-bold text-[#1C140E] text-base">
                      Đánh Giá Từ Khách Hàng Khác
                    </h3>
                    <p className="text-xs text-[#7A6250]">
                      {productReviews.totalReviews || 0} lượt đánh giá
                    </p>
                  </div>
                  <RatingStars value={productReviews.averageRating} size={16} />
                </div>

                {Array.isArray(productReviews.feedbacks) && productReviews.feedbacks.length > 0 ? (
                  <div className="space-y-3">
                    {productReviews.feedbacks.map((fb) => (
                      <div
                        key={fb.id}
                        className="p-4 rounded-2xl bg-[#FCFAF7] border border-[#EADFCF] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-[#3D291D] text-[#C6A15B] flex items-center justify-center">
                              <User size={13} />
                            </div>
                            <span className="font-extrabold text-xs text-[#1C140E]">
                              {fb.customerName}
                            </span>
                          </div>
                          <RatingStars value={fb.rating} size={13} />
                        </div>
                        <p className="text-xs text-[#5A4333] leading-relaxed">{fb.content}</p>
                        {fb.imageUrl && (
                          <MediaImage
                            src={fb.imageUrl}
                            alt="Feedback"
                            className="w-24 h-24 object-cover rounded-xl border border-[#EADFCF]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#A89B90] text-center py-4">
                    Chưa có đánh giá nào khác cho sản phẩm này.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CustomerFeedbackPage;
