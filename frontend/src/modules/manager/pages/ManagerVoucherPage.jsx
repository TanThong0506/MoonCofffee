import ActionNotice from '../../../components/ActionNotice';
import { VoucherAudienceBadge, VoucherAudienceFields } from '../../../components/VoucherAudienceFields';
import { hasLegacyVoucherAudience, voucherAudienceMatches, voucherRanks } from '../../../utils/voucherAudience';
import { VoucherDateFields, VoucherScopeFields } from '../../../components/VoucherRulesFields';
import { PRODUCT_VOUCHER_SCOPE, validateVoucherForm, voucherDateChanged, voucherNow } from '../../../utils/voucherForm';
import { getApiErrorMessage as getVoucherApiMessage } from '../../../api/apiErrors';
import { useRankCatalog } from '../../admin/components/useRankCatalog';
import { rankLabel } from '../../../utils/membership';
import ImageFileField from '../../../components/ImageFileField';
import { formatVND as formatMoneyVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLiveRefresh } from '../../../api/useLiveRefresh';
import { useOutletContext } from 'react-router-dom';
import { adminVoucherApi } from '../../../api/admin/adminVoucherApi';
import {
  Ticket,
  Plus,
  Search,
  Edit3,
  Trash2,
  Crown,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Filter,
  Percent,
  Coins,
  Tag,
  Zap,
  Package,
  ShoppingBag,
  Layers,
  Image as ImageIcon,
  Briefcase,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';

const DENY_MESSAGE = 'Bạn không được phân quyền để làm việc này!';

const ROLE_BADGE_META = {
  OWNER: {
    label: 'Chủ quán',
    icon: Crown,
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  ADMIN: {
    label: 'Quản trị viên',
    icon: ShieldCheck,
    cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
  MANAGER: {
    label: 'Quản lý',
    icon: Briefcase,
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
};

const extractPermList = (source) => {
  if (!Array.isArray(source)) return [];
  return source
    .map((p) => {
      if (typeof p === 'string') return p;
      return p?.permissionCode || p?.code || p?.authority || p?.name || '';
    })
    .filter(Boolean)
    .map((p) => String(p).toUpperCase().replace(/^ROLE_/, '').trim());
};

// Fallback đọc thông tin từ localStorage + JWT nếu component được render ngoài ManagerLayout
const getFallbackAuthInfo = () => {
  try {
    const rawUser =
      localStorage.getItem('user_info') ||
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};

    let role =
      parsedUser?.roleName ||
      parsedUser?.role?.roleName ||
      parsedUser?.role ||
      localStorage.getItem('role') ||
      '';

    let tokenRoles = [];
    let tokenAuthorities = [];
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken');

    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (!role) {
        role =
          payload?.roleName ||
          payload?.role ||
          (Array.isArray(payload?.roles) ? payload.roles[0] : '') ||
          (Array.isArray(payload?.authorities)
            ? payload.authorities.find((a) => String(a).startsWith('ROLE_')) || ''
            : '');
      }
      if (Array.isArray(payload?.roles)) {
        tokenRoles = payload.roles.map((r) =>
          String(r).toUpperCase().replace(/^ROLE_/, '').trim()
        );
      }
      if (Array.isArray(payload?.authorities)) {
        tokenAuthorities = payload.authorities.map((a) => String(a).toUpperCase().trim());
        tokenAuthorities
          .filter((a) => a.startsWith('ROLE_'))
          .forEach((a) => tokenRoles.push(a.replace(/^ROLE_/, '').trim()));
      }
    }

    const normalizedRole = String(role).toUpperCase().replace(/^ROLE_/, '').trim();
    if (normalizedRole) tokenRoles.unshift(normalizedRole);

    const userPerms = [
      ...extractPermList(parsedUser?.permissions),
      ...extractPermList(parsedUser?.permissionCodes),
      ...extractPermList(parsedUser?.role?.permissions),
      ...extractPermList(parsedUser?.authorities),
    ];

    const mergedPermissions = Array.from(
      new Set([
        ...userPerms,
        ...tokenAuthorities
          .filter((a) => !a.startsWith('ROLE_'))
          .map((a) => String(a).toUpperCase().trim()),
      ])
    );

    return {
      user: parsedUser,
      roleName: normalizedRole,
      roles: Array.from(new Set(tokenRoles)),
      permissions: mergedPermissions,
    };
  } catch {
    return { user: {}, roleName: '', roles: [], permissions: [] };
  }
};

const ManagerVoucherPage = () => {
  const outletContext = useOutletContext() || {};
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = outletContext.user || fallbackAuth.user || {};

  // Xác định vai trò hiện tại
  const { currentRole, isAdmin, isFullAccessRole } = useMemo(() => {
    const roleCandidates = [
      outletContext.rawRole,
      typeof currentUserObj?.role === 'string'
        ? currentUserObj.role
        : currentUserObj?.role?.roleName || currentUserObj?.roleName,
      ...(Array.isArray(currentUserObj?.roles)
        ? currentUserObj.roles.map((r) => (typeof r === 'string' ? r : r?.roleName || r?.name))
        : []),
      ...(Array.isArray(currentUserObj?.authorities)
        ? currentUserObj.authorities.map((a) => (typeof a === 'string' ? a : a?.authority))
        : []),
      fallbackAuth.roleName,
      ...(fallbackAuth.roles || []),
    ]
      .filter(Boolean)
      .map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());

    const adminFlag =
      Boolean(outletContext.isAdmin) ||
      roleCandidates.includes('ADMIN') ||
      roleCandidates.includes('SUPER_ADMIN');

    const ownerFlag = Boolean(outletContext.isOwner) || roleCandidates.includes('OWNER');
    const managerFlag = Boolean(outletContext.isManager) || roleCandidates.includes('MANAGER');

    if (adminFlag) {
      return { currentRole: 'ADMIN', isAdmin: true, isFullAccessRole: true };
    }
    if (ownerFlag) {
      return { currentRole: 'OWNER', isAdmin: false, isFullAccessRole: false };
    }
    if (managerFlag) {
      return { currentRole: 'MANAGER', isAdmin: false, isFullAccessRole: false };
    }

    return {
      currentRole: roleCandidates[0] || '',
      isAdmin: false,
      isFullAccessRole: false,
    };
  }, [
    outletContext.rawRole,
    outletContext.isAdmin,
    outletContext.isOwner,
    outletContext.isManager,
    currentUserObj,
    fallbackAuth.roleName,
    fallbackAuth.roles,
  ]);

  // Tổng hợp toàn bộ danh sách quyền từ outletContext + user + localStorage/JWT
  const allGrantedPermissions = useMemo(() => {
    return Array.from(
      new Set([
        ...extractPermList(outletContext.permissions),
        ...extractPermList(outletContext.userPermissions),
        ...extractPermList(currentUserObj?.permissions),
        ...extractPermList(currentUserObj?.permissionCodes),
        ...extractPermList(currentUserObj?.role?.permissions),
        ...extractPermList(currentUserObj?.authorities),
        ...(fallbackAuth.permissions || []),
      ])
    );
  }, [
    outletContext.permissions,
    outletContext.userPermissions,
    currentUserObj,
    fallbackAuth.permissions,
  ]);

  // Kiểm tra quyền chính xác theo từng mã quyền được cấp
  const checkPermission = useCallback(
    (permCodes) => {
      if (isFullAccessRole) return true;
      const codes = (Array.isArray(permCodes) ? permCodes : [permCodes]).map((c) =>
        String(c).toUpperCase().trim()
      );

      if (typeof outletContext.hasPermission === 'function') {
        return codes.some((code) => outletContext.hasPermission(code));
      }

      if (allGrantedPermissions.length > 0) {
        return codes.some((c) => allGrantedPermissions.includes(c));
      }

      return false;
    },
    [isFullAccessRole, outletContext, allGrantedPermissions]
  );

  // Phân tách chi tiết từng quyền cho Voucher
  const canViewVoucher = checkPermission(['VOUCHER_VIEW', 'VOUCHER_MANAGE', 'PROMOTION_MANAGE']);
  const canCreateVoucher = checkPermission(['VOUCHER_CREATE', 'VOUCHER_MANAGE', 'PROMOTION_MANAGE']);
  const canUpdateVoucher = checkPermission(['VOUCHER_UPDATE', 'VOUCHER_MANAGE', 'PROMOTION_MANAGE']);
  const canDeleteVoucher = checkPermission(['VOUCHER_DELETE', 'VOUCHER_MANAGE', 'PROMOTION_MANAGE']);

  // Phân tách chi tiết từng quyền cho Combo
  const canViewCombo = checkPermission(['COMBO_VIEW', 'COMBO_MANAGE', 'PROMOTION_MANAGE']);
  const canCreateCombo = checkPermission(['COMBO_CREATE', 'COMBO_MANAGE', 'PROMOTION_MANAGE']);
  const canUpdateCombo = checkPermission(['COMBO_UPDATE', 'COMBO_MANAGE', 'PROMOTION_MANAGE']);
  const canDeleteCombo = checkPermission(['COMBO_DELETE', 'COMBO_MANAGE', 'PROMOTION_MANAGE']);

  const [activeTab, setActiveTab] = useState('VOUCHERS');

  // ==================== STATE VOUCHER ====================
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRankFilter, setSelectedRankFilter] = useState('ALL_RANKS');
  const membershipRanks = useRankCatalog(canViewVoucher);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [voucherErrors, setVoucherErrors] = useState({});
  const updateVoucherField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setVoucherErrors((current) => ({ ...current, [field]: '', ...(field === 'startDate' ? { endDate: '' } : {}) }));
  };
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    code: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    maxDiscountAmount: '20000',
    minOrderAmount: '50000',
    targetAll: true,
    targetRanks: [],
    voucherScope: 'ALL_BILL',
    productIds: [],
    startDate: '',
    endDate: '',
    usageLimit: '100',
    isActive: true,
  });

  // ==================== STATE COMBO ====================
  const [combos, setCombos] = useState([]);
  const [loadingCombos, setLoadingCombos] = useState(false);
  const [comboSearchTerm, setComboSearchTerm] = useState('');
  const [products, setProducts] = useState([]);

  const [isComboModalOpen, setIsComboModalOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState(null);
  const [submittingCombo, setSubmittingCombo] = useState(false);

  const [comboImageFile, setComboImageFile] = useState(null);

  const [comboForm, setComboForm] = useState({
    name: '',
    description: '',
    imageUrl: '',
    comboPrice: '',
    allowVoucher: true,
    isAvailable: true,
    isVisible: true,
    startDate: '',
    endDate: '',
    items: [],
  });

  // ==================== MODAL XÓA & THÔNG BÁO CHUNG ====================
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    entityType: 'VOUCHER',
    id: null,
    label: '',
  });
  const [modalNotify, setModalNotify] = useState({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
  });

  const formatVND = (amount) => {
    const num = Number(amount);
    if (amount === null || amount === undefined || Number.isNaN(num)) return '0 VND';
    return `${new Intl.NumberFormat('vi-VN').format(num)} VND`;
  };

  const formatLocalDateTime = (dateString) => {
    if (!dateString || !String(dateString).trim()) return null;
    let str = String(dateString).trim();
    if (str.length === 16) {
      str += ':00';
    }
    return str;
  };

  const showNotify = useCallback(
    (type, title, message) => setModalNotify({ isOpen: true, type, title, message }),
    []
  );

  // ==================== API CALLS: VOUCHER ====================
  const fetchVouchers = useCallback(async (silent = false) => {
    if (!canViewVoucher) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const response = await adminVoucherApi.getAllVouchers();
      const dataList = response.data || response || [];
      setVouchers(Array.isArray(dataList) ? dataList : []);
    } catch (err) {
      if (silent) return;
      if (err?.response?.status === 403) {
        showNotify('error', 'Không có quyền', DENY_MESSAGE);
        return;
      }
      const serverMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Không thể tải danh sách Voucher từ máy chủ!';
      console.error('Lỗi tải voucher:', err);
      showNotify('error', 'Lỗi Server', serverMsg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [canViewVoucher, showNotify]);

  // ==================== API CALLS: COMBO & PRODUCTS ====================
  const fetchCombos = useCallback(async (silent = false) => {
    if (!canViewCombo) {
      setLoadingCombos(false);
      return;
    }
    if (!silent) setLoadingCombos(true);
    try {
      const response = await adminVoucherApi.getAllCombos();
      const dataList = response.data || response || [];
      setCombos(Array.isArray(dataList) ? dataList : []);
    } catch (err) {
      console.error('Lỗi tải danh sách Combo:', err);
    } finally {
      if (!silent) setLoadingCombos(false);
    }
  }, [canViewCombo]);

  useLiveRefresh(() => activeTab === 'COMBOS' ? fetchCombos(true) : fetchVouchers(true), {
    enabled: !loading && !loadingCombos && !isModalOpen && !isComboModalOpen,
    intervalMs: 20000,
  });

  const fetchProducts = useCallback(async () => {
    if (!canViewCombo) return;
    try {
      const response = await adminVoucherApi.getProductsForCombo();
      const raw = response.data?.content || response.data?.result || response.data || response || [];
      const list = Array.isArray(raw) ? raw.filter((p) => !p.deletedAt) : [];
      setProducts(list);
    } catch (err) {
      console.error('Lỗi tải danh sách sản phẩm:', err);
    }
  }, [canViewCombo]);

  useEffect(() => {
    fetchVouchers();
    fetchCombos();
    fetchProducts();
  }, [fetchVouchers, fetchCombos, fetchProducts]);

  // Tự chuyển tab nếu user chỉ có quyền xem 1 trong 2
  useEffect(() => {
    if (!canViewVoucher && canViewCombo && activeTab === 'VOUCHERS') {
      setActiveTab('COMBOS');
    } else if (canViewVoucher && !canViewCombo && activeTab === 'COMBOS') {
      setActiveTab('VOUCHERS');
    }
  }, [canViewVoucher, canViewCombo, activeTab]);

  const handleToggleActive = async (voucher) => {
    if (!canUpdateVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    const updatedStatus = !voucher.isActive;
    setVouchers((prev) =>
      prev.map((v) => (v.id === voucher.id ? { ...v, isActive: updatedStatus } : v))
    );

    try {
      await adminVoucherApi.updateVoucher(voucher.id, {
        isActive: updatedStatus,
      });
    } catch {
      setVouchers((prev) =>
        prev.map((v) => (v.id === voucher.id ? { ...v, isActive: voucher.isActive } : v))
      );
      showNotify('error', 'Lỗi', getVoucherApiMessage(err, 'Không thể thay đổi trạng thái kích hoạt!'));
    }
  };

  const handleOpenCreateModal = () => {
    if (!canCreateVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    setEditingVoucher(null);
    setVoucherErrors({});
    const nowISO = voucherNow();

    setFormData({
      code: '',
      description: '',
      discountType: 'PERCENTAGE',
      discountValue: '10',
      maxDiscountAmount: '20000',
      minOrderAmount: '50000',
      targetAll: true,
      targetRanks: [],
      voucherScope: 'ALL_BILL',
      productIds: [],
      startDate: nowISO,
      endDate: '',
      usageLimit: '100',
      isActive: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (voucher) => {
    if (!canUpdateVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    setEditingVoucher(voucher);
    setVoucherErrors({});
    const targetRanks = voucherRanks(voucher);
    setFormData({
      code: voucher.code || '',
      description: voucher.description || '',
      discountType: voucher.discountType || 'PERCENTAGE',
      discountValue: voucher.discountValue !== undefined ? String(voucher.discountValue) : '0',
      maxDiscountAmount:
        voucher.maxDiscountAmount !== undefined ? String(voucher.maxDiscountAmount) : '0',
      minOrderAmount: voucher.minOrderAmount !== undefined ? String(voucher.minOrderAmount) : '0',
      targetAll: hasLegacyVoucherAudience(voucher) ? null : targetRanks.length === 0,
      targetRanks,
      voucherScope: voucher.voucherScope || 'ALL_BILL',
      productIds: voucher.productIds ?? [],
      startDate: voucher.startDate ? String(voucher.startDate).slice(0, 16) : '',
      endDate: voucher.endDate ? String(voucher.endDate).slice(0, 16) : '',
      usageLimit: voucher.usageLimit !== undefined ? String(voucher.usageLimit) : '0',
      isActive: voucher.isActive ?? true,
    });
    setIsModalOpen(true);
  };

  const updateAudience = (targetAll, targetRanks) => {
    setFormData((current) => ({ ...current, targetAll, targetRanks }));
    setVoucherErrors((current) => ({ ...current, targetRanks: '' }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (editingVoucher && !canUpdateVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    if (!editingVoucher && !canCreateVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    if (!formData.code.trim()) {
      showNotify('error', 'Thiếu dữ liệu', 'Vui lòng nhập Mã Voucher!');
      return;
    }

    const errors = validateVoucherForm(formData, editingVoucher);
    setVoucherErrors(errors);
    if (Object.keys(errors).length) return;

    const { targetAll, targetRanks, ...voucherFields } = formData;
    const payload = {
      ...voucherFields,
      code: formData.code.trim().toUpperCase(),
      targetRanks: targetAll === null ? undefined : targetRanks,
      productIds: formData.voucherScope === PRODUCT_VOUCHER_SCOPE ? formData.productIds : [],
      startDate: voucherDateChanged(formData, editingVoucher, 'startDate') ? formatLocalDateTime(formData.startDate) : undefined,
      endDate: voucherDateChanged(formData, editingVoucher, 'endDate') ? formatLocalDateTime(formData.endDate) : undefined,
      discountValue: Number(formData.discountValue) || 0,
      maxDiscountAmount:
        formData.discountType === 'FIXED_AMOUNT' ? 0 : Number(formData.maxDiscountAmount) || 0,
      minOrderAmount: Number(formData.minOrderAmount) || 0,
      usageLimit: Number(formData.usageLimit) || 0,
    };

    setSubmitting(true);
    try {
      if (editingVoucher) {
        await adminVoucherApi.updateVoucher(editingVoucher.id, payload);
        showNotify('success', 'Thành công', 'Đã cập nhật Voucher thành công!');
      } else {
        await adminVoucherApi.createVoucher(payload);
        showNotify('success', 'Thành công', 'Đã thêm Voucher mới!');
      }
      setIsModalOpen(false);
      fetchVouchers();
    } catch (err) {
      if (err?.response?.status === 403) {
        showNotify('error', 'Không có quyền', DENY_MESSAGE);
        return;
      }
      const fieldErrors = err.response?.data?.fieldErrors;
      if (fieldErrors) {
        setVoucherErrors(fieldErrors);
        return;
      }
      const errorMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Không thể lưu thông tin Voucher!';
      showNotify('error', 'Thất bại', errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearComboImage = () => {
    setComboImageFile(null);
    setComboForm((prev) => ({ ...prev, imageUrl: '' }));
  };

  const handleOpenCreateComboModal = () => {
    if (!canCreateCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    setEditingCombo(null);
    setComboImageFile(null);

    const defaultItems =
      products.length >= 2
        ? [
            { productId: products[0].id, sizeName: '', quantity: 1 },
            { productId: products[1].id, sizeName: '', quantity: 1 },
          ]
        : products.length === 1
          ? [{ productId: products[0].id, sizeName: '', quantity: 2 }]
          : [];

    setComboForm({
      name: '',
      description: '',
      imageUrl: '',
      comboPrice: '',
      allowVoucher: true,
      isAvailable: true,
      isVisible: true,
      startDate: '',
      endDate: '',
      items: defaultItems,
    });
    setIsComboModalOpen(true);
  };

  const handleOpenEditComboModal = (combo) => {
    if (!canUpdateCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    setEditingCombo(combo);
    setComboImageFile(null);

    setComboForm({
      name: combo.name || '',
      description: combo.description || '',
      imageUrl: combo.imageUrl || '',
      comboPrice: combo.comboPrice !== undefined ? String(combo.comboPrice) : '',
      allowVoucher: combo.allowVoucher ?? true,
      isAvailable: combo.isAvailable ?? true,
      isVisible: combo.isVisible ?? true,
      startDate: combo.startDate ? String(combo.startDate).slice(0, 16) : '',
      endDate: combo.endDate ? String(combo.endDate).slice(0, 16) : '',
      items: (combo.items || []).map((it) => ({
        productId: it.productId,
        sizeName: it.sizeName || '',
        quantity: it.quantity || 1,
      })),
    });
    setIsComboModalOpen(true);
  };

  const handleAddComboItem = () => {
    if (products.length === 0) {
      showNotify(
        'error',
        'Chưa có sản phẩm',
        'Không tìm thấy sản phẩm trong hệ thống để thêm vào Combo!'
      );
      return;
    }
    setComboForm((prev) => ({
      ...prev,
      items: [...prev.items, { productId: products[0].id, sizeName: '', quantity: 1 }],
    }));
  };

  const handleUpdateComboItem = (index, field, value) => {
    setComboForm((prev) => {
      const nextItems = [...prev.items];
      nextItems[index] = {
        ...nextItems[index],
        [field]: field === 'productId' || field === 'quantity' ? Number(value) : value,
      };
      if (field === 'productId') {
        nextItems[index].sizeName = '';
      }
      return { ...prev, items: nextItems };
    });
  };

  const handleRemoveComboItem = (index) => {
    setComboForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  const getProductUnitPrice = (productId, sizeName) => {
    const prod = products.find((p) => Number(p.id) === Number(productId));
    if (!prod) return 0;
    if (sizeName && Array.isArray(prod.sizes)) {
      const matchedSize = prod.sizes.find(
        (s) => String(s.sizeName).toUpperCase() === String(sizeName).toUpperCase()
      );
      if (matchedSize && matchedSize.price !== undefined) {
        return Number(matchedSize.price) || 0;
      }
    }
    return Number(prod.price) || 0;
  };

  const calculatedOriginalPrice = comboForm.items.reduce((sum, item) => {
    const unit = getProductUnitPrice(item.productId, item.sizeName);
    const qty = Number(item.quantity) || 0;
    return sum + unit * qty;
  }, 0);

  const totalComboItemQty = comboForm.items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0
  );
  const enteredComboPrice = Number(comboForm.comboPrice) || 0;
  const comboSavedAmount = Math.max(0, calculatedOriginalPrice - enteredComboPrice);
  const comboSavedPercent =
    calculatedOriginalPrice > 0 && comboSavedAmount > 0
      ? Math.round((comboSavedAmount * 100) / calculatedOriginalPrice)
      : 0;

  const handleSubmitComboForm = async (e) => {
    e.preventDefault();
    if (editingCombo && !canUpdateCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    if (!editingCombo && !canCreateCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    if (!comboForm.name.trim()) {
      showNotify('error', 'Thiếu dữ liệu', 'Vui lòng nhập tên Combo!');
      return;
    }
    if (totalComboItemQty < 2) {
      showNotify('error', 'Chưa đủ món', 'Một Combo sale phải gồm tổng từ 2 sản phẩm trở lên!');
      return;
    }
    if (enteredComboPrice <= 0 || enteredComboPrice >= calculatedOriginalPrice) {
      showNotify(
        'error',
        'Giá không hợp lệ',
        'Giá bán Combo phải lớn hơn 0 và rẻ hơn tổng giá gốc!'
      );
      return;
    }

    const payload = {
      name: comboForm.name.trim(),
      description: comboForm.description,
      imageUrl: comboForm.imageUrl,
      comboPrice: enteredComboPrice,
      allowVoucher: Boolean(comboForm.allowVoucher),
      isAvailable: Boolean(comboForm.isAvailable),
      isVisible: Boolean(comboForm.isVisible),
      startDate: formatLocalDateTime(comboForm.startDate),
      endDate: formatLocalDateTime(comboForm.endDate),
      items: comboForm.items.map((it) => ({
        productId: Number(it.productId),
        sizeName: it.sizeName ? it.sizeName.trim() : null,
        quantity: Number(it.quantity) || 1,
      })),
    };

    setSubmittingCombo(true);
    try {
      if (editingCombo) {
        await adminVoucherApi.updateCombo(editingCombo.id, payload, comboImageFile);
        showNotify('success', 'Thành công', 'Đã cập nhật Combo thành công!');
      } else {
        await adminVoucherApi.createCombo(payload, comboImageFile);
        showNotify('success', 'Thành công', 'Đã tạo Combo sale mới!');
      }
      setIsComboModalOpen(false);
      setComboImageFile(null);
      fetchCombos();
    } catch (err) {
      if (err?.response?.status === 403) {
        showNotify('error', 'Không có quyền', DENY_MESSAGE);
        return;
      }
      const errorMsg =
        err.response?.data?.message || err.response?.data?.error || 'Không thể lưu Combo!';
      showNotify('error', 'Thất bại', errorMsg);
    } finally {
      setSubmittingCombo(false);
    }
  };

  const handleToggleComboVoucher = async (combo) => {
    if (!canUpdateCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    const nextState = !combo.allowVoucher;
    setCombos((prev) =>
      prev.map((c) => (c.id === combo.id ? { ...c, allowVoucher: nextState } : c))
    );
    try {
      await adminVoucherApi.toggleComboVoucher(combo.id);
    } catch {
      setCombos((prev) =>
        prev.map((c) => (c.id === combo.id ? { ...c, allowVoucher: combo.allowVoucher } : c))
      );
      showNotify('error', 'Lỗi', 'Không thể cập nhật quyền áp mã cho Combo này!');
    }
  };

  // ==================== XÓA CHUNG (VOUCHER / COMBO) ====================
  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    if (deleteModal.entityType === 'COMBO' && !canDeleteCombo) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    if (deleteModal.entityType === 'VOUCHER' && !canDeleteVoucher) {
      showNotify('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }

    try {
      if (deleteModal.entityType === 'COMBO') {
        await adminVoucherApi.deleteCombo(deleteModal.id);
        showNotify('success', 'Thành công', `Đã xóa Combo "${deleteModal.label}"`);
        fetchCombos();
      } else {
        await adminVoucherApi.deleteVoucher(deleteModal.id);
        showNotify('success', 'Thành công', `Đã xóa Voucher ${deleteModal.label}`);
        fetchVouchers();
      }
      setDeleteModal({ isOpen: false, entityType: 'VOUCHER', id: null, label: '' });
    } catch (err) {
      if (err?.response?.status === 403) {
        showNotify('error', 'Không có quyền', DENY_MESSAGE);
        return;
      }
      showNotify('error', 'Lỗi', 'Không thể xóa mục này!');
    }
  };

  // ==================== FILTER & RENDER HELPERS ====================
  const filteredVouchers = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    return vouchers.filter((v) => {
      const matchSearch =
        !kw ||
        (v.code || '').toLowerCase().includes(kw) ||
        (v.description || '').toLowerCase().includes(kw);
      return matchSearch && voucherAudienceMatches(v, selectedRankFilter);
    });
  }, [vouchers, searchTerm, selectedRankFilter]);

  const filteredCombos = useMemo(() => {
    const kw = comboSearchTerm.trim().toLowerCase();
    if (!kw) return combos;
    return combos.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(kw) ||
        (c.description || '').toLowerCase().includes(kw)
    );
  }, [combos, comboSearchTerm]);

  const currentRoleMeta = ROLE_BADGE_META[currentRole] || ROLE_BADGE_META.MANAGER;
  const RoleBadgeIcon = currentRoleMeta.icon;
  const showVoucherActions = canUpdateVoucher || canDeleteVoucher;
  const showComboActions = canUpdateCombo || canDeleteCombo;

  // Chặn nếu không có quyền xem cả Voucher lẫn Combo
  if (!canViewVoucher && !canViewCombo) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền xem Khuyến mãi (VOUCHER_VIEW) hoặc Combo (COMBO_VIEW).
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-[1440px] mx-auto text-slate-100 font-sans">
      {/* BANNER ĐIỀU KHIỂN */}
      <div className="bg-slate-900/80 border border-slate-800/90 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg sm:text-xl font-black text-slate-100 flex items-center gap-2.5">
              {activeTab === 'VOUCHERS' ? (
                <Ticket className="text-amber-500 shrink-0" size={22} />
              ) : (
                <Package className="text-amber-500 shrink-0" size={22} />
              )}
              {activeTab === 'VOUCHERS'
                ? 'Danh Sách Mã Khuyến Mãi (Voucher)'
                : 'Danh Sách Combo Sản Phẩm Sale'}
            </h2>

            {ROLE_BADGE_META[currentRole] && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${currentRoleMeta.cls}`}
              >
                <RoleBadgeIcon size={13} />
                {currentRoleMeta.label}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {activeTab === 'VOUCHERS'
              ? 'Phân quyền ưu đãi theo Hạng thành viên hoặc mở công khai cho cả khách chưa đăng ký.'
              : 'Gom nhóm sản phẩm bán giá ưu đãi và cấu hình Combo có được áp dụng kèm Voucher hay không.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 justify-end">
          {/* Tab Switcher */}
          <div className="flex bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800">
            {canViewVoucher && (
              <button
                type="button"
                onClick={() => setActiveTab('VOUCHERS')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'VOUCHERS'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Ticket size={14} /> Voucher ({vouchers.length})
              </button>
            )}
            {canViewCombo && (
              <button
                type="button"
                onClick={() => setActiveTab('COMBOS')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'COMBOS'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Package size={14} /> Combo Sale ({combos.length})
              </button>
            )}
          </div>

          {activeTab === 'VOUCHERS'
            ? canCreateVoucher && (
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus size={16} /> Tạo Voucher Mới
                </button>
              )
            : canCreateCombo && (
                <button
                  type="button"
                  onClick={handleOpenCreateComboModal}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus size={16} /> Tạo Combo Sale Mới
                </button>
              )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: DANH SÁCH VOUCHER                                              */}
      {/* ===================================================================== */}
      {activeTab === 'VOUCHERS' && canViewVoucher && (
        <>
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-3xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo mã code hoặc mô tả voucher..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium focus:outline-none focus:border-amber-500 text-slate-100"
              />
            </div>

            <div className="sm:col-span-4 relative">
              <Filter
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <select
                value={selectedRankFilter}
                onChange={(e) => setSelectedRankFilter(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-9 pr-4 text-xs sm:text-sm font-bold text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="ALL_RANKS">Mọi đối tượng</option>
                <option value="ALL">Tất cả khách</option>
                {membershipRanks.map((rank) => (
                  <option key={rank.id} value={rank.rankName}>{rankLabel(rank.rankName)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-slate-950/85 text-slate-400 font-bold border-b border-slate-800 uppercase tracking-wider text-[11px]">
                    <th className="p-4 pl-6">Mã Voucher</th>
                    <th className="p-4">Mức Giảm</th>
                    <th className="p-4">Đối Tượng Áp Dụng</th>
                    <th className="p-4">Đơn Tối Thiểu</th>
                    <th className="p-4">Số Lượng</th>
                    <th className="p-4">Trạng Thái</th>
                    {showVoucherActions && <th className="p-4 pr-6 text-right">Thao Tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải danh sách mã ưu đãi…" /></td>
                    </tr>
                  ) : filteredVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-500 italic">
                        Không tìm thấy dữ liệu voucher nào.
                      </td>
                    </tr>
                  ) : (
                    filteredVouchers.map((voucher) => (
                      <tr key={voucher.id} className="hover:bg-slate-800/35 transition">
                        <td className="p-4 pl-6">
                          <div className="font-extrabold text-amber-400 text-sm tracking-wider">
                            {voucher.code}
                          </div>
                          <span className="text-[11px] text-slate-400 block mt-0.5 line-clamp-1">
                            {voucher.description}
                          </span>
                        </td>

                        <td className="p-4 font-bold text-slate-200">
                          {voucher.discountType === 'PERCENTAGE' ? (
                            <span className="text-emerald-400">
                              {voucher.discountValue}% (Tối đa{' '}
                              {formatVND(voucher.maxDiscountAmount)})
                            </span>
                          ) : (
                            <span className="text-emerald-400">
                              {formatVND(voucher.discountValue)}
                            </span>
                          )}
                        </td>

                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1.5">
                            <VoucherAudienceBadge voucher={voucher} />
                            {voucher.voucherScope === PRODUCT_VOUCHER_SCOPE && <span className="text-xs text-slate-400">
                              {voucher.productIds?.length ?? 0} sản phẩm
                            </span>}
                          </div>
                        </td>

                        <td className="p-4 font-bold text-slate-300">
                          {formatVND(voucher.minOrderAmount)}
                        </td>

                        <td className="p-4 text-slate-300">
                          <span className="px-2.5 py-1 bg-slate-800 rounded-lg font-bold">
                            Đã dùng {voucher.usedCount ?? 0}{voucher.usageLimit == null ? '' : `/${voucher.usageLimit}`}
                          </span>
                          {voucher.expired || (voucher.isActive && voucher.remainingUses === 0)
                            ? <span className="mt-2 block text-xs font-bold text-rose-500">{voucher.expired ? 'Voucher đã hết hạn' : 'Hết lượt sử dụng'}</span>
                            : voucher.remainingUses != null && <span className="mt-2 block text-xs">Còn {voucher.remainingUses} lượt</span>}
                        </td>

                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!canUpdateVoucher}
                              onClick={() => handleToggleActive(voucher)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                                canUpdateVoucher
                                  ? 'cursor-pointer'
                                  : 'cursor-not-allowed opacity-60'
                              } ${voucher.isActive ? 'bg-emerald-500' : 'bg-slate-700'}`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md ${
                                  voucher.isActive ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-bold ${
                                voucher.isActive ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {voucher.isActive ? 'Bật' : 'Tắt'}
                            </span>
                          </div>
                        </td>

                        {showVoucherActions && (
                          <td className="p-4 pr-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canUpdateVoucher && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(voucher)}
                                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 transition cursor-pointer"
                                  title="Sửa Voucher"
                                >
                                  <Edit3 size={15} />
                                </button>
                              )}
                              {canDeleteVoucher && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteModal({
                                      isOpen: true,
                                      entityType: 'VOUCHER',
                                      id: voucher.id,
                                      label: voucher.code,
                                    })
                                  }
                                  className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 transition cursor-pointer"
                                  title="Xóa Voucher"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DANH SÁCH COMBO SẢN PHẨM SALE                                  */}
      {/* ===================================================================== */}
      {activeTab === 'COMBOS' && canViewCombo && (
        <>
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-3xl p-4">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={comboSearchTerm}
                onChange={(e) => setComboSearchTerm(e.target.value)}
                placeholder="Tìm kiếm tên Combo hoặc mô tả..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-500 text-slate-100"
              />
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-slate-950/85 text-slate-400 font-bold border-b border-slate-800 uppercase tracking-wider text-[11px]">
                    <th className="p-4 pl-6">Tên Combo</th>
                    <th className="p-4">Danh Sách Món Trong Combo</th>
                    <th className="p-4">Giá Gốc ➔ Giá Sale</th>
                    <th className="p-4">Áp Dụng Kèm Voucher</th>
                    <th className="p-4">Trạng Thái</th>
                    {showComboActions && <th className="p-4 pr-6 text-right">Thao Tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-medium">
                  {loadingCombos ? (
                    <tr>
                      <td colSpan={6} className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải danh sách combo…" /></td>
                    </tr>
                  ) : filteredCombos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-500 italic">
                        Chưa có Combo nào.
                        {canCreateCombo ? ' Bấm "Tạo Combo Sale Mới" để gom sản phẩm ưu đãi!' : ''}
                      </td>
                    </tr>
                  ) : (
                    filteredCombos.map((combo) => (
                      <tr key={combo.id} className="hover:bg-slate-800/35 transition">
                        <td className="p-4 pl-6">
                          <div className="flex items-center gap-3">
                            {combo.imageUrl ? (
                              <MediaImage
                                src={combo.imageUrl}
                                alt={combo.name}
                                className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
                                <Package size={20} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-extrabold text-amber-400 text-sm">
                                {combo.name}
                              </div>
                              {combo.description && (
                                <span className="text-[11px] text-slate-400 block mt-0.5 line-clamp-1">
                                  {combo.description}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="p-4">
                          <div className="flex flex-wrap gap-1.5">
                            {(combo.items || []).map((item, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                              >
                                <b className="text-amber-400">{item.quantity}x</b>{' '}
                                {item.productName}
                                {item.sizeName ? ` (${item.sizeName})` : ''}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="p-4">
                          <div className="text-[11px] text-slate-500 line-through">
                            {formatVND(combo.originalPrice)}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="font-black text-emerald-400 text-sm">
                              {formatVND(combo.comboPrice)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-extrabold text-[10px]">
                              -{combo.discountPercent}%
                            </span>
                          </div>
                        </td>

                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!canUpdateCombo}
                              onClick={() => handleToggleComboVoucher(combo)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                                canUpdateCombo
                                  ? 'cursor-pointer'
                                  : 'cursor-not-allowed opacity-60'
                              } ${combo.allowVoucher ? 'bg-emerald-500' : 'bg-slate-700'}`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md ${
                                  combo.allowVoucher ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-bold ${
                                combo.allowVoucher ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {combo.allowVoucher ? 'Cho phép áp mã' : 'Không áp mã'}
                            </span>
                          </div>
                        </td>

                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                              combo.isAvailable
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {combo.isAvailable ? 'Đang mở bán' : 'Tạm ngưng'}
                          </span>
                          {combo.isVisible && combo.availableQuantity === 0 && (
                            <span className="mt-1 block text-xs font-semibold text-rose-500">Không khả dụng</span>
                          )}
                        </td>

                        {showComboActions && (
                          <td className="p-4 pr-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canUpdateCombo && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditComboModal(combo)}
                                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 transition cursor-pointer"
                                  title="Sửa Combo"
                                >
                                  <Edit3 size={15} />
                                </button>
                              )}
                              {canDeleteCombo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteModal({
                                      isOpen: true,
                                      entityType: 'COMBO',
                                      id: combo.id,
                                      label: combo.name,
                                    })
                                  }
                                  className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 transition cursor-pointer"
                                  title="Xóa Combo"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: TẠO / SỬA VOUCHER                                            */}
      {/* ===================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 max-w-2xl w-full rounded-3xl p-6 shadow-2xl relative text-slate-100 max-h-[92vh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full bg-slate-800/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-5 border-b border-slate-800 pb-4">
              <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Ticket size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-amber-400">
                  {editingVoucher ? 'Cập Nhật Voucher' : 'Thiết Lập Mã Khuyến Mãi Mới'}
                </h3>
                <p className="text-xs text-slate-400">
                  Điều chỉnh các hạn mức giảm giá, đối tượng áp dụng và thời gian phát hành
                </p>
              </div>
            </div>

            {/* Live Preview Card */}
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-900/10 to-slate-950 border border-amber-500/30 shadow-inner relative overflow-hidden group">
              <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400/80 flex items-center gap-1">
                  <Zap size={12} className="text-amber-400" /> Xem Trước Giao Diện Voucher
                </span>
                <VoucherAudienceBadge voucher={formData.targetAll === null ? editingVoucher : formData} />
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <div className="text-xl font-black tracking-wider text-amber-400 font-mono">
                    {formData.code || 'MA_VOUCHER_DEMO'}
                  </div>
                  <div className="text-xs text-slate-300 font-medium mt-0.5">
                    {formData.description || 'Chưa nhập mô tả ưu đãi...'}
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-amber-500/40 px-3 py-1.5 rounded-xl text-right">
                  <div className="text-xs text-slate-400">Mức Giảm</div>
                  <div className="text-sm font-black text-emerald-400">
                    {formData.discountType === 'PERCENTAGE'
                      ? `${formData.discountValue || 0}% (Tối đa ${formatVND(formData.maxDiscountAmount)})`
                      : formatVND(formData.discountValue)}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-amber-500/20 flex flex-wrap items-center justify-between text-[11px] text-slate-400 gap-2">
                <span>
                  Đơn tối thiểu:{' '}
                  <b className="text-slate-200">{formatVND(formData.minOrderAmount)}</b>
                </span>
                <span>
                  Số lượng: <b className="text-slate-200">{formData.usageLimit || 0} lượt</b>
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                    <Tag size={14} className="text-amber-400" /> Mã Voucher{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) =>
                      setFormData({ ...formData, code: e.target.value.toUpperCase() })
                    }
                    placeholder="VD: CAFECOFFEE20"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 font-extrabold uppercase text-amber-400 tracking-wider focus:outline-none focus:border-amber-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                    <Ticket size={14} className="text-amber-400" /> Mô Tả Ngắn
                  </label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="VD: Giảm 20% cho tất cả khách hàng"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-amber-500 transition"
                  />
                </div>
              </div>

              {/* Loại giảm giá */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <label className="block text-slate-300 font-bold flex items-center justify-between">
                  <span>Loại Ưu Đãi Giảm Giá</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    Chọn phương thức tính giảm giá
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, discountType: 'PERCENTAGE' })}
                    className={`py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                      formData.discountType === 'PERCENTAGE'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Percent size={14} /> Giảm Theo Phần Trăm (%)
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, discountType: 'FIXED_AMOUNT' })}
                    className={`py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                      formData.discountType === 'FIXED_AMOUNT'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Coins size={14} /> Giảm Tiền Trực Tiếp (VND)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {formData.discountType === 'PERCENTAGE'
                        ? 'Giá trị giảm (%)'
                        : 'Số tiền giảm (VND)'}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        value={formData.discountValue}
                        onChange={(e) =>
                          setFormData({ ...formData, discountValue: e.target.value })
                        }
                        onFocus={(e) => {
                          if (e.target.value === '0') setFormData({ ...formData, discountValue: '' });
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl py-2.5 pl-3 pr-10 font-bold text-emerald-400 focus:outline-none focus:border-amber-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                        {formData.discountType === 'PERCENTAGE' ? '%' : 'VND'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      Giảm Tối Đa (VND)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        disabled={formData.discountType === 'FIXED_AMOUNT'}
                        value={formData.maxDiscountAmount}
                        onChange={(e) =>
                          setFormData({ ...formData, maxDiscountAmount: e.target.value })
                        }
                        onFocus={(e) => {
                          if (e.target.value === '0')
                            setFormData({ ...formData, maxDiscountAmount: '' });
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl py-2.5 pl-3 pr-12 font-bold text-emerald-400 focus:outline-none focus:border-amber-500 disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                        VND
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <VoucherAudienceFields form={formData} ranks={membershipRanks}
                updateAudience={updateAudience} error={voucherErrors.targetRanks} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-bold mb-1.5">
                    Giá Trị Đơn Tối Thiểu (VND)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      value={formData.minOrderAmount}
                      onChange={(e) => setFormData({ ...formData, minOrderAmount: e.target.value })}
                      onFocus={(e) => {
                        if (e.target.value === '0')
                          setFormData({ ...formData, minOrderAmount: '' });
                      }}
                      className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2.5 pl-3 pr-12 font-bold text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                      VND
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1.5">
                    Tổng Số Lượt Phát Hành
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      value={formData.usageLimit}
                      onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                      onFocus={(e) => {
                        if (e.target.value === '0') setFormData({ ...formData, usageLimit: '' });
                      }}
                      className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2.5 pl-3 pr-12 font-bold text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                      lượt
                    </span>
                  </div>
                </div>
              </div>

              <VoucherScopeFields form={formData} update={updateVoucherField} errors={voucherErrors} />

              {/* Date & Active status */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <VoucherDateFields form={formData} original={editingVoucher} update={updateVoucherField}
                  errors={voucherErrors} setErrors={setVoucherErrors} />

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-emerald-400" />
                    <span className="font-bold text-slate-300">
                      Kích hoạt Voucher ngay sau khi tạo
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                      formData.isActive ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md ${
                        formData.isActive ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold uppercase tracking-wider shadow-lg shadow-amber-500/20 flex items-center gap-2 transition cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  <span>{editingVoucher ? 'Cập Nhật Voucher' : 'Lưu Voucher Mới'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: TẠO / SỬA COMBO SẢN PHẨM SALE (CHỌN FILE + DÁN LINK)         */}
      {/* ===================================================================== */}
      {isComboModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 max-w-2xl w-full rounded-3xl p-6 shadow-2xl relative text-slate-100 max-h-[92vh] overflow-y-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => setIsComboModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full bg-slate-800/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-5 border-b border-slate-800 pb-4">
              <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Package size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-emerald-400">
                  {editingCombo ? 'Cập Nhật Combo Sale' : 'Tạo Combo Sản Phẩm Sale Mới'}
                </h3>
                <p className="text-xs text-slate-400">
                  Gom nhiều món với giá ưu đãi hơn mua lẻ và chọn quyền áp dụng mã Voucher
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitComboForm} className="space-y-5 text-xs">
              {/* Ảnh Combo */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
                <label className="block text-slate-300 font-bold mb-2.5 flex items-center gap-1.5">
                  <ImageIcon size={14} className="text-emerald-400" /> Ảnh Minh Họa Combo
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <ImageFileField file={comboImageFile} existingUrl={comboForm.imageUrl} onChange={setComboImageFile}
                    disabled={submittingCombo} label="ảnh combo" className="h-24 w-24! text-slate-400" />
                  {(comboImageFile || comboForm.imageUrl) && (
                    <button type="button" onClick={handleClearComboImage} disabled={submittingCombo}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 font-bold">
                      Bỏ ảnh
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-bold mb-1.5">
                    Tên Combo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={comboForm.name}
                    onChange={(e) => setComboForm({ ...comboForm, name: e.target.value })}
                    placeholder="VD: Combo Sáng Tỉnh Táo (2 Ly + 1 Bánh)"
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 font-bold text-amber-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1.5">Mô Tả Combo</label>
                  <input
                    type="text"
                    value={comboForm.description}
                    onChange={(e) => setComboForm({ ...comboForm, description: e.target.value })}
                    placeholder="VD: Tiết kiệm 25% khi mua trọn bộ cho 2 người..."
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Danh sách món ghép vào Combo */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-bold flex items-center gap-1.5">
                    <ShoppingBag size={15} className="text-amber-400" /> Sản Phẩm Trong Combo (Từ 2
                    món trở lên)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddComboItem}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/40 font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus size={13} /> Thêm Món
                  </button>
                </div>

                {comboForm.items.length === 0 ? (
                  <p className="text-slate-500 italic text-center py-4">
                    Chưa có món nào. Bấm "+ Thêm Món" để chọn sản phẩm.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                    {comboForm.items.map((item, idx) => {
                      const selectedProd = products.find(
                        (p) => Number(p.id) === Number(item.productId)
                      );
                      const availableSizes = Array.isArray(selectedProd?.sizes)
                        ? selectedProd.sizes
                        : [];
                      const itemUnit = getProductUnitPrice(item.productId, item.sizeName);

                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center bg-slate-900 p-2.5 rounded-xl border border-slate-800"
                        >
                          <div className="col-span-6">
                            <select
                              value={item.productId}
                              onChange={(e) =>
                                handleUpdateComboItem(idx, 'productId', e.target.value)
                              }
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200 font-semibold outline-none focus:border-emerald-500 cursor-pointer"
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({formatMoneyVnd(Number(p.price || 0))})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-3">
                            {availableSizes.length > 0 ? (
                              <select
                                value={item.sizeName || ''}
                                onChange={(e) =>
                                  handleUpdateComboItem(idx, 'sizeName', e.target.value)
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200 outline-none cursor-pointer"
                              >
                                <option value="">Size mặc định</option>
                                {availableSizes.map((sz, sIdx) => (
                                  <option key={sIdx} value={sz.sizeName}>
                                    Size {sz.sizeName} (
                                    {formatMoneyVnd(Number(sz.price || 0))})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                placeholder="Size (tùy chọn)"
                                value={item.sizeName || ''}
                                onChange={(e) =>
                                  handleUpdateComboItem(idx, 'sizeName', e.target.value)
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-300 outline-none"
                              />
                            )}
                          </div>

                          <div className="col-span-2">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateComboItem(idx, 'quantity', e.target.value)
                              }
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-center font-bold text-amber-400 outline-none"
                            />
                          </div>

                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleRemoveComboItem(idx)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 transition cursor-pointer"
                              title="Bỏ món này"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          <div className="col-span-12 text-[10px] text-slate-500 flex justify-between px-1">
                            <span>Đơn giá lẻ: {formatVND(itemUnit)}</span>
                            <span>
                              Thành tiền gốc:{' '}
                              <b className="text-slate-300">
                                {formatVND(itemUnit * (Number(item.quantity) || 0))}
                              </b>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bảng tính Giá gốc vs Giá Combo Sale */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 to-slate-950 border border-emerald-800/50 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <span className="text-[11px] text-slate-400 block">
                      Tổng giá gốc khi mua lẻ ({totalComboItemQty} món):
                    </span>
                    <span className="text-lg font-extrabold text-slate-300 line-through">
                      {formatVND(calculatedOriginalPrice)}
                    </span>
                  </div>

                  <div>
                    <label className="block text-emerald-400 font-bold mb-1">
                      Giá Bán Combo Sale (VND) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1000"
                      required
                      value={comboForm.comboPrice}
                      onChange={(e) => setComboForm({ ...comboForm, comboPrice: e.target.value })}
                      placeholder="Nhập giá rẻ hơn giá gốc..."
                      className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl p-2.5 text-sm font-black text-emerald-400 outline-none"
                    />
                  </div>
                </div>

                {enteredComboPrice > 0 && (
                  <div className="pt-2 border-t border-emerald-900/40 flex items-center justify-between text-[11px]">
                    {enteredComboPrice < calculatedOriginalPrice ? (
                      <>
                        <span className="text-emerald-400 font-bold">
                          Khách tiết kiệm được: {formatVND(comboSavedAmount)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-black">
                          GIẢM {comboSavedPercent}%
                        </span>
                      </>
                    ) : (
                      <span className="text-rose-400 font-bold">
                        Giá Combo phải thấp hơn tổng giá gốc ({formatVND(calculatedOriginalPrice)})!
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Tùy chọn cho phép áp mã Voucher & Mở bán */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Layers
                      size={18}
                      className={
                        comboForm.allowVoucher
                          ? 'text-emerald-400 shrink-0 mt-0.5'
                          : 'text-rose-400 shrink-0 mt-0.5'
                      }
                    />
                    <div>
                      <span className="font-bold text-slate-200 block">
                        Cho phép áp dụng kèm mã giảm giá (Voucher)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {comboForm.allowVoucher
                          ? 'BẬT: Khách mua Combo này vẫn có thể nhập thêm mã Voucher để giảm giá.'
                          : 'TẮT: Combo đã giảm sâu nên hệ thống sẽ KHÔNG áp dụng mã Voucher cho Combo này.'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setComboForm({ ...comboForm, allowVoucher: !comboForm.allowVoucher })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                      comboForm.allowVoucher ? 'bg-emerald-500' : 'bg-rose-500/70'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md ${
                        comboForm.allowVoucher ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/80">
                  <span className="font-bold text-slate-300">Mở bán Combo ngay trên Menu</span>
                  <button
                    type="button"
                    onClick={() =>
                      setComboForm({
                        ...comboForm,
                        isAvailable: !comboForm.isAvailable,
                        isVisible: !comboForm.isAvailable,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                      comboForm.isAvailable ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-md ${
                        comboForm.isAvailable ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsComboModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={submittingCombo}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold uppercase tracking-wider shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition cursor-pointer"
                >
                  {submittingCombo ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  <span>{editingCombo ? 'Cập Nhật Combo' : 'Tạo Combo Sale'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 max-w-sm w-full rounded-3xl p-6 text-center shadow-2xl">
            <AlertCircle size={40} className="mx-auto text-rose-500 mb-3" />
            <h3 className="text-base font-bold text-slate-100">
              Xóa {deleteModal.entityType === 'COMBO' ? 'Combo' : 'Voucher'} {deleteModal.label}?
            </h3>
            <p className="text-xs text-slate-400 mt-1 mb-6">Hành động này không thể hoàn tác.</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setDeleteModal({ isOpen: false, entityType: 'VOUCHER', id: null, label: '' })
                }
                className="py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs shadow-lg shadow-rose-600/20 cursor-pointer"
              >
                Xóa Ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {modalNotify.isOpen && <ActionNotice {...modalNotify} noticeKey={modalNotify} floating />}
    </div>
  );
};

export default ManagerVoucherPage;
