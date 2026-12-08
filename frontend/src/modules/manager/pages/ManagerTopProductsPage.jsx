import { getApiErrorMessage } from '../../../api/apiErrors';
import { mergeToppingSales } from '../../../utils/mergeToppingSales';
import ActionNotice from '../../../components/ActionNotice';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import { RatingStars } from '../../../components/RatingStars';
import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../components/imageDelivery';
import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { adminProductApi, adminToppingApi } from '../../../api/admin/adminProductApi';
import {
  Trophy, Calendar, Loader2,
  Layers, Coffee, ChevronDown, Sparkles,
  ArrowDownWideNarrow, ArrowUpNarrowWide, Search, AlertCircle, Filter,
  Flame, Zap, Snowflake, TrendingDown, X, ZoomIn, Image as ImageIcon, ShieldAlert, CheckCircle2
} from 'lucide-react';
import { useOutletContext, useSearchParams } from 'react-router-dom';

const DENY_MESSAGE = 'Bạn không được phân quyền để làm việc này!';

const extractPermList = (source) => {
  if (!Array.isArray(source)) return [];
  return source
    .map((p) => (typeof p === 'string' ? p : p?.permissionCode || p?.code || p?.authority || p?.name || ''))
    .filter(Boolean)
    .map((p) => String(p).toUpperCase().replace(/^ROLE_/, '').trim());
};

const getFallbackAuthInfo = () => {
  try {
    const rawUser =
      localStorage.getItem('user_info') ||
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser') ||
      localStorage.getItem('userInfo') ||
      localStorage.getItem('authUser');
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
        tokenRoles = payload.roles.map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());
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

    const permissions = Array.from(
      new Set([
        ...extractPermList(parsedUser?.permissions),
        ...extractPermList(parsedUser?.permissionCodes),
        ...extractPermList(parsedUser?.role?.permissions),
        ...extractPermList(parsedUser?.authorities),
        ...tokenAuthorities
          .filter((a) => !a.startsWith('ROLE_'))
          .map((a) => String(a).toUpperCase().trim()),
      ])
    );

    return {
      user: parsedUser,
      roles: Array.from(new Set(tokenRoles)),
      permissions,
    };
  } catch {
    return { user: {}, roles: [], permissions: [] };
  }
};

const DEFAULT_IMAGE =
  LOCAL_IMAGE;

const SIZE_PILL_STYLES = {
  S: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
  M: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
  L: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
  XL: 'bg-rose-500/10 text-rose-300 border-rose-500/25'
};

const formatSizeLabel = (rawName = '') => {
  const clean = String(rawName).trim();
  if (!clean) return 'Size Chuẩn';
  return /^size\s+/i.test(clean) ? clean : `Size ${clean}`;
};

const getSizeShortCode = (rawName = '') => {
  const clean = String(rawName).replace(/^size\s+/i, '').trim().toUpperCase();
  return clean || 'S';
};

const getSizePillClass = (sizeName = '', qty = 0) => {
  if (Number(qty) <= 0) {
    return 'bg-slate-900/80 text-slate-500 border-slate-800';
  }
  const key = getSizeShortCode(sizeName);
  return SIZE_PILL_STYLES[key] || 'bg-amber-500/10 text-amber-300 border-amber-500/25';
};

