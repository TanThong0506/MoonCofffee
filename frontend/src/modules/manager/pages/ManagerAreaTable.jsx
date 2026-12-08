import { QrCode } from 'lucide-react';
import TablePlan from '../../../components/TablePlan';
import TableQrDialog from '../../../components/TableQrDialog';
import MediaImage from '../../../components/MediaImage';
import LoadingState from '../../../components/LoadingState';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { adminAreaApi } from '../../../api/admin/adminAreaApi';
import { adminTableApi } from '../../../api/admin/adminTableApi';
import {
  Plus, Edit, Trash2, MapPin, Users, Image as ImageIcon,
  X, Loader2, CheckCircle2, AlertCircle, Grid, FileText, Lock, Tag,
  ChevronLeft, ShieldAlert
} from 'lucide-react';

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

export default function ManagerAreaTable() {
  const navigate = useNavigate();
  const outletContext = useOutletContext() || {};
  const { hasPermission: contextHasPermission } = outletContext;
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = outletContext.user || fallbackAuth.user || {};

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
      Boolean(outletContext.isOwner) ||
      Boolean(outletContext.isManager) ||
      roleCandidates.some((r) => ['ADMIN', 'SUPER_ADMIN', 'OWNER', 'MANAGER'].includes(r))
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
    return new Set([
      ...extractPermList(outletContext.permissions),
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
        if (targets.some((code) => contextHasPermission(code))) {
          return true;
        }
      }

      return targets.some((code) => allGrantedPermissions.has(code));
    },
    [isFullAccessRole, contextHasPermission, allGrantedPermissions]
  );

  // ================= PHÂN QUYỀN KHU VỰC & BÀN =================
  const canViewArea = hasPermission(['AREA_VIEW', 'AREA_MANAGE', 'TABLE_VIEW']);
  const canCreateArea = hasPermission(['AREA_CREATE', 'AREA_MANAGE']);
  const canUpdateArea = hasPermission(['AREA_UPDATE', 'AREA_MANAGE']);
  const canDeleteArea = hasPermission(['AREA_DELETE', 'AREA_MANAGE']);

  const canViewTable = hasPermission(['TABLE_VIEW', 'TABLE_MANAGE']);
  const canCreateTable = hasPermission(['TABLE_CREATE', 'TABLE_MANAGE']);
  const canUpdateTable = hasPermission(['TABLE_UPDATE', 'TABLE_MANAGE']);
  const canDeleteTable = hasPermission(['TABLE_DELETE', 'TABLE_MANAGE']);

  const canAccessPage = canViewArea || canViewTable;

  const [areas, setAreas] = useState([]);
  const [tables, setTables] = useState([]);
  const [selectedAreaId, setSelectedAreaId] = useState(null);

  const [loadingAreas, setLoadingAreas] = useState(true);
  const [loadingTables, setLoadingTables] = useState(false);
  const [saving, setSaving] = useState(false);

  const [areaModal, setAreaModal] = useState({ isOpen: false, mode: 'CREATE', data: null });
  const [tableModal, setTableModal] = useState({ isOpen: false, mode: 'CREATE', data: null });
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, type: '', data: null });
  const [qrTable, setQrTable] = useState(null);
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const [areaForm, setAreaForm] = useState({ name: '', areaCode: '', description: '' });
  const [areaImageFile, setAreaImageFile] = useState(null);
  const [areaImagePreview, setAreaImagePreview] = useState(null);

  const [tableForm, setTableForm] = useState({ tableName: '', capacity: 4, areaId: '', status: 'EMPTY' });

  const showAlert = (type, title, message) => setAlert({ isOpen: true, type, title, message });

  const guardPermission = (permCode) => {
    if (!hasPermission(permCode)) {
      showAlert('error', 'Không có quyền', DENY_MESSAGE);
      return false;
    }
    return true;
  };

  const handleApiError = (err, fallbackTitle, fallbackMsg) => {
    if (err?.response?.status === 403) {
      showAlert('error', 'Không có quyền', DENY_MESSAGE);
      return;
    }
    const errMsg = err?.response?.data?.message || err?.response?.data?.error || err?.response?.data || fallbackMsg;
    showAlert('error', fallbackTitle, typeof errMsg === 'string' ? errMsg : fallbackMsg);
  };

  const isSystemManagedStatus = (status) => ['OCCUPIED', 'PAYMENT_REQUESTED', 'RESERVED'].includes(status);

  const fetchAreas = async () => {
    if (!canViewArea) {
      setLoadingAreas(false);
      return;
    }
    setLoadingAreas(true);
    try {
      const res = await adminAreaApi.getAll();
      const areaData = res?.data?.data || res?.data || res || [];
      const list = Array.isArray(areaData) ? areaData : [];
      setAreas(list);

      if (list.length > 0 && !selectedAreaId) {
        setSelectedAreaId(list[0].id);
      } else if (list.length === 0) {
        setTables([]);
      }
    } catch (err) {
      handleApiError(err, 'Lỗi', 'Không thể tải danh sách Khu vực!');
    } finally {
      setLoadingAreas(false);
    }
  };

  const fetchTables = async (areaId) => {
    if (!areaId || !canViewTable) {
      setTables([]);
      return;
    }
    setLoadingTables(true);
    try {
      const res = await adminTableApi.getByArea(areaId);
      const tableData = res?.data?.data || res?.data || res || [];
      setTables(Array.isArray(tableData) ? tableData : []);
    } catch (err) {
      handleApiError(err, 'Lỗi', 'Không thể tải danh sách Bàn!');
    } finally {
      setLoadingTables(false);
    }
  };

  useEffect(() => {
    if (canAccessPage) fetchAreas();
  }, [canAccessPage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedAreaId && canViewTable) fetchTables(selectedAreaId);
  }, [selectedAreaId, canViewTable]); // eslint-disable-line react-hooks/exhaustive-deps

  const openAreaModal = (mode, data = null) => {
    const reqPerm = mode === 'EDIT' ? ['AREA_UPDATE', 'AREA_MANAGE'] : ['AREA_CREATE', 'AREA_MANAGE'];
    if (!guardPermission(reqPerm)) return;

    setAreaModal({ isOpen: true, mode, data });
    if (mode === 'EDIT' && data) {
      setAreaForm({
        name: data.name || '',
        areaCode: data.areaCode || '',
        description: data.description || ''
      });
      setAreaImagePreview(data.imageUrl || null);
      setAreaImageFile(null);
    } else {
      setAreaForm({ name: '', areaCode: '', description: '' });
      setAreaImagePreview(null);
      setAreaImageFile(null);
    }
  };

  const handleAreaImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setAreaImageFile(file);
      setAreaImagePreview(URL.createObjectURL(file));
    }
  };

  const submitArea = async (e) => {
    e.preventDefault();
    const reqPerm = areaModal.mode === 'CREATE'
      ? ['AREA_CREATE', 'AREA_MANAGE']
      : ['AREA_UPDATE', 'AREA_MANAGE'];
    if (!guardPermission(reqPerm)) return;

    if (!areaForm.name.trim()) return showAlert('error', 'Lỗi', 'Vui lòng nhập tên khu vực');

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', areaForm.name.trim());
      if (areaForm.areaCode) formData.append('areaCode', areaForm.areaCode.trim().toUpperCase());
      formData.append('description', areaForm.description ? areaForm.description.trim() : '');
      if (areaImageFile) {
        formData.append('image', areaImageFile);
      }

      if (areaModal.mode === 'CREATE') {
        await adminAreaApi.create(formData);
        showAlert('success', 'Thành công', 'Đã thêm khu vực mới!');
      } else {
        await adminAreaApi.update(areaModal.data.id, formData);
        showAlert('success', 'Thành công', 'Đã cập nhật khu vực!');
      }
      setAreaModal({ isOpen: false, mode: 'CREATE', data: null });
      fetchAreas();
    } catch (err) {
      handleApiError(err, 'Lỗi', 'Không thể lưu khu vực!');
    } finally {
      setSaving(false);
    }
  };

  const openTableModal = (mode, data = null) => {
    const reqPerm = mode === 'EDIT' ? ['TABLE_UPDATE', 'TABLE_MANAGE'] : ['TABLE_CREATE', 'TABLE_MANAGE'];
    if (!guardPermission(reqPerm)) return;

    setTableModal({ isOpen: true, mode, data });
    if (mode === 'EDIT' && data) {
      setTableForm({
        tableName: data.tableName || '',
        capacity: data.capacity || 4,
        areaId: data.areaId || selectedAreaId,
        status: data.status || 'EMPTY'
      });
    } else {
      setTableForm({
        tableName: '',
        capacity: 4,
        areaId: selectedAreaId || (areas[0]?.id || ''),
        status: 'EMPTY'
      });
    }
  };

  const submitTable = async (e) => {
    e.preventDefault();
    const reqPerm = tableModal.mode === 'CREATE'
      ? ['TABLE_CREATE', 'TABLE_MANAGE']
      : ['TABLE_UPDATE', 'TABLE_MANAGE'];
    if (!guardPermission(reqPerm)) return;

    if (!tableForm.tableName.trim()) return showAlert('error', 'Lỗi', 'Vui lòng nhập tên bàn!');

    setSaving(true);
    try {
      const payload = {
        tableName: tableForm.tableName.trim(),
        capacity: Number(tableForm.capacity),
        areaId: Number(tableForm.areaId),
        status: tableForm.status
      };

      if (tableModal.mode === 'CREATE') {
        await adminTableApi.create(payload);
        showAlert('success', 'Thành công', 'Đã thêm bàn mới!');
      } else {
        await adminTableApi.update(tableModal.data.id, payload);
        showAlert('success', 'Thành công', 'Đã cập nhật bàn!');
      }
      setTableModal({ isOpen: false, mode: 'CREATE', data: null });
      fetchTables(selectedAreaId);
    } catch (err) {
      handleApiError(err, 'Lỗi', 'Không thể lưu bàn!');
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (type, data) => {
    const reqPerm = type === 'AREA'
      ? ['AREA_DELETE', 'AREA_MANAGE']
      : ['TABLE_DELETE', 'TABLE_MANAGE'];
    if (!guardPermission(reqPerm)) return;
    setDeleteModal({ isOpen: true, type, data });
  };

  const confirmDelete = async () => {
    const { type, data } = deleteModal;
    const reqPerm = type === 'AREA'
      ? ['AREA_DELETE', 'AREA_MANAGE']
      : ['TABLE_DELETE', 'TABLE_MANAGE'];
    if (!guardPermission(reqPerm)) return;

    setSaving(true);
    try {
      if (type === 'AREA') {
        await adminAreaApi.delete(data.id);
        showAlert('success', 'Thành công', 'Đã xóa khu vực.');
        if (selectedAreaId === data.id) setSelectedAreaId(null);
        fetchAreas();
      } else if (type === 'TABLE') {
        await adminTableApi.delete(data.id);
        setTables((current) => current.filter((table) => table.id !== data.id));
        showAlert('success', 'Thành công', 'Đã xóa bàn.');
        fetchTables(selectedAreaId);
      }
      setDeleteModal({ isOpen: false, type: '', data: null });
    } catch (err) {
      handleApiError(err, 'Không thể xóa', 'Không thể xóa dữ liệu!');
    } finally {
      setSaving(false);
    }
  };

  const selectedAreaName = areas.find(a => a.id === selectedAreaId)?.name;

  // Chặn nếu tài khoản không có quyền xem khu vực và bàn
  if (!canAccessPage) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền xem sơ đồ khu vực và quản lý bàn (AREA_VIEW / TABLE_VIEW).
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-110px)] pb-2 overflow-hidden text-slate-100 font-sans">

      {qrTable && <TableQrDialog key={qrTable.id} table={qrTable} onClose={() => setQrTable(null)} />}
      {/* HEADER */}
      <div className="flex-shrink-0 mb-6 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/manager/dashboard')}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-400 border border-slate-800 transition cursor-pointer shrink-0"
            aria-label="Quay lại Tổng quan"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-100 flex items-center gap-2.5">
              <MapPin className="text-amber-500" /> Quản Lý Sơ Đồ Bàn & Khu Vực
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Quản lý không gian khu vực và vị trí bàn ăn.
            </p>
          </div>
        </div>

        {canCreateArea && (
          <button
            type="button"
            onClick={() => openAreaModal('CREATE')}
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2.5 rounded-xl text-sm font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20 active:scale-95 cursor-pointer"
          >
            <Plus size={18} /> <span>Thêm Khu Vực</span>
          </button>
        )}
      </div>

      {/* DÃY KHU VỰC */}
      <div className="mb-6 flex-shrink-0">
        {loadingAreas ? (
          <LoadingState tone="dark" variant="inline" message="Đang tải khu vực…" />
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2 custom-scrollbar">
            {areas.map(area => (
              <div
                key={area.id}
                onClick={() => setSelectedAreaId(area.id)}
                className={`min-w-[260px] max-w-[260px] p-4 rounded-2xl border cursor-pointer transition relative group select-none flex flex-col justify-between
                  ${selectedAreaId === area.id
                    ? 'border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                    : 'border-slate-800 bg-slate-900 hover:border-slate-700'}
                `}
              >
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`font-bold truncate ${selectedAreaId === area.id ? 'text-amber-400' : 'text-slate-200'}`}>
                        {area.name}
                      </span>
                      {area.areaCode && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-amber-400 font-bold border border-amber-500/30 shrink-0">
                          {area.areaCode}
                        </span>
                      )}
                    </div>
                    {(canUpdateArea || canDeleteArea) && (
                      <div className="hidden group-hover:flex gap-1 shrink-0">
                        {canUpdateArea && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openAreaModal('EDIT', area); }}
                            className="p-1 bg-slate-800 hover:bg-amber-500/20 text-slate-400 hover:text-amber-400 rounded-lg transition cursor-pointer"
                            title="Sửa khu vực"
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        {canDeleteArea && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); requestDelete('AREA', area); }}
                            className="p-1 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg transition cursor-pointer"
                            title="Xóa khu vực"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-1 mb-3 font-normal">
                    {area.description || 'Chưa có mô tả chi tiết.'}
                  </p>
                </div>

                <div className="w-full h-28 bg-slate-950 rounded-xl flex items-center justify-center text-slate-600 overflow-hidden border border-slate-800">
                  {area.imageUrl ? (
                    <MediaImage src={area.imageUrl} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                  ) : (
                    <ImageIcon size={28} />
                  )}
                </div>
              </div>
            ))}
            {areas.length === 0 && (
              <p className="text-slate-500 text-sm italic p-2">
                Chưa có khu vực nào.{canCreateArea ? ' Hãy bấm "Thêm Khu Vực" để bắt đầu.' : ''}
              </p>
            )}
          </div>
        )}
      </div>

      {/* LƯỚI BÀN */}
      {canViewTable ? (
        <div className="flex-1 flex flex-col min-h-0 bg-slate-900/50 border border-slate-800/80 rounded-2xl p-6 overflow-hidden backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 flex-shrink-0">
            <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <Grid size={20} className="text-amber-500" /> Bàn Thuộc Khu Vực:{' '}
              {selectedAreaName ? (
                <span className="text-amber-400 font-extrabold">{selectedAreaName}</span>
              ) : (
                <span className="text-slate-500 italic">Vui lòng chọn khu vực</span>
              )}
            </h2>
            {canCreateTable && (
              <button
                type="button"
                disabled={!selectedAreaId}
                onClick={() => openTableModal('CREATE')}
                className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 cursor-pointer"
              >
                <Plus size={18} /> <span>Thêm Bàn Mới</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
            {loadingTables ? (
              <LoadingState tone="dark" variant="cards" message="Đang tải danh sách bàn…" />
            ) : tables.length === 0 ? (
              <div className="text-center p-12 text-slate-500 border-2 border-dashed border-slate-800 rounded-2xl">
                Không có bàn nào trong khu vực này.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {tables.map(table => (
                  <div key={table.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 shadow-xl hover:border-slate-700 transition flex flex-col group relative">

                    <div className="flex justify-between items-start mb-3 gap-2">
                      <span className="font-bold text-slate-100 text-lg truncate">{table.tableName}</span>
                      <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase shrink-0 ${
                        table.status === 'EMPTY' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                        table.status === 'OCCUPIED' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                        table.status === 'PAYMENT_REQUESTED' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                        table.status === 'RESERVED' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {table.status === 'EMPTY' ? 'Trống' :
                         table.status === 'OCCUPIED' ? 'Đang Khách' :
                         table.status === 'PAYMENT_REQUESTED' ? 'Báo Tính Tiền' :
                         table.status === 'RESERVED' ? 'Đã Đặt' : 'Bảo Trì'}
                      </span>
                    </div>

                    <div className="my-3 flex justify-center"><TablePlan large /></div>
                    <div className="flex items-center gap-2 text-slate-400 text-sm mb-6 font-medium">
                      <Users size={16} className="text-slate-500" /> Sức chứa: <span className="text-slate-200">{table.capacity} ghế</span>
                    </div>

                    {canViewTable && (
                      <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-800/80">
                        <button type="button" onClick={() => setQrTable(table)} aria-label={"Mã QR " + table.tableName} className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/20"><QrCode size={14} /> QR</button>
                        {canUpdateTable && (
                          <button
                            type="button"
                            onClick={() => openTableModal('EDIT', table)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded-xl transition cursor-pointer"
                          >
                            <Edit size={14} /> <span>Sửa</span>
                          </button>
                        )}
                        {canDeleteTable && (
                          <button
                            type="button"
                            onClick={() => requestDelete('TABLE', table)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 rounded-xl transition cursor-pointer"
                          >
                            <Trash2 size={14} /> <span>Xóa</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center bg-slate-900/50 border border-slate-800/80 rounded-2xl p-6 text-center">
          <ShieldAlert size={28} className="text-rose-400 mb-2" />
          <p className="text-sm font-bold text-slate-200">{DENY_MESSAGE}</p>
          <p className="text-xs text-slate-400 mt-1">Tài khoản chưa được cấp quyền xem danh sách bàn (TABLE_VIEW).</p>
        </div>
      )}

      {/* MODAL KHU VỰC */}
      {areaModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button type="button" onClick={() => setAreaModal({ ...areaModal, isOpen: false })} className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 cursor-pointer"><X size={20} /></button>
            <h2 className="text-xl font-bold text-amber-500 mb-6 flex items-center gap-2">
              {areaModal.mode === 'CREATE' ? <Plus size={22} /> : <Edit size={22} />}
              <span>{areaModal.mode === 'CREATE' ? 'Thêm Khu Vực Mới' : 'Cập Nhật Khu Vực'}</span>
            </h2>
            <form onSubmit={submitArea} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">
                    Tên khu vực <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={areaForm.name}
                    onChange={e => setAreaForm({ ...areaForm, name: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 outline-none transition"
                    placeholder="VD: Tầng 1, Sân Vườn..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                    <Tag size={12} className="text-amber-500" /> Mã Vùng
                  </label>
                  <input
                    type="text"
                    value={areaForm.areaCode}
                    onChange={e => setAreaForm({ ...areaForm, areaCode: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3 text-sm text-amber-400 font-mono font-bold focus:border-amber-500 outline-none transition uppercase"
                    placeholder="VD: T1"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5 flex items-center gap-1.5">
                  <FileText size={14} className="text-amber-500" /> Mô tả không gian / đặc điểm
                </label>
                <textarea
                  rows="3"
                  value={areaForm.description}
                  onChange={e => setAreaForm({ ...areaForm, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 outline-none transition resize-none"
                  placeholder="VD: View hướng biển thoáng mát..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Ảnh Sơ Đồ / Không Gian</label>
                <div className="flex items-center gap-4">
                  <div className="w-24 h-24 rounded-xl border border-slate-700 bg-slate-950 overflow-hidden flex items-center justify-center shrink-0">
                    {areaImagePreview ? <MediaImage src={areaImagePreview} alt="Preview" className="w-full h-full object-cover" /> : <ImageIcon className="text-slate-600" size={32} />}
                  </div>
                  <label className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition border border-slate-700">
                    <span>Chọn Ảnh Mới</span>
                    <input type="file" accept="image/*" onChange={handleAreaImageChange} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button type="button" onClick={() => setAreaModal({ ...areaModal, isOpen: false })} className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition cursor-pointer">Hủy</button>
                <button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-6 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-amber-500/20 active:scale-95 cursor-pointer">
                  {saving ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="animate-spin" size={16} /> Đang lưu...
                    </span>
                  ) : (
                    <span>Lưu Khu Vực</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL BÀN */}
      {tableModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button type="button" onClick={() => setTableModal({ ...tableModal, isOpen: false })} className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 cursor-pointer"><X size={20} /></button>
            <h2 className="text-xl font-bold text-emerald-400 mb-6 flex items-center gap-2">
              {tableModal.mode === 'CREATE' ? <Plus size={22} /> : <Edit size={22} />}
              <span>{tableModal.mode === 'CREATE' ? 'Thêm Bàn Mới' : 'Cập Nhật Bàn'}</span>
            </h2>
            <form onSubmit={submitTable} className="space-y-4">

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Tên Bàn <span className="text-rose-500">*</span></label>
                <input type="text" required value={tableForm.tableName} onChange={e => setTableForm({ ...tableForm, tableName: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none transition" placeholder="VD: Bàn 01" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Sức chứa (Ghế)</label>
                  <input type="number" min="1" required value={tableForm.capacity} onChange={e => setTableForm({ ...tableForm, capacity: Number(e.target.value) })} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none transition" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Thuộc Khu Vực</label>
                  <select value={tableForm.areaId} onChange={e => setTableForm({ ...tableForm, areaId: Number(e.target.value) })} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none font-medium">
                    {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Trạng thái Bàn</label>
                {isSystemManagedStatus(tableForm.status) ? (
                  <div className="w-full bg-slate-950/80 border border-amber-500/30 rounded-xl py-2.5 px-4 text-sm text-amber-400 font-medium flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Lock size={14} />
                      <span>{tableForm.status === 'RESERVED' ? 'Đã Đặt Chỗ (Hệ thống tự động)' : tableForm.status === 'PAYMENT_REQUESTED' ? 'Đang Báo Tính Tiền (Hệ thống tự động)' : 'Đang Phục Vụ (Hệ thống tự động)'}</span>
                    </span>
                  </div>
                ) : (
                  <select
                    value={tableForm.status}
                    onChange={e => setTableForm({ ...tableForm, status: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none font-medium"
                  >
                    <option value="EMPTY">Hoạt động / Trống (EMPTY)</option>
                    <option value="OUT_OF_SERVICE">Bảo Trì / Khóa (OUT_OF_SERVICE)</option>
                  </select>
                )}
                {isSystemManagedStatus(tableForm.status) && (
                  <p className="text-[11px] text-slate-500 mt-1">Trạng thái này do đơn hàng/đặt bàn tự động quản lý, không thể đổi thủ công.</p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800 mt-6">
                <button type="button" onClick={() => setTableModal({ ...tableModal, isOpen: false })} className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition cursor-pointer">Hủy</button>
                <button type="submit" disabled={saving} className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold px-6 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer">
                  {saving ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="animate-spin" size={16} /> Đang lưu...
                    </span>
                  ) : (
                    <span>Lưu Bàn</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XÓA */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center text-slate-100">
            <div className="flex justify-center mb-4"><div className="p-3 bg-rose-500/10 text-rose-500 rounded-full"><Trash2 size={40} /></div></div>
            <h3 className="text-lg font-bold mb-2">Xóa dữ liệu?</h3>
            <p className="text-sm text-slate-400 mb-6">Bạn có chắc muốn xóa <b>{deleteModal.data?.name || deleteModal.data?.tableName}</b>? Hành động này không thể hoàn tác.</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setDeleteModal({ isOpen: false, type: '', data: null })} className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer">Hủy</button>
              <button type="button" onClick={confirmDelete} disabled={saving} className="flex-1 py-2.5 rounded-xl font-bold bg-rose-500 text-white hover:bg-rose-600 transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer">
                {saving ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="animate-spin" size={16} /> Xóa ngay...
                  </span>
                ) : (
                  <span>Xóa ngay</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT MODAL */}
      {alert.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[60] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl text-center text-slate-100">
            <div className="flex justify-center mb-4">
              {alert.type === 'success' ? <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-full"><CheckCircle2 size={40} /></div> : <div className="p-3 bg-rose-500/10 text-rose-400 rounded-full"><AlertCircle size={40} /></div>}
            </div>
            <h3 className="text-lg font-bold mb-2">{alert.title}</h3>
            <p className="text-sm text-slate-400 mb-6">{alert.message}</p>
            <button type="button" onClick={() => setAlert({ ...alert, isOpen: false })} className={`w-full py-2.5 font-bold rounded-xl transition active:scale-95 cursor-pointer ${alert.type === 'success' ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-slate-100'}`}>Đóng</button>
          </div>
        </div>
      )}

    </div>
  );
}
