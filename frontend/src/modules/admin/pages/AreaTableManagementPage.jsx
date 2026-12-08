import ActionNotice from '../../../components/ActionNotice';
import TablePlan from '../../../components/TablePlan';
import TableQrDialog from '../../../components/TableQrDialog';
import ImageFileField from '../../../components/ImageFileField';
import MediaImage from '../../../components/MediaImage';
import LoadingState from '../../../components/LoadingState';
import { useState, useEffect, useRef } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { adminAreaApi } from '../../../api/admin/adminAreaApi';
import { adminTableApi } from '../../../api/admin/adminTableApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { TABLE_STATUS_LABEL } from './table-activity/adminActivityUtils';
import { 
  Plus, Edit, Trash2, MapPin, Users, Image as ImageIcon, 
  X, Loader2, CheckCircle2, AlertCircle, Grid, FileText, Lock, Tag, QrCode, ChevronLeft, ChevronRight
} from 'lucide-react';

export default function AreaTableManagementPage({ managementPortal = false }) {
  const context = useOutletContext();
  const { areaId } = useParams();
  const basePath = managementPortal ? '/manager/areas-tables' : '/admin/areas-tables';
  const selectedAreaId = areaId == null ? null : Number(areaId);
  const allowed = (permission) => !managementPortal || context?.isAdmin || context?.permissions?.includes(permission);
  const checkingPermissions = managementPortal && context?.loadingProfile;
  const canViewAreas = !checkingPermissions && allowed('AREA_VIEW');
  const canViewTables = allowed('TABLE_VIEW');

  const [areas, setAreas] = useState([]);
  const [tablesByArea, setTablesByArea] = useState({});
  const tableRequests = useRef(new Map());
  
  const [loadingAreas, setLoadingAreas] = useState(true);
  const [areasError, setAreasError] = useState('');
  const [saving, setSaving] = useState(false);
  const tableResult = tablesByArea[selectedAreaId];
  const tables = tableResult?.tables ?? [];
  const loadingTables = !tableResult;

  const [areaModal, setAreaModal] = useState({ isOpen: false, mode: 'CREATE', data: null });
  const [tableModal, setTableModal] = useState({ isOpen: false, mode: 'CREATE', data: null });
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, type: '', data: null });
  const [qrTable, setQrTable] = useState(null);
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const [areaForm, setAreaForm] = useState({ name: '', areaCode: '', description: '' });
  const [areaImageFile, setAreaImageFile] = useState(null);
  const [removeAreaImage, setRemoveAreaImage] = useState(false);
  const existingAreaImage = removeAreaImage ? null : areaModal.data?.imageUrl;

  const [tableForm, setTableForm] = useState({ tableName: '', capacity: 4, areaId: '', status: 'EMPTY' });

  const showAlert = (type, title, message) => setAlert({ isOpen: true, type, title, message });

  const isSystemManagedStatus = (status) => ['OCCUPIED', 'PAYMENT_REQUESTED', 'RESERVED'].includes(status);

  const fetchAreas = async () => {
    try {
      const res = await adminAreaApi.getAll();
      const areaData = res?.data?.data || res?.data || res || [];
      setAreas(Array.isArray(areaData) ? areaData : []);
      setAreasError('');
    } catch (err) {
      setAreasError(getApiErrorMessage(err, 'Không thể tải danh sách khu vực.'));
    } finally {
      setLoadingAreas(false);
    }
  };

  const fetchTables = async (areaId) => {
    const request = Symbol();
    tableRequests.current.set(areaId, request);
    let result;
    try {
      const res = await adminTableApi.getByArea(areaId);
      const tableData = res?.data?.data || res?.data || res || [];
      result = { tables: Array.isArray(tableData) ? tableData : [] };
    } catch (err) {
      result = { error: getApiErrorMessage(err, 'Không thể tải danh sách bàn.') };
    }
    if (tableRequests.current.get(areaId) === request) {
      setTablesByArea((current) => ({ ...current, [areaId]: result }));
    }
  };

  const selectedArea = areas.find((area) => Number(area.id) === selectedAreaId);
  useEffect(() => { if (canViewAreas) void fetchAreas(); }, [canViewAreas]);
  useEffect(() => {
    if (selectedArea && canViewTables) void fetchTables(selectedAreaId);
  }, [selectedArea, selectedAreaId, canViewTables]);

  const openAreaModal = (mode, data = null) => {
    setAreaModal({ isOpen: true, mode, data });
    setAreaImageFile(null);
    setRemoveAreaImage(false);
    if (mode === 'EDIT' && data) {
      setAreaForm({ 
        name: data.name || '', 
        areaCode: data.areaCode || '',
        description: data.description || '' 
      });
    } else {
      setAreaForm({ name: '', areaCode: '', description: '' });
    }
  };

  const submitArea = async (e) => {
    e.preventDefault();
    if (saving || !allowed(areaModal.mode === 'CREATE' ? 'AREA_CREATE' : 'AREA_UPDATE')) return;
    if (!areaForm.name.trim()) return showAlert('error', 'Lỗi', 'Vui lòng nhập tên khu vực');
    
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', areaForm.name.trim());
      if (areaForm.areaCode) formData.append('areaCode', areaForm.areaCode.trim().toUpperCase());
      formData.append('description', areaForm.description ? areaForm.description.trim() : '');
      if (areaImageFile) {
        formData.append('image', areaImageFile);
      } else if (removeAreaImage && areaModal.data?.imageUrl) {
        formData.append('removeImage', 'true');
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
      showAlert('error', 'Lỗi', getApiErrorMessage(err, 'Không thể lưu khu vực.'));
    } finally {
      setSaving(false);
    }
  };

  const openTableModal = (mode, data = null) => {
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
    if (saving || !allowed(tableModal.mode === 'CREATE' ? 'TABLE_CREATE' : 'TABLE_UPDATE')) return;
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
      showAlert('error', 'Lỗi', getApiErrorMessage(err, 'Không thể lưu bàn.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    const { type, data } = deleteModal;
    if (saving || !allowed(type === 'AREA' ? 'AREA_DELETE' : 'TABLE_DELETE')) return;
    setSaving(true);
    try {
      if (type === 'AREA') {
        await adminAreaApi.delete(data.id);
        showAlert('success', 'Thành công', 'Đã xóa khu vực.');
        setAreas((current) => current.filter((area) => area.id !== data.id));
        fetchAreas();
      } else if (type === 'TABLE') {
        await adminTableApi.delete(data.id);
        setTablesByArea((current) => ({
          ...current,
          [selectedAreaId]: { tables: (current[selectedAreaId]?.tables ?? []).filter((table) => table.id !== data.id) },
        }));
        showAlert('success', 'Thành công', 'Đã xóa bàn.');
        fetchTables(selectedAreaId);
      }
      setDeleteModal({ isOpen: false, type: '', data: null });
    } catch (err) {
      showAlert('error', 'Không thể xóa', getApiErrorMessage(err, 'Không thể xóa dữ liệu.'));
    } finally {
      setSaving(false);
    }
  };

  const selectedAreaName = selectedArea && (selectedArea.name?.trim() || `Khu vực #${selectedArea.id}`);
  if (checkingPermissions || (canViewAreas && loadingAreas)) {
    return <LoadingState tone="dark" variant="cards" message="Đang tải khu vực…" />;
  }
  if (!canViewAreas) {
    return <p role="alert" className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-300">Tài khoản chưa được cấp quyền xem khu vực.</p>;
  }

  return (
    <div className="min-w-0 space-y-6 pb-4 font-sans text-slate-100">
      
      {qrTable && <TableQrDialog key={qrTable.id} table={qrTable} onClose={() => setQrTable(null)} />}
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          {areaId != null && (
            <Link to={basePath} className="mb-3 inline-grid size-10 place-items-center rounded-xl border border-slate-700 text-slate-200 hover:border-amber-500 hover:text-amber-300" aria-label="Về danh sách khu vực">
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
          )}
          <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-100">
            <MapPin className="shrink-0 text-amber-500" aria-hidden="true" /> {areaId == null ? 'Quản lý khu vực' : selectedAreaName || 'Danh sách bàn'}
          </h1>
          {selectedArea?.description && <p className="mt-1 text-sm text-slate-400">{selectedArea.description}</p>}
        </div>
        {areaId == null && allowed('AREA_CREATE') && (
          <button type="button" onClick={() => openAreaModal('CREATE')}
            className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 transition hover:bg-amber-400">
            <Plus size={18} aria-hidden="true" /> Thêm khu vực
          </button>
        )}
      </div>

      {areasError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-slate-900 p-4 text-sm text-amber-200">{areasError} <button type="button" className="ml-2 underline" onClick={fetchAreas}>Thử lại</button></p>}
      {areaId == null && (
        <section aria-label="Danh sách khu vực" className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {areas.map(area => {
              const areaName = area.name?.trim() || `Khu vực #${area.id}`;
              return (
                <article key={area.id} className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 transition-colors hover:border-amber-500/55 focus-within:border-amber-400">
                  <Link to={`${basePath}/${area.id}`} className="block h-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-400">
                    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-slate-950 text-slate-500">
                      {area.imageUrl ? <MediaImage src={area.imageUrl} alt="" deliveryWidth={640} className="h-full w-full object-cover transition duration-300 motion-safe:group-hover:scale-105" />
                        : <ImageIcon size={34} aria-hidden="true" />}
                    </div>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="min-w-0 break-words font-bold text-slate-100">{areaName}</h2>
                        <ChevronRight className="shrink-0 text-amber-300" size={18} aria-hidden="true" />
                      </div>
                      {area.areaCode && <span className="text-xs font-semibold text-amber-300">{area.areaCode}</span>}
                      {area.description && <p className="mt-1 line-clamp-2 text-sm text-slate-400">{area.description}</p>}
                    </div>
                  </Link>
                  <div className="absolute right-3 top-3 flex gap-1">
                    {allowed('AREA_UPDATE') && <button type="button" aria-label={`Sửa khu vực ${areaName}`} title="Sửa khu vực"
                      onClick={() => openAreaModal('EDIT', area)}
                      className="grid size-10 place-items-center rounded-lg border border-slate-600 bg-slate-950/90 text-slate-100 hover:text-amber-300"><Edit size={16} aria-hidden="true" /></button>}
                    {allowed('AREA_DELETE') && <button type="button" aria-label={`Xóa khu vực ${areaName}`} title="Xóa khu vực"
                      onClick={() => setDeleteModal({ isOpen: true, type: 'AREA', data: area })}
                      className="grid size-10 place-items-center rounded-lg border border-slate-600 bg-slate-950/90 text-slate-100 hover:text-rose-300"><Trash2 size={16} aria-hidden="true" /></button>}
                  </div>
                </article>
              );
            })}
            {areas.length === 0 && !areasError && <p className="col-span-full rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">Chưa có khu vực nào.</p>}
        </section>
      )}

      {areaId != null && !selectedArea && !areasError && <p role="alert" className="text-slate-400">Không tìm thấy khu vực này.</p>}
      {selectedArea && !canViewTables && <p role="alert" className="text-slate-400">Tài khoản chưa được cấp quyền xem danh sách bàn.</p>}
      {selectedArea && canViewTables && (
      <section aria-labelledby="admin-area-tables-title" className="min-w-0 rounded-2xl border border-slate-800/80 bg-slate-900/50 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="admin-area-tables-title" className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-200">
            <Grid size={20} className="text-amber-500" aria-hidden="true" /> Danh sách bàn
          </h2>
          {allowed('TABLE_CREATE') && <button type="button"
            onClick={() => openTableModal('CREATE')}
            className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-xl font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 cursor-pointer"
          >
            <Plus size={18} /> <span>Thêm Bàn Mới</span>
          </button>}
        </div>

        {tables.length > 0 && !loadingTables && (
          <ul aria-label="Chú thích trạng thái bàn" className="mb-4 flex flex-wrap gap-2">
            {Object.values(TABLE_STATUS_LABEL).map(status => (
              <li key={status.shortText} className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-2.5 py-1 text-xs text-slate-200">
                <span aria-hidden="true" className={`size-2 rounded-full ${status.dot}`} /> {status.shortText}
              </li>
            ))}
          </ul>
        )}

        <div>
          {loadingTables ? (
             <LoadingState tone="dark" variant="cards" message="Đang tải danh sách bàn…" />
          ) : tableResult.error ? (
             <p role="alert" className="text-sm text-amber-200">{tableResult.error} <button type="button" className="ml-2 underline" onClick={() => fetchTables(selectedAreaId)}>Thử lại</button></p>
          ) : tables.length === 0 ? (
             <div className="text-center p-12 text-slate-500 border-2 border-dashed border-slate-800 rounded-2xl">
               Không có bàn nào trong khu vực này.
             </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-4">
              {tables.map(table => {
                const tableName = table.tableName?.trim() || `Bàn #${table.id}`;
                const status = TABLE_STATUS_LABEL[table.status];
                return (
                  <div key={table.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 shadow-xl hover:border-slate-700 transition flex flex-col group relative">

                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words text-lg font-bold text-slate-100">{tableName}</span>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${status?.badge ?? 'border-slate-600 bg-slate-800 text-slate-300'}`}>
                        {status?.shortText ?? 'Chưa rõ trạng thái'}
                      </span>
                    </div>

                    <div className="my-3 flex justify-center"><TablePlan large /></div>
                    <div className="flex items-center gap-2 text-slate-400 text-sm mb-6 font-medium">
                      <Users size={16} className="text-slate-500" /> Sức chứa: <span className="text-slate-200">{table.capacity} ghế</span>
                    </div>

                    <div className="mt-auto flex flex-nowrap justify-end gap-1.5 border-t border-slate-800/80 pt-3">
                      <button type="button" onClick={() => setQrTable(table)} aria-label={"Mã QR " + tableName}
                        className="inline-flex min-h-9 min-w-0 max-w-24 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-sky-500/10 px-1 text-xs font-bold text-sky-300 hover:bg-sky-500/20">
                        <QrCode size={14} aria-hidden="true" className="shrink-0" /> QR
                      </button>
                      {allowed('TABLE_UPDATE') && <button type="button" aria-label={`Sửa ${tableName}`}
                        onClick={() => openTableModal('EDIT', table)} 
                        className="inline-flex min-h-9 min-w-0 max-w-24 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-amber-500/10 px-1 text-xs font-bold text-amber-400 transition hover:bg-amber-500/20"
                      >
                        <Edit size={14} aria-hidden="true" className="shrink-0" /> Sửa
                      </button>}
                      {allowed('TABLE_DELETE') && <button type="button" aria-label={`Xóa ${tableName}`}
                        onClick={() => setDeleteModal({ isOpen: true, type: 'TABLE', data: table })} 
                        className="inline-flex min-h-9 min-w-0 max-w-24 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-rose-500/10 px-1 text-xs font-bold text-rose-400 transition hover:bg-rose-500/20"
                      >
                        <Trash2 size={14} aria-hidden="true" className="shrink-0" /> Xóa
                      </button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      )}

      {/* MODAL KHU VỰC */}
      {areaModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl relative text-slate-100">
            <button onClick={() => setAreaModal({ ...areaModal, isOpen: false })} className="absolute top-5 right-5 text-slate-500 hover:text-slate-300"><X size={20} /></button>
            <h2 className="text-xl font-bold text-amber-500 mb-6 flex items-center gap-2">
              {areaModal.mode === 'CREATE' ? <Plus size={22} /> : <Edit size={22} />} 
              <span>{areaModal.mode === 'CREATE' ? 'Thêm Khu Vực Mới' : 'Cập Nhật Khu Vực'}</span>
            </h2>
            <form onSubmit={submitArea} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="admin-area-name" className="block text-xs font-bold text-slate-400 uppercase mb-1.5">
                    Tên khu vực <span className="text-rose-500">*</span>
                  </label>
                  <input 
                    id="admin-area-name"
                    type="text" 
                    required 
                    value={areaForm.name} 
                    onChange={e => setAreaForm({...areaForm, name: e.target.value})} 
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 outline-none transition" 
                    placeholder="VD: Tầng 1, Sân Vườn..." 
                  />
                </div>
                <div>
                  <label htmlFor="admin-area-code" className="text-xs font-bold text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                    <Tag size={12} className="text-amber-500" /> Mã Vùng
                  </label>
                  <input 
                    id="admin-area-code"
                    type="text" 
                    value={areaForm.areaCode} 
                    onChange={e => setAreaForm({...areaForm, areaCode: e.target.value.toUpperCase()})} 
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-3 text-sm text-amber-400 font-mono font-bold focus:border-amber-500 outline-none transition uppercase" 
                    placeholder="VD: T1" 
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-area-description" className="text-xs font-bold text-slate-400 uppercase mb-1.5 flex items-center gap-1.5">
                  <FileText size={14} className="text-amber-500" /> Mô tả không gian / đặc điểm
                </label>
                <textarea 
                  id="admin-area-description"
                  rows="3"
                  value={areaForm.description} 
                  onChange={e => setAreaForm({...areaForm, description: e.target.value})} 
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 outline-none transition resize-none" 
                  placeholder="VD: View hướng biển thoáng mát..." 
                />
              </div>

              <div className="relative w-full max-w-40 text-slate-300">
                <ImageFileField file={areaImageFile} existingUrl={existingAreaImage} onChange={setAreaImageFile}
                  disabled={saving} label="ảnh khu vực" className="aspect-[4/3]" />
                {(areaImageFile || existingAreaImage) && (
                  <button type="button" aria-label="Xóa ảnh khu vực" title="Xóa ảnh khu vực" disabled={saving}
                    onClick={() => { setAreaImageFile(null); setRemoveAreaImage(true); }}
                    className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-slate-950/90 text-white hover:bg-rose-700 disabled:opacity-50">
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button type="button" onClick={() => setAreaModal({ ...areaModal, isOpen: false })} className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition">Hủy</button>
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
            <button onClick={() => setTableModal({ ...tableModal, isOpen: false })} className="absolute top-5 right-5 text-slate-500 hover:text-slate-300"><X size={20} /></button>
            <h2 className="text-xl font-bold text-emerald-400 mb-6 flex items-center gap-2">
              {tableModal.mode === 'CREATE' ? <Plus size={22} /> : <Edit size={22} />} 
              <span>{tableModal.mode === 'CREATE' ? 'Thêm Bàn Mới' : 'Cập Nhật Bàn'}</span>
            </h2>
            <form onSubmit={submitTable} className="space-y-4">
              
              <div>
                <label htmlFor="admin-table-name" className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Tên bàn <span className="text-rose-500">*</span></label>
                <input id="admin-table-name" type="text" required value={tableForm.tableName} onChange={e => setTableForm({...tableForm, tableName: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none transition" placeholder="VD: Bàn 01" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-table-capacity" className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Sức chứa (ghế)</label>
                  <input id="admin-table-capacity" type="number" min="1" required value={tableForm.capacity} onChange={e => setTableForm({...tableForm, capacity: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none transition" />
                </div>
                <div>
                  <label htmlFor="admin-table-area" className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Thuộc khu vực</label>
                  <select id="admin-table-area" value={tableForm.areaId} onChange={e => setTableForm({...tableForm, areaId: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-emerald-500 outline-none font-medium">
                    {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="admin-table-status" className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Trạng thái bàn</label>
                {isSystemManagedStatus(tableForm.status) ? (
                  <output id="admin-table-status" className="w-full bg-slate-950/80 border border-amber-500/30 rounded-xl py-2.5 px-4 text-sm text-amber-400 font-medium flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Lock size={14} /> 
                      <span>{tableForm.status === 'RESERVED' ? 'Đã Đặt Chỗ (Hệ thống tự động)' : tableForm.status === 'PAYMENT_REQUESTED' ? 'Đang Báo Tính Tiền (Hệ thống tự động)' : 'Đang Phục Vụ (Hệ thống tự động)'}</span>
                    </span>
                  </output>
                ) : (
                  <select 
                    id="admin-table-status"
                    value={tableForm.status} 
                    onChange={e => setTableForm({...tableForm, status: e.target.value})} 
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
                <button type="button" onClick={() => setTableModal({ ...tableModal, isOpen: false })} className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition">Hủy</button>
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
              <button onClick={() => setDeleteModal({ isOpen: false, type: '', data: null })} className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition">Hủy</button>
              <button onClick={confirmDelete} disabled={saving} className="flex-1 py-2.5 rounded-xl font-bold bg-rose-500 text-white hover:bg-rose-600 transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer">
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
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}

    </div>
  );
}