const toLocalDateStr = (d = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateVN = (dateStr) => {
  if (!dateStr) return '---';
  const [year, month, day] = dateStr.split('-');
  if (!day) return `${month}/${year}`;
  return `${day}/${month}/${year}`;
};

const formatVND = (num) =>
  sharedVnd.format(Number(num) || 0);

const extractArray = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

export default function ManagerTopProductsPage() {
  const outletContext = useOutletContext() || {};
  const { user, hasPermission: contextHasPermission } = outletContext;
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = user || fallbackAuth.user || {};

  const isFullAccessRole = useMemo(() => {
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
      ...(fallbackAuth.roles || []),
    ]
      .filter(Boolean)
      .map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());

    return (
      Boolean(outletContext.isAdmin) ||
      roleCandidates.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r))
    );
  }, [
    outletContext.rawRole,
    outletContext.isAdmin,
    outletContext.isOwner,
    outletContext.isManager,
    currentUserObj,
    fallbackAuth.roles,
  ]);

  const allGrantedPermissions = useMemo(() => {
    if (Array.isArray(outletContext.permissions)) return new Set(extractPermList(outletContext.permissions));
    return new Set([
      ...extractPermList(outletContext.userPermissions),
      ...extractPermList(currentUserObj?.permissions),
      ...extractPermList(currentUserObj?.permissionCodes),
      ...extractPermList(currentUserObj?.role?.permissions),
      ...extractPermList(currentUserObj?.authorities),
      ...(fallbackAuth.permissions || []),
    ]);
  }, [outletContext.permissions, outletContext.userPermissions, currentUserObj, fallbackAuth.permissions]);

  const hasPermission = useCallback(
    (required) => {
      if (isFullAccessRole) return true;
      const targets = (Array.isArray(required) ? required : [required]).map((t) =>
        String(t).toUpperCase().trim()
      );

      if (typeof contextHasPermission === 'function') {
        return targets.some((code) => contextHasPermission(code));
      }

      return targets.some((code) => allGrantedPermissions.has(code));
    },
    [isFullAccessRole, contextHasPermission, allGrantedPermissions]
  );

  const canViewRevenue = hasPermission(['REVENUE_VIEW']);
  const canToggleProduct = !outletContext.isManager && hasPermission(['PRODUCT_UPDATE', 'PRODUCT_MANAGE']);
  const canToggleTopping = !outletContext.isManager && hasPermission(['TOPPING_STATUS_TOGGLE']);

  const today = new Date();
  const currentYear = today.getFullYear().toString();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const currentDate = toLocalDateStr(today);
  const [searchParams] = useSearchParams();
  const reportDate = searchParams.get('date');
  const dateFromLink = /^\d{4}-\d{2}-\d{2}$/.test(reportDate ?? '') ? reportDate : null;
  const dailyOnly = Boolean(outletContext.isManager);
  const initialDate = dateFromLink ?? currentDate;
  const initialMode = dailyOnly || dateFromLink ? 'date' : 'month';

  // ================= STATE: BỘ LỌC THỜI GIAN =================
  const [filterMode, setFilterMode] = useState(initialMode);
  const [dateVal, setDateVal] = useState(initialDate);
  const [monthVal, setMonthVal] = useState(currentMonth);
  const [yearVal, setYearVal] = useState(currentYear);
  const [customStart, setCustomStart] = useState(currentDate);
  const [customEnd, setCustomEnd] = useState(currentDate);

  const [apiStartDate, setApiStartDate] = useState(
    initialMode === 'date' ? initialDate : `${currentMonth}-01`
  );
  const [apiEndDate, setApiEndDate] = useState(initialMode === 'date' ? initialDate : currentDate);
  useEffect(() => {
    if (dateFromLink || dailyOnly) {
      setFilterMode('date');
      setDateVal(dateFromLink ?? currentDate);
      setApiStartDate(dateFromLink ?? currentDate);
      setApiEndDate(dateFromLink ?? currentDate);
    }
  }, [dateFromLink, dailyOnly, currentDate]);

  // ================= STATE: CHẾ ĐỘ XEM & DỮ LIỆU =================
  const [activeTab, setActiveTab] = useState('products'); // 'products' | 'toppings'
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' | 'asc'
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'AVAILABLE' | 'UNAVAILABLE'
  const [searchKeyword, setSearchKeyword] = useState('');
  const [dateError, setDateError] = useState('');
  const [actionError, setActionError] = useState('');
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', message: '' });

  const [menuProducts, setMenuProducts] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [menuToppings, setMenuToppings] = useState([]);
  const [soldProducts, setSoldProducts] = useState([]);
  const [toppings, setToppings] = useState([]);
  const [statisticsErrors, setStatisticsErrors] = useState({});
  const statisticsRequest = useRef(0);
  const [loading, setLoading] = useState(false);
  const [togglingKey, setTogglingKey] = useState(null);

  const [expandedItemKey, setExpandedItemKey] = useState(null);
  const [sizeGalleryModal, setSizeGalleryModal] = useState(null);

  const showAlert = (type, message) => {
    setAlert({ isOpen: true, type, message });
  };

  const guardPermission = (permCode) => {
    if (!hasPermission(permCode)) {
      showAlert('error', DENY_MESSAGE);
      return false;
    }
    return true;
  };

  // 1. Lấy danh sách món + size + topping
  useEffect(() => {
    if (!canViewRevenue) return;
    const fetchCatalog = async () => {
      try {
        const [adminProdRes, adminTopRes] = await Promise.allSettled([
          adminProductApi.getAll(),
          adminToppingApi.getAll()
        ]);

        if (adminTopRes.status === 'fulfilled') {
          setMenuToppings(extractArray(adminTopRes.value));
        }

        if (adminProdRes.status === 'fulfilled') {
          setMenuProducts(extractArray(adminProdRes.value).filter((product) => !product.deletedAt));
        } else {
          const fallbackRes = await adminProductApi.getRankingCatalog();
          setMenuProducts(extractArray(fallbackRes).map((product) => ({ ...product, catalogOnly: true })));
        }

      } catch (error) {
        console.error('Lỗi tải danh sách thực đơn:', error);
        setCatalogError(getApiErrorMessage(error, 'Không tải được danh sách món.'));
        setMenuProducts([]);
      } finally {
        setCatalogLoading(false);
      }
    };
    fetchCatalog();
  }, [canViewRevenue]);

  // 2. Lấy số liệu thống kê theo khoảng thời gian
  useEffect(() => {
    if (!canViewRevenue) return;
    if (apiStartDate && apiEndDate) {
      fetchStatistics();
    }
    return () => { statisticsRequest.current += 1; };
  }, [apiStartDate, apiEndDate, canViewRevenue]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setExpandedItemKey(null);
    setStatusFilter('ALL');
  }, [activeTab, sortOrder, selectedCategoryId]);

  const fetchStatistics = async () => {
    if (!canViewRevenue) return;
    const request = ++statisticsRequest.current;
    setLoading(true);
    try {
      const [prodRes, topRes] = await Promise.allSettled([
        adminDashboardApi.getTopProducts(apiStartDate, apiEndDate),
        adminDashboardApi.getTopToppings(apiStartDate, apiEndDate)
      ]);

      if (request !== statisticsRequest.current) return;
      setSoldProducts(prodRes.status === 'fulfilled' ? extractArray(prodRes.value) : []);
      setToppings(topRes.status === 'fulfilled' ? extractArray(topRes.value) : []);
      setStatisticsErrors({
        products: prodRes.status === 'rejected' ? getApiErrorMessage(prodRes.reason, 'Không tải được thống kê sản phẩm.') : '',
        toppings: topRes.status === 'rejected' ? getApiErrorMessage(topRes.reason, 'Không tải được thống kê topping.') : '',
      });
    } catch (error) {
      console.error('Lỗi lấy dữ liệu thống kê:', error);
    } finally {
      if (request === statisticsRequest.current) setLoading(false);
    }
  };

  // ================= BẬT / TẮT HOẠT ĐỘNG SẢN PHẨM =================
  const handleToggleProductAvailability = async (e, item) => {
    e.stopPropagation();
    if (!guardPermission(['PRODUCT_UPDATE', 'PRODUCT_MANAGE'])) return;

    const raw = item.rawProduct;
    if (!raw?.id) return;

    const lockKey = `product-${raw.id}`;
    if (togglingKey === lockKey) return;

    setActionError('');
    const nextAvailable = !Boolean(raw.isAvailable);
    const prodSizes = Array.isArray(raw.sizes) ? raw.sizes : [];
    const hasProdSizes = prodSizes.length > 0;
    const basePrice = hasProdSizes
      ? Number(prodSizes[0]?.price || raw.price || 0)
      : Number(raw.price || 0);

    const catIds =
      Array.isArray(raw.categories) && raw.categories.length > 0
        ? raw.categories.map((c) => Number(c.id))
        : raw.category?.id
        ? [Number(raw.category.id)]
        : [];

    const productPayload = {
      name: (raw.name || '').trim(),
      categoryIds: catIds,
      toppingIds: Array.isArray(raw.toppings)
        ? raw.toppings.map((t) => Number(t.id))
        : [],
      description: raw.description || '',
      price: basePrice,
      stockQuantity: Number(raw.stockQuantity ?? 0),
      isAvailable: nextAvailable,
      sizes: hasProdSizes
        ? prodSizes.map((s) => ({
            id: s.id || null,
            sizeName: (s.sizeName || '').trim(),
            price: Number(s.price || 0),
            isAvailable: s.isAvailable ?? true,
            imageUrl: s.imageUrl || ''
          }))
        : []
    };

    const sizeImageFiles = hasProdSizes ? prodSizes.map(() => null) : [];

    setTogglingKey(lockKey);
    setMenuProducts((prev) =>
      prev.map((p) => (p.id === raw.id ? { ...p, isAvailable: nextAvailable } : p))
    );

    try {
      const res = await adminProductApi.update(
        raw.id,
        productPayload,
        null,
        sizeImageFiles
      );
      const updated = res?.data?.data || res?.data || res;
      if (updated?.id) {
        setMenuProducts((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      }
      showAlert(
        'success',
        `Đã ${nextAvailable ? 'mở bán' : 'tạm ngưng'} "${raw.name}"!`
      );
    } catch (err) {
      setMenuProducts((prev) =>
        prev.map((p) => (p.id === raw.id ? { ...p, isAvailable: !nextAvailable } : p))
      );
      if (err?.response?.status === 403) {
        showAlert('error', DENY_MESSAGE);
      } else {
        setActionError(
          err.response?.data?.error ||
            err.response?.data?.message ||
            `Không thể cập nhật trạng thái cho "${raw.name}"!`
        );
      }
    } finally {
      setTogglingKey(null);
    }
  };

  // ================= BẬT / TẮT HOẠT ĐỘNG TOPPING =================
  const handleToggleToppingAvailability = async (e, item) => {
    e.stopPropagation();
    if (!guardPermission(['TOPPING_STATUS_TOGGLE'])) return;

    if (!item.canToggle || !item.id) return;

    const lockKey = `topping-${item.id}`;
    if (togglingKey === lockKey) return;

    setActionError('');
    const nextAvailable = !Boolean(item.isAvailable);
    setTogglingKey(lockKey);

    setMenuToppings((prev) =>
      prev.map((t) => (t.id === item.id ? { ...t, isAvailable: nextAvailable } : t))
    );

    try {
      await adminToppingApi.toggleAvailability(item.id);
      showAlert(
        'success',
        `Đã ${nextAvailable ? 'mở bán' : 'tạm ngưng'} topping "${item.displayName}"!`
      );
    } catch (err) {
      setMenuToppings((prev) =>
        prev.map((t) => (t.id === item.id ? { ...t, isAvailable: !nextAvailable } : t))
      );
      if (err?.response?.status === 403) {
        showAlert('error', DENY_MESSAGE);
      } else {
        setActionError(
          err.response?.data?.error ||
            err.response?.data?.message ||
            `Không thể cập nhật trạng thái cho topping "${item.displayName}"!`
        );
      }
    } finally {
      setTogglingKey(null);
    }
  };

  const handleOpenSizeGallery = (e, item, initialIndex = 0) => {
    if (e) e.stopPropagation();
    const sizesList = Array.isArray(item.normalizedSizes) ? item.normalizedSizes : [];
    if (sizesList.length === 0) return;

    setSizeGalleryModal({
      productName: item.displayName,
      productImage: item.imageUrl || DEFAULT_IMAGE,
      sizes: sizesList,
      activeIndex: Math.min(Math.max(0, initialIndex), sizesList.length - 1)
    });
  };

  const applyFilter = () => {
    if (!guardPermission(['REVENUE_VIEW'])) return;
    setDateError('');
    let start, end;
    if (filterMode === 'date') {
      start = dateVal;
      end = dateVal;
    } else if (filterMode === 'month') {
      const [year, month] = monthVal.split('-');
      start = `${year}-${month}-01`;
      const lastDay = new Date(Number(year), Number(month), 0).getDate();
      end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (filterMode === 'year') {
      start = `${yearVal}-01-01`;
      end = `${yearVal}-12-31`;
    } else if (filterMode === 'custom') {
      if (new Date(customStart) > new Date(customEnd)) {
        setDateError('Ngày bắt đầu không được lớn hơn ngày kết thúc!');
        return;
      }
      start = customStart;
      end = customEnd;
    }
    setApiStartDate(start);
    setApiEndDate(end);
  };

  const categories = useMemo(() => {
    const catMap = new Map();
    menuProducts.forEach((p) => {
      if (Array.isArray(p.categories)) {
        p.categories.forEach((c) => {
          if (c?.id) catMap.set(String(c.id), c.name);
        });
      } else if (p.category?.id) {
        catMap.set(String(p.category.id), p.category.name);
      }
    });
    const list = [{ id: 'all', name: 'Tất cả danh mục' }];
    catMap.forEach((name, id) => list.push({ id, name }));
    return list;
  }, [menuProducts]);

  const mergedProducts = useMemo(() => {
    const soldById = new Map();
    const soldByName = new Map();
    const matchedSoldKeys = new Set();

    soldProducts.forEach((sp, idx) => {
      const key = sp.comboId != null ? `combo-${sp.comboId}`
        : sp.productId ?? `name-${String(sp.productName || sp.name || idx).trim().toLowerCase()}`;
      const record = { ...sp, __key: key };
      if (sp.productId !== undefined && sp.productId !== null) {
        soldById.set(String(sp.productId), record);
      }
      const normName = String(sp.productName || sp.name || '').trim().toLowerCase();
      if (normName && sp.productId == null && sp.comboId == null) {
        soldByName.set(normName, record);
      }
    });

    const mergeSizes = (menuItem, salesItem) => {
      const menuSizes = menuItem?.sizes || menuItem?.productSizes || menuItem?.variants || [];
      const salesSizes = Array.isArray(salesItem?.sizes) ? salesItem.sizes : [];

      const soldSizeMap = new Map();
      salesSizes.forEach((s) => {
        const sName = getSizeShortCode(s.sizeName || s.name || '').toLowerCase();
        if (sName) {
          soldSizeMap.set(sName, {
            qty: Number(s.quantity ?? s.totalQuantity ?? 0),
            imageUrl: s.imageUrl || ''
          });
        }
      });

      if (menuSizes.length > 0) {
        const usedKeys = new Set();
        const combined = menuSizes.map((sz) => {
          const rawLabel = sz.sizeName || sz.name || 'Chuẩn';
          const key = getSizeShortCode(rawLabel).toLowerCase();
          usedKeys.add(key);
          const soldInfo = soldSizeMap.get(key);
          const ownImage = sz.imageUrl || soldInfo?.imageUrl || '';
          return {
            sizeLabel: formatSizeLabel(rawLabel),
            shortCode: getSizeShortCode(rawLabel),
            quantity: soldInfo?.qty ?? 0,
            price: Number(sz.price ?? menuItem?.price ?? 0),
            ownImageUrl: ownImage,
            displayImageUrl: ownImage || menuItem?.imageUrl || DEFAULT_IMAGE,
            isAvailable: sz.isAvailable ?? true
          };
        });

        salesSizes.forEach((s) => {
          const rawLabel = s.sizeName || s.name || 'Chuẩn';
          const key = getSizeShortCode(rawLabel).toLowerCase();
          if (!usedKeys.has(key)) {
            const ownImage = s.imageUrl || '';
            combined.push({
              sizeLabel: formatSizeLabel(rawLabel),
              shortCode: getSizeShortCode(rawLabel),
              quantity: Number(s.quantity ?? s.totalQuantity ?? 0),
              price: 0,
              ownImageUrl: ownImage,
              displayImageUrl: ownImage || menuItem?.imageUrl || DEFAULT_IMAGE,
              isAvailable: true
            });
          }
        });

        return combined;
      }

      return salesSizes.map((s) => {
        const rawLabel = s.sizeName || s.name || 'Chuẩn';
        const ownImage = s.imageUrl || '';
        return {
          sizeLabel: formatSizeLabel(rawLabel),
          shortCode: getSizeShortCode(rawLabel),
          quantity: Number(s.quantity ?? s.totalQuantity ?? 0),
          price: 0,
          ownImageUrl: ownImage,
          displayImageUrl: ownImage || salesItem?.imageUrl || DEFAULT_IMAGE,
          isAvailable: true
        };
      });
    };

    const result = [];

    menuProducts.forEach((mp) => {
      const normName = String(mp.name || '').trim().toLowerCase();
      const sales =
        (mp.id !== undefined && mp.id !== null ? soldById.get(String(mp.id)) : null) ||
        soldByName.get(normName) ||
        null;

      if (sales) {
        matchedSoldKeys.add(sales.__key);
      }

      const catIds = [];
      if (Array.isArray(mp.categories)) {
        mp.categories.forEach((c) => c?.id && catIds.push(String(c.id)));
      } else if (mp.category?.id) {
        catIds.push(String(mp.category.id));
      }

      result.push({
        id: mp.id,
        rawProduct: mp,
        canToggle: !mp.catalogOnly && !mp.deletedAt,
        isAvailable: mp.isAvailable ?? true,
        displayName: mp.name,
        imageUrl: mp.imageUrl || '',
        price: Number(mp.price || 0),
        averageRating: Number(mp.averageRating || 0),
        totalReviews: Number(mp.totalReviews || 0),
        categoryIds: catIds,
        qty: sales ? Number(sales.totalQuantity ?? sales.quantity ?? 0) : 0,
        revenue: sales ? Number(sales.totalRevenue ?? sales.revenue ?? 0) : 0,
        normalizedSizes: mergeSizes(mp, sales)
      });
    });

    soldProducts.forEach((sp, idx) => {
      const key = sp.comboId != null ? `combo-${sp.comboId}`
        : sp.productId ?? `name-${String(sp.productName || sp.name || idx).trim().toLowerCase()}`;
      if (!matchedSoldKeys.has(key)) {
        result.push({
          id: sp.productId ?? (sp.comboId != null ? `combo-${sp.comboId}` : `archived-${idx}`),
          rawProduct: null,
          canToggle: false,
          isAvailable: false,
          displayName: sp.productName || sp.name || 'Sản phẩm',
          imageUrl: sp.imageUrl || '',
          price: 0,
          averageRating: 0,
          totalReviews: 0,
          categoryIds: [],
          qty: Number(sp.totalQuantity ?? sp.quantity ?? 0),
          revenue: Number(sp.totalRevenue ?? sp.revenue ?? 0),
          normalizedSizes: mergeSizes(null, sp),
          isArchived: sp.comboId == null
        });
      }
    });

    return result;
  }, [menuProducts, soldProducts]);

  const mergedToppings = useMemo(() => mergeToppingSales(menuToppings, toppings).filter((item) => item.qty > 0), [menuToppings, toppings]);

  const displayedError = statisticsErrors[activeTab] || (activeTab === 'products' ? catalogError : '');
  const displayedItems = useMemo(() => {
    const baseList = displayedError ? [] : activeTab === 'products' ? mergedProducts : mergedToppings;

    const sortedDesc = [...baseList]
      .sort((a, b) => b.qty - a.qty || a.displayName.localeCompare(b.displayName, 'vi'))
      .map((item, idx) => ({ ...item, popularRank: idx + 1 }));

    const ordered = sortOrder === 'desc' ? sortedDesc : [...sortedDesc].reverse();

    const q = searchKeyword.trim().toLowerCase();

    return ordered.filter((item) => {
      if (
        activeTab === 'products' &&
        selectedCategoryId !== 'all' &&
        !item.categoryIds?.includes(selectedCategoryId)
      ) {
        return false;
      }
      if (statusFilter === 'AVAILABLE' && !item.isAvailable) {
        return false;
      }
      if (statusFilter === 'UNAVAILABLE' && item.isAvailable) {
        return false;
      }
      if (q && !item.displayName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [
    activeTab,
    mergedProducts,
    mergedToppings,
    displayedError,
    sortOrder,
    selectedCategoryId,
    statusFilter,
    searchKeyword
  ]);

  const totalSoldUnits = useMemo(
    () => displayedItems.reduce((sum, item) => sum + item.qty, 0),
    [displayedItems]
  );

  const maxItemQty = useMemo(
    () => displayedItems.reduce((max, item) => Math.max(max, item.qty), 0),
    [displayedItems]
  );

  const isProductTab = activeTab === 'products';

  const toggleExpand = (itemKey) => {
    setExpandedItemKey((prev) => (prev === itemKey ? null : itemKey));
  };

  const getItemMood = (index, qty) => {
    if (sortOrder === 'desc' && qty > 0) {
      if (index === 0) return 'champion';
      if (index === 1) return 'runner2';
      if (index === 2) return 'runner3';
    }
    if (sortOrder === 'asc') {
      if (qty === 0 || index < 3) return 'rockBottom';
    }
    return 'normal';
  };

  const activePreviewSize =
    sizeGalleryModal?.sizes?.[sizeGalleryModal.activeIndex] || null;

  // Chặn nếu không có quyền xem thống kê doanh thu/sản phẩm
  if (!canViewRevenue) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền xem thống kê sản phẩm & topping bán chạy (REVENUE_VIEW).
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-7xl mx-auto text-slate-100 font-sans pb-16">
      {/* KEYFRAMES HOẠT ẢNH THI ĐUA & ĐÁY XÃ HỘI */}
      <style>{`
        @keyframes trophyCheer {
          0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
          25% { transform: translateY(-4px) rotate(-10deg) scale(1.1); }
          50% { transform: translateY(-1px) rotate(8deg) scale(1.06); }
          75% { transform: translateY(-4px) rotate(-6deg) scale(1.1); }
        }
        @keyframes racerSprint {
          0%, 100% { transform: translateX(0px) scale(1); }
          50% { transform: translateX(3px) scale(1.05); }
        }
        @keyframes trackShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        @keyframes rockBottomShiver {
          0%, 100% { transform: translateX(0px) rotate(0deg); }
          20% { transform: translateX(-1.5px) rotate(-2deg); }
          40% { transform: translateX(1.5px) rotate(2deg); }
          60% { transform: translateX(-1px) rotate(-1deg); }
          80% { transform: translateX(1px) rotate(1deg); }
        }
        .animate-trophy-cheer {
          animation: trophyCheer 1.8s ease-in-out infinite;
        }
        .animate-racer-sprint {
          animation: racerSprint 1.4s ease-in-out infinite;
        }
        .animate-race-track {
          background-size: 200% 100%;
          animation: trackShimmer 2.5s linear infinite;
        }
        .animate-rock-bottom {
          animation: rockBottomShiver 2.4s ease-in-out infinite;
        }
      `}</style>

      {/* HEADER + BỘ LỌC THỜI GIAN */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-amber-400 flex items-center gap-2">
              <Trophy size={20} className="text-amber-500 shrink-0" />
              <span>Thống Kê Sản Phẩm & Topping</span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Kỳ báo cáo: <b className="text-slate-200">{formatDateVN(apiStartDate)}</b> –{' '}
              <b className="text-slate-200">{formatDateVN(apiEndDate)}</b>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800 w-full xl:w-auto">
          {!dailyOnly && (<select
            value={filterMode}
            onChange={(e) => {
              setFilterMode(e.target.value);
              setDateError('');
            }}
            className="bg-slate-900 text-amber-400 text-xs font-bold py-2 px-3 rounded-lg outline-none cursor-pointer border border-slate-800 hover:border-amber-500/40 transition shrink-0"
          >
            <option value="month">Theo tháng</option>
            <option value="date">Ngày cụ thể</option>
            <option value="custom">Tùy chỉnh</option>
            <option value="year">Theo năm</option>
          </select>)}

          <div className="flex items-center gap-2 px-2 flex-1 sm:flex-initial">
            <Calendar size={15} className="text-amber-500 shrink-0" />

            {filterMode === 'date' && (
              <input
                type="date"
                aria-label="Ngày thống kê"
                max={currentDate}
                value={dateVal}
                onChange={(e) => {
                  const day = e.target.value;
                  setDateVal(day);
                  if (dailyOnly && day && day <= currentDate) {
                    setApiStartDate(day);
                    setApiEndDate(day);
                  }
                }}
                onClick={(e) => e.target.showPicker?.()}
                onKeyDown={(e) => e.preventDefault()}
                className="bg-transparent text-xs font-semibold text-slate-200 outline-none cursor-pointer"
              />
            )}

            {filterMode === 'month' && (
              <input
                type="month"
                value={monthVal}
                onChange={(e) => setMonthVal(e.target.value)}
                onClick={(e) => e.target.showPicker?.()}
                onKeyDown={(e) => e.preventDefault()}
                className="bg-transparent text-xs font-semibold text-slate-200 outline-none cursor-pointer"
              />
            )}

            {filterMode === 'year' && (
              <input
                type="number"
                min="2000"
                max="2100"
                value={yearVal}
                onChange={(e) => setYearVal(e.target.value)}
                className="text-xs font-semibold text-slate-200 outline-none py-1 px-2 w-20 text-center bg-slate-900 rounded-lg border border-slate-800"
                placeholder="Năm"
              />
            )}

            {filterMode === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 outline-none cursor-pointer"
                />
                <span className="text-slate-500 text-xs">→</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 outline-none cursor-pointer"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={applyFilter}
            disabled={loading}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ml-auto sm:ml-0 disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : 'Tra cứu'}
          </button>
        </div>
      </div>

      {dateError && (
        <div className="flex items-center gap-2 text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 rounded-xl">
          <AlertCircle size={15} /> {dateError}
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 rounded-xl">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} /> {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* THANH ĐIỀU KHIỂN */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-3 shadow-md">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                isProductTab
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Coffee size={14} />
              <span>Sản phẩm ({mergedProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('toppings')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                !isProductTab
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles size={14} />
              <span>Topping ({mergedToppings.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400 pl-1">
            <span>
              Hiển thị: <b className="text-slate-200">{displayedItems.length}</b>
            </span>
            <span className="text-slate-700">•</span>
            <span>
              Tổng bán:{' '}
              <b className="text-emerald-400">
                {totalSoldUnits} {isProductTab ? 'ly' : 'phần'}
              </b>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {isProductTab && categories.length > 1 && (
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
              <Filter size={13} className="text-amber-500 shrink-0" />
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-200 outline-none cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id} className="bg-slate-900 text-slate-200">
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-200 outline-none cursor-pointer"
          >
            <option value="ALL" className="bg-slate-900">Tất cả trạng thái</option>
            <option value="AVAILABLE" className="bg-slate-900 text-emerald-400">Đang hoạt động</option>
            <option value="UNAVAILABLE" className="bg-slate-900 text-rose-400">Đang tạm ngưng</option>
          </select>

          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setSortOrder('desc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                sortOrder === 'desc'
                  ? 'bg-slate-800 text-amber-400 border border-amber-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowDownWideNarrow size={14} />
              Nhiều nhất
            </button>
            <button
              type="button"
              onClick={() => setSortOrder('asc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                sortOrder === 'asc'
                  ? 'bg-slate-800 text-rose-400 border border-rose-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowUpNarrowWide size={14} />
              Ít nhất
            </button>
          </div>

          <div className="relative flex-1 sm:w-48">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder={isProductTab ? 'Tìm tên món...' : 'Tìm tên topping...'}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-amber-500 transition"
            />
          </div>
        </div>
      </div>

      {/* DANH SÁCH BẢNG XẾP HẠNG + ACCORDION */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xl">
        {loading || (isProductTab && catalogLoading) ? (
          <LoadingState tone="dark" variant="rows" message="Đang tải dữ liệu thống kê…" className="p-4 sm:p-5" />
        ) : displayedItems.length === 0 ? (
          <div className="py-24 flex flex-col items-center justify-center text-slate-500 gap-2.5">
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800">
              {isProductTab ? (
                <Coffee size={32} className="text-slate-600" />
              ) : (
                <Sparkles size={32} className="text-slate-600" />
              )}
            </div>
            <p className="font-medium text-sm text-slate-400">
              {displayedError || (searchKeyword.trim() || selectedCategoryId !== 'all' || statusFilter !== 'ALL'
                ? 'Không tìm thấy mục nào phù hợp với bộ lọc hiện tại'
                : isProductTab
                ? 'Chưa có dữ liệu sản phẩm'
                : 'Chưa có topping trong khoảng thời gian này')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {displayedItems.map((item, index) => {
              const itemKey = `${activeTab}-${item.id || item.displayName}-${index}`;
              const isExpanded = expandedItemKey === itemKey;
              const mood = getItemMood(sortOrder === 'desc' ? item.popularRank - 1 : index, item.qty);
              const lockKey = `${isProductTab ? 'product' : 'topping'}-${item.id}`;
              const isToggling = togglingKey === lockKey;
              const isPaused = !item.isAvailable && !item.isArchived;
              const canToggleCurrent = isProductTab ? canToggleProduct : canToggleTopping;

              const sharePercent =
                totalSoldUnits > 0 ? ((item.qty / totalSoldUnits) * 100).toFixed(1) : '0.0';
              const relativeBarWidth =
                maxItemQty > 0 && item.qty > 0
                  ? Math.max(6, Math.round((item.qty / maxItemQty) * 100))
                  : 0;

              const cardThemeClass =
                mood === 'champion'
                  ? 'bg-gradient-to-r from-amber-500/12 via-slate-950 to-slate-950 border-amber-500/50 shadow-lg shadow-amber-500/5'
                  : mood === 'runner2'
                  ? 'bg-gradient-to-r from-slate-300/10 via-slate-950 to-slate-950 border-slate-400/40'
                  : mood === 'runner3'
                  ? 'bg-gradient-to-r from-orange-500/10 via-slate-950 to-slate-950 border-orange-500/35'
                  : mood === 'rockBottom'
                  ? 'bg-gradient-to-r from-rose-950/30 via-slate-950 to-slate-950 border-rose-500/25'
                  : 'bg-slate-950/90 border-slate-800/90 hover:border-slate-700';

              return (
                <div
                  key={itemKey}
                  className={`rounded-2xl border transition-all duration-300 overflow-hidden ${cardThemeClass} ${
                    isPaused ? 'opacity-80' : ''
                  }`}
                >
                  <div
                    onClick={() => toggleExpand(itemKey)}
                    className="px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer select-none group"
                  >
                    {/* TRÁI */}
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        {mood === 'champion' && (
                          <span
                            className="absolute -top-3 -right-2 text-base animate-trophy-cheer pointer-events-none select-none drop-shadow"
                            title="Quán quân cầm cúp ăn mừng!"
                          >
                            🏆
                          </span>
                        )}
                        {mood === 'runner2' && (
                          <span className="absolute -top-2.5 -right-2 text-sm animate-racer-sprint pointer-events-none select-none">
                            🥈
                          </span>
                        )}
                        {mood === 'runner3' && (
                          <span className="absolute -top-2.5 -right-2 text-sm animate-racer-sprint pointer-events-none select-none">
                            🥉
                          </span>
                        )}
                        {mood === 'rockBottom' && (
                          <span
                            className="absolute -top-2.5 -right-2 text-sm animate-rock-bottom pointer-events-none select-none"
                            title="Đáy xã hội"
                          >
                            🥶
                          </span>
                        )}

                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-sm sm:text-base transition-transform ${
                            mood === 'champion'
                              ? 'bg-gradient-to-br from-amber-300 via-amber-500 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/30 ring-2 ring-amber-400/50'
                              : mood === 'runner2'
                              ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-950 shadow-md'
                              : mood === 'runner3'
                              ? 'bg-gradient-to-br from-orange-400 to-amber-700 text-white shadow-md'
                              : mood === 'rockBottom'
                              ? 'bg-rose-950/70 text-rose-300 border border-rose-500/30 animate-rock-bottom'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          #{item.popularRank}
                        </div>
                      </div>

                      {(isProductTab || item.imageUrl) && (
                        <div
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl overflow-hidden bg-slate-900 border shrink-0 flex items-center justify-center ${
                            mood === 'champion'
                              ? 'border-amber-400/60'
                              : mood === 'rockBottom' || isPaused
                              ? 'border-rose-500/30 grayscale-[35%]'
                              : 'border-slate-800'
                          }`}
                        >
                          {item.imageUrl ? (
                            <MediaImage
                              src={item.imageUrl}
                              alt={item.displayName}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <Coffee size={18} className="text-slate-600" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={`font-bold text-sm sm:text-base transition truncate ${
                              isPaused
                                ? 'text-slate-400'
                                : mood === 'champion'
                                ? 'text-amber-300'
                                : mood === 'rockBottom'
                                ? 'text-slate-300'
                                : 'text-slate-100 group-hover:text-amber-400'
                            }`}
                          >
                            {item.displayName}
                          </h3>

                          {mood === 'champion' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
                              <Trophy size={10} className="animate-trophy-cheer" />
                              Quán quân dẫn đầu
                            </span>
                          )}
                          {mood === 'runner2' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-400/15 text-slate-200 border border-slate-400/30">
                              <Zap size={10} className="text-amber-300 animate-racer-sprint" />
                              Á quân bám đuổi
                            </span>
                          )}
                          {mood === 'runner3' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                              <Flame size={10} className="text-orange-400 animate-racer-sprint" />
                              Top 3 bứt tốc
                            </span>
                          )}
                          {mood === 'rockBottom' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 animate-rock-bottom">
                              {item.qty === 0 ? (
                                <>
                                  <Snowflake size={10} /> Đáy xã hội • Ế mốc meo
                                </>
                              ) : (
                                <>
                                  <TrendingDown size={10} /> Đáy xã hội • Cần giải cứu
                                </>
                              )}
                            </span>
                          )}

                          {item.qty > 0 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-900 text-slate-400 border border-slate-800">
                              {sharePercent}%
                            </span>
                          )}

                          {sortOrder === 'asc' && item.qty > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-400 border border-sky-500/20">
                              Top #{item.popularRank}
                            </span>
                          )}

                          {item.averageRating > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400/90">
                              <RatingStars value={item.averageRating} size={11} />
                              {item.averageRating.toFixed(1)}
                            </span>
                          )}

                          {item.revenue > 0 && (
                            <span className="text-[11px] font-semibold text-emerald-400">
                              • {formatVND(item.revenue)}
                            </span>
                          )}
                        </div>

                        {isProductTab && item.normalizedSizes.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.normalizedSizes.map((s, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={(e) => handleOpenSizeGallery(e, item, sIdx)}
                                title={`Bấm để xem ảnh ${s.sizeLabel}`}
                                className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-md text-[11px] font-semibold border transition hover:brightness-125 cursor-pointer ${getSizePillClass(
                                  s.sizeLabel,
                                  s.quantity
                                )}`}
                              >
                                <MediaImage
                                  src={s.displayImageUrl}
                                  alt={s.sizeLabel}
                                  className="w-4 h-4 rounded object-cover border border-white/10 shrink-0"
                                />
                                <span>{s.sizeLabel}:</span>
                                <b className="font-bold">{s.quantity} ly</b>
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="w-full max-w-md h-2 bg-slate-900 rounded-full overflow-hidden p-0.5 border border-slate-800/80">
                          {mood === 'rockBottom' && item.qty === 0 ? (
                            <div className="h-full w-full rounded-full bg-[repeating-linear-gradient(45deg,rgba(244,63,94,0.12),rgba(244,63,94,0.12)_6px,transparent_6px,transparent_12px)]" />
                          ) : (
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                mood === 'champion'
                                  ? 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 animate-race-track'
                                  : mood === 'runner2'
                                  ? 'bg-gradient-to-r from-slate-400 via-white to-slate-400 animate-race-track'
                                  : mood === 'runner3'
                                  ? 'bg-gradient-to-r from-orange-600 via-amber-400 to-orange-600 animate-race-track'
                                  : mood === 'rockBottom'
                                  ? 'bg-rose-500/50'
                                  : isProductTab
                                  ? 'bg-amber-500/70'
                                  : 'bg-emerald-500/70'
                              }`}
                              style={{ width: `${relativeBarWidth}%` }}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* PHẢI: CÔNG TẮC HOẠT ĐỘNG (CHỈ HIỆN NẾU CÓ QUYỀN) + SỐ LƯỢNG */}
                    <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-4 pt-2 md:pt-0 border-t md:border-t-0 border-slate-800/60 shrink-0">
                      {item.isArchived ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900 text-slate-500 border border-slate-800">
                          Đã xóa
                        </span>
                      ) : item.canToggle && canToggleCurrent ? (
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={(e) =>
                            isProductTab
                              ? handleToggleProductAvailability(e, item)
                              : handleToggleToppingAvailability(e, item)
                          }
                          title={
                            item.isAvailable
                              ? 'Đang hoạt động — Bấm để tạm ngưng'
                              : 'Đang tạm ngưng — Bấm để bật hoạt động'
                          }
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                            item.isAvailable
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500/20'
                          }`}
                        >
                          {isToggling ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <span
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                item.isAvailable ? 'bg-emerald-500' : 'bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  item.isAvailable ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          )}
                          <span>{item.isAvailable ? 'Hoạt động' : 'Tạm ngưng'}</span>
                        </button>
                      ) : item.canToggle ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            item.isAvailable
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          }`}
                        >
                          {item.isAvailable ? 'Hoạt động' : 'Tạm ngưng'}
                        </span>
                      ) : null}

                      <div className="text-left md:text-right min-w-[68px]">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">
                          Đã bán
                        </span>
                        <div className="flex items-baseline gap-1 md:justify-end">
                          <span
                            className={`text-xl sm:text-2xl font-black ${
                              mood === 'champion'
                                ? 'text-amber-400'
                                : mood === 'rockBottom'
                                ? 'text-rose-400/80'
                                : 'text-slate-100'
                            }`}
                          >
                            {item.qty}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">
                            {isProductTab ? 'ly' : 'phần'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(itemKey);
                        }}
                        aria-label="Mở chi tiết"
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                          isExpanded
                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                            : 'bg-slate-900 border-slate-800 text-slate-400 group-hover:text-amber-400 group-hover:border-amber-500/40'
                        }`}
                      >
                        <ChevronDown
                          size={17}
                          className={`transition-transform duration-300 ${
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* ACCORDION TRƯỢT XUỐNG */}
                  <div
                    className={`grid transition-all duration-300 ease-out ${
                      isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-4 pb-4 pt-3 border-t border-slate-800/80 bg-slate-900/55">
                        {isProductTab ? (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                                <Layers size={14} className="text-amber-400" />
                                Chi tiết phân bổ & ảnh từng Size
                              </span>
                              <div className="flex items-center gap-3">
                                {item.normalizedSizes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenSizeGallery(e, item, 0)}
                                    className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                                  >
                                    <ImageIcon size={13} /> Xem bộ ảnh size
                                  </button>
                                )}
                                <span className="text-slate-400">
                                  Hạng phổ biến toàn menu:{' '}
                                  <b className="text-amber-400">#{item.popularRank}</b>
                                </span>
                              </div>
                            </div>

                            {item.normalizedSizes.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {item.normalizedSizes.map((s, sIdx) => {
                                  const pct =
                                    item.qty > 0 ? Math.round((s.quantity / item.qty) * 100) : 0;

                                  return (
                                    <div
                                      key={sIdx}
                                      className="bg-slate-950 p-3 rounded-xl border border-slate-800 hover:border-slate-700 transition space-y-2.5"
                                    >
                                      <div className="flex justify-between items-center gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <button
                                            type="button"
                                            onClick={(e) => handleOpenSizeGallery(e, item, sIdx)}
                                            title={`Phóng to ảnh ${s.sizeLabel}`}
                                            className="w-12 h-12 rounded-xl overflow-hidden bg-slate-900 border border-slate-700 hover:border-amber-400 shrink-0 relative group/sz cursor-pointer"
                                          >
                                            <MediaImage
                                              src={s.displayImageUrl}
                                              alt={s.sizeLabel}
                                              className="w-full h-full object-cover group-hover/sz:scale-110 transition-transform duration-300"
                                            />
                                            <span className="absolute inset-0 bg-black/50 opacity-0 group-hover/sz:opacity-100 flex items-center justify-center transition">
                                              <ZoomIn size={15} className="text-amber-300" />
                                            </span>
                                          </button>

                                          <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                              <span
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-black border ${getSizePillClass(
                                                  s.sizeLabel,
                                                  s.quantity
                                                )}`}
                                              >
                                                {s.shortCode}
                                              </span>
                                              <span className="text-xs font-bold text-slate-100 truncate">
                                                {s.sizeLabel}
                                              </span>
                                            </div>
                                            {s.price > 0 && (
                                              <span className="text-[11px] text-slate-400 block mt-0.5">
                                                {formatVND(s.price)}
                                              </span>
                                            )}
                                            <span className="text-[10px] text-slate-500 block">
                                              {s.ownImageUrl ? 'Ảnh riêng theo size' : 'Ảnh chung của món'}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                          <span
                                            className={`font-black text-base ${
                                              s.quantity > 0 ? 'text-amber-400' : 'text-slate-500'
                                            }`}
                                          >
                                            {s.quantity}
                                          </span>
                                          <span className="text-[11px] text-slate-400 ml-1">
                                            ly ({pct}%)
                                          </span>
                                        </div>
                                      </div>

                                      <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-amber-500 rounded-full transition-all duration-500"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-3.5 py-2.5 rounded-xl border border-slate-800 text-xs">
                                <span className="text-slate-400">
                                  Sản phẩm tiêu chuẩn (không chia nhiều size)
                                  {item.price > 0 ? ` • Giá bán: ${formatVND(item.price)}` : ''}
                                </span>
                                <span className="font-bold text-amber-400">
                                  Tổng bán: {item.qty} ly
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                              <span className="text-slate-500 block text-[11px]">
                                Thứ hạng phổ biến
                              </span>
                              <b className="text-amber-400 text-sm mt-0.5 block">
                                Top #{item.popularRank} Topping
                              </b>
                            </div>
                            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                              <span className="text-slate-500 block text-[11px]">
                                Tỷ trọng lượt gọi
                              </span>
                              <b className="text-slate-200 text-sm mt-0.5 block">
                                {sharePercent}% tổng topping
                              </b>
                            </div>
                            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                              <span className="text-slate-500 block text-[11px]">
                                Doanh thu topping
                              </span>
                              <b className="text-emerald-400 text-sm mt-0.5 block">
                                {item.revenue > 0 ? formatVND(item.revenue) : 'Chưa ghi nhận'}
                              </b>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL XEM ẢNH TỪNG SIZE */}
      {sizeGalleryModal && activePreviewSize && (
        <div
          onClick={() => setSizeGalleryModal(null)}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-5 shadow-2xl relative space-y-4"
          >
            <button
              type="button"
              onClick={() => setSizeGalleryModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="pr-10">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
                Hình ảnh theo kích cỡ
              </span>
              <h3 className="text-lg font-bold text-slate-100 truncate">
                {sizeGalleryModal.productName} • {activePreviewSize.sizeLabel}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {activePreviewSize.price > 0 && (
                  <>
                    Giá: <b className="text-amber-400">{formatVND(activePreviewSize.price)}</b> •{' '}
                  </>
                )}
                Đã bán: <b className="text-emerald-400">{activePreviewSize.quantity} ly</b>
                {' • '}
                <span>
                  {activePreviewSize.ownImageUrl ? 'Ảnh riêng của size' : 'Ảnh mặc định của món'}
                </span>
              </p>
            </div>

            <div className="w-full aspect-square rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
              <MediaImage
                src={activePreviewSize.displayImageUrl}
                alt={activePreviewSize.sizeLabel}
                className="w-full h-full object-cover"
              />
            </div>

            {sizeGalleryModal.sizes.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pt-1">
                {sizeGalleryModal.sizes.map((sz, idx) => {
                  const isCurrent = idx === sizeGalleryModal.activeIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setSizeGalleryModal((prev) => ({ ...prev, activeIndex: idx }))
                      }
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition shrink-0 cursor-pointer ${
                        isCurrent
                          ? 'bg-amber-500/20 text-amber-300 border-amber-400'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <MediaImage
                        src={sz.displayImageUrl}
                        alt={sz.sizeLabel}
                        className="w-6 h-6 rounded-lg object-cover"
                      />
                      <span>{sz.sizeLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ALERT POPUP */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
}
