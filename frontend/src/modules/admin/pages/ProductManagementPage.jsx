import ActionNotice from '../../../components/ActionNotice';
import { formatVND as formatMoneyVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import ProductStockControl from '../components/ProductStockControl';
import { newProductSizeRowKey, productSizeError } from '../components/productSizeForm';
import { useProductStockRefresh } from '../components/useProductStockRefresh';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../components/imageDelivery';
import React, { useState, useEffect } from 'react';
import { adminProductApi, adminToppingApi } from '../../../api/admin/adminProductApi';
import { adminCategoryApi } from '../../../api/admin/adminCategoryApi';
import { ChevronLeft,
  Coffee,
  Plus,
  Edit,
  Trash2,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Camera,
  Image as ImageIcon,
  Tag,
  Layers,
  ArchiveRestore,
  Clock,
  ArchiveX,
  Eye,
  AlertTriangle,
  Sparkles,
  Check,
  Power,
} from 'lucide-react';

const DEFAULT_IMAGE =
  LOCAL_IMAGE;
const DEFAULT_TOPPING_IMAGE =
  LOCAL_IMAGE;

const ProductManagementPage = () => {
  const ask = useActionDialog();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [toppings, setToppings] = useState([]);
  const [trashToppings, setTrashToppings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [viewMode, setViewMode] = useState('ACTIVE');

  // Modal Product Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('CREATE');
  const [saving, setSaving] = useState(false);

  // Modal Category State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryFormMode, setCategoryFormMode] = useState('LIST');
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryFormData, setCategoryFormData] = useState({
    name: '',
    description: '',
  });
  const [categoryImageFile, setCategoryImageFile] = useState(null);
  const [categoryImagePreview, setCategoryImagePreview] = useState('');

  // Modal Topping Management State (CRUD Topping)
  const [isToppingModalOpen, setIsToppingModalOpen] = useState(false);
  const [toppingTab, setToppingTab] = useState('ACTIVE'); // ACTIVE | TRASH
  const [toppingFormMode, setToppingFormMode] = useState('LIST'); // LIST | CREATE | EDIT
  const [editingTopping, setEditingTopping] = useState(null);
  const [toppingFormData, setToppingFormData] = useState({
    name: '',
    price: 5000,
    isAvailable: true,
    isVisible: true,
  });
  const [toppingImageFile, setToppingImageFile] = useState(null);
  const [toppingImagePreview, setToppingImagePreview] = useState('');

  // Modal Quick Assign/Remove Toppings on Product Row
  const [toppingAssignProduct, setToppingAssignProduct] = useState(null);
  const [isAddingToppingToProduct, setIsAddingToppingToProduct] =
    useState(false);
  const [toppingAssignSearch, setToppingAssignSearch] = useState('');
  const [updatingProductToppings, setUpdatingProductToppings] = useState(false);

  // Form Data Sản phẩm
  const [formData, setFormData] = useState({
    id: null,
    name: '',
    description: '',
    price: 0,
    stockQuantity: 0,
    categoryId: '',
    toppingIds: [],
    isAvailable: true,
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [hasSizes, setHasSizes] = useState(false);
  const [sizes, setSizes] = useState([]);

  // Delete Modals State
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isHardDeleteOpen, setIsHardDeleteOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState(null);
  const [alert, setAlert] = useState({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
  });

  const showAlert = (type, title, message) =>
    setAlert({ isOpen: true, type, title, message });

  const parseErrorMessage = (err, defaultMsg = 'Đã có lỗi xảy ra!') => {
    return (
      err.response?.data?.error ||
      err.response?.data?.message ||
      defaultMsg
    );
  };

  useProductStockRefresh(viewMode === 'ACTIVE', products, setProducts);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, topRes, trashTopRes] = await Promise.all([
        viewMode === 'ACTIVE'
          ? adminProductApi.getAll()
          : adminProductApi.getTrash(),
        adminCategoryApi.getAll(),
        adminToppingApi.getAll(),
        adminToppingApi.getTrash(),
      ]);
      const pList = prodRes?.data?.data || prodRes?.data || prodRes || [];
      const cList = catRes?.data?.data || catRes?.data || catRes || [];
      const tList = topRes?.data?.data || topRes?.data || topRes || [];
      const ttList =
        trashTopRes?.data?.data || trashTopRes?.data || trashTopRes || [];

      const normalizedProducts = Array.isArray(pList) ? pList : [];
      setProducts(normalizedProducts);
      setCategories(Array.isArray(cList) ? cList : []);
      setToppings(Array.isArray(tList) ? tList : []);
      setTrashToppings(Array.isArray(ttList) ? ttList : []);

      // Đồng bộ lại sản phẩm đang mở popup quản lý topping (nếu có)
      if (toppingAssignProduct) {
        const refreshed = normalizedProducts.find(
          (p) => p.id === toppingAssignProduct.id
        );
        if (refreshed) {
          setToppingAssignProduct(refreshed);
        }
      }
    } catch (error) {
      showAlert(
        'error',
        'Lỗi tải dữ liệu',
        parseErrorMessage(error, 'Không thể kết nối đến máy chủ!')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [viewMode]);

  // ==========================================
  // HANDLERS FORM SẢN PHẨM
  // ==========================================
  const handleOpenCreate = () => {
    setFormMode('CREATE');
    setFormData({
      id: null,
      name: '',
      description: '',
      price: 0,
      stockQuantity: 0,
      categoryId: categories[0]?.id || '',
      toppingIds: [],
      isAvailable: true,
    });
    setImageFile(null);
    setImagePreview('');
    setHasSizes(false);
    setSizes([
      {
        rowKey: newProductSizeRowKey(),
        sizeName: 'Size M',
        price: 0,
        isAvailable: true,
        imageFile: null,
        imagePreview: '',
      },
    ]);
    setIsFormOpen(true);
  };

  const handleOpenView = (prod) => {
    setFormMode('VIEW');
    setFormData({
      id: prod.id,
      name: prod.name || '',
      description: prod.description || '',
      price: prod.price || 0,
      stockQuantity: prod.stockQuantity ?? 0,
      isAvailable: prod.isAvailable ?? true,
      categoryId: prod.categories?.[0]?.id || categories[0]?.id || '',
      toppingIds: Array.isArray(prod.toppings)
        ? prod.toppings.map((t) => t.id)
        : [],
    });
    setImageFile(null);
    setImagePreview(prod.imageUrl || DEFAULT_IMAGE);

    if (prod.sizes && prod.sizes.length > 0) {
      setHasSizes(true);
      setSizes(
        prod.sizes.map((s) => ({
          id: s.id,
          sizeName: s.sizeName || '',
          price: s.price || 0,
          isAvailable: s.isAvailable ?? true,
          imageFile: null,
          imagePreview: s.imageUrl || '',
        }))
      );
    } else {
      setHasSizes(false);
      setSizes([
        {
          rowKey: newProductSizeRowKey(),
          sizeName: 'Size M',
          price: 0,
          isAvailable: true,
          imageFile: null,
          imagePreview: '',
        },
      ]);
    }
    setIsFormOpen(true);
  };

  const handleOpenEdit = (prod) => {
    handleOpenView(prod);
    setFormMode('EDIT');
  };

  const handleSwitchToEdit = (e) => {
    if (e) e.preventDefault();
    setFormMode('EDIT');
    showAlert(
      'success',
      'Chế độ chỉnh sửa',
      'Bạn hiện có thể thay đổi thông tin sản phẩm.'
    );
  };

  const toggleFormTopping = (toppingId) => {
    if (formMode === 'VIEW') return;
    setFormData((prev) => {
      const exists = prev.toppingIds.includes(toppingId);
      return {
        ...prev,
        toppingIds: exists
          ? prev.toppingIds.filter((id) => id !== toppingId)
          : [...prev.toppingIds, toppingId],
      };
    });
  };

  const handleImageChange = (e) => {
    if (formMode === 'VIEW') return;
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        return showAlert(
          'error',
          'Lỗi chọn ảnh',
          'Kích thước ảnh không được vượt quá 5MB!'
        );
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      showAlert(
        'success',
        'Đã chọn ảnh',
        'Ảnh mới đã được chọn, bấm Lưu để cập nhật.'
      );
    }
  };

  // Quản lý Size & Ảnh Size
  const addSizeRow = () =>
    setSizes([
      ...sizes,
      {
        rowKey: newProductSizeRowKey(),
        sizeName: '',
        price: 0,
        isAvailable: true,
        imageFile: null,
        imagePreview: '',
      },
    ]);
  const removeSizeRow = (index) =>
    setSizes(sizes.filter((_, i) => i !== index));
  const updateSize = (index, field, value) => {
    const newSizes = [...sizes];
    newSizes[index][field] = value;
    setSizes(newSizes);
  };

  const handleSizeImageChange = (index, e) => {
    if (formMode === 'VIEW') return;
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        return showAlert('error', 'Lỗi chọn ảnh', 'Ảnh size tối đa 5MB!');
      }
      const newSizes = [...sizes];
      newSizes[index].imageFile = file;
      newSizes[index].imagePreview = URL.createObjectURL(file);
      setSizes(newSizes);
    }
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (formMode === 'VIEW') return;

    if (!formData.name.trim())
      return showAlert(
        'error',
        'Lỗi nhập liệu',
        'Tên sản phẩm không được để trống!'
      );
    if (!formData.categoryId)
      return showAlert(
        'error',
        'Lỗi nhập liệu',
        'Vui lòng chọn danh mục cho sản phẩm!'
      );

    if (hasSizes) {
      const sizeError = productSizeError(sizes);
      if (sizeError) return showAlert('error', 'Kích cỡ chưa hợp lệ', sizeError);
    } else {
      if (Number(formData.price) <= 0)
        return showAlert(
          'error',
          'Lỗi nhập liệu',
          'Giá sản phẩm phải lớn hơn 0!'
        );
    }

    setSaving(true);
    try {
      const basePrice = hasSizes
        ? Number(sizes[0]?.price || 0)
        : Number(formData.price);

      const productPayload = {
        name: formData.name.trim(),
        categoryIds: [Number(formData.categoryId)],
        toppingIds: formData.toppingIds || [],
        description: formData.description || '',
        price: basePrice,
        stockQuantity: formMode === 'CREATE' ? Number(formData.stockQuantity || 0) : undefined,
        isAvailable: Boolean(formData.isAvailable),
        sizes: hasSizes
          ? sizes.map((s) => ({
              id: s.id || null,
              sizeName: s.sizeName.trim(),
              price: Number(s.price),
              isAvailable: s.isAvailable ?? true,
              imageUrl: s.imageFile ? null : s.imagePreview || null,
            }))
          : [],
      };

      const sizeImageFiles = hasSizes
        ? sizes.map((s) => s.imageFile || null)
        : [];

      if (formMode === 'CREATE') {
        await adminProductApi.create(productPayload, imageFile, sizeImageFiles);
        showAlert('success', 'Thành công', 'Đã thêm sản phẩm mới!');
      } else {
        await adminProductApi.update(
          formData.id,
          productPayload,
          imageFile,
          sizeImageFiles
        );
        showAlert('success', 'Thành công', 'Đã cập nhật thông tin sản phẩm!');
      }
      setIsFormOpen(false);
      fetchData();
    } catch (err) {
      const backendError = parseErrorMessage(
        err,
        'Lỗi dữ liệu không hợp lệ (400)!'
      );
      showAlert('error', 'Thao tác thất bại', backendError);
    } finally {
      setSaving(false);
    }
  };

  // Soft Delete
  const confirmDelete = async () => {
    if (!productToDelete) return;
    setSaving(true);
    try {
      await adminProductApi.softDelete(productToDelete.id);
      showAlert(
        'success',
        'Đã xóa',
        `Sản phẩm "${productToDelete.name}" đã được chuyển vào thùng rác.`
      );
      setIsDeleteOpen(false);
      fetchData();
    } catch (err) {
      showAlert('error', 'Xóa thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Hard Delete
  const confirmHardDelete = async () => {
    if (!productToDelete) return;
    setSaving(true);
    try {
      await adminProductApi.hardDelete(productToDelete.id);
      showAlert(
        'success',
        'Đã xóa vĩnh viễn',
        `Sản phẩm "${productToDelete.name}" đã bị xóa hoàn toàn khỏi hệ thống.`
      );
      setIsHardDeleteOpen(false);
      fetchData();
    } catch (err) {
      showAlert('error', 'Xóa vĩnh viễn thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (id) => {
    setSaving(true);
    try {
      await adminProductApi.restore(id);
      showAlert(
        'success',
        'Khôi phục thành công',
        'Sản phẩm đã xuất hiện trở lại trên Menu!'
      );
      fetchData();
    } catch (err) {
      showAlert('error', 'Khôi phục thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // HANDLERS XEM / BỎ / THÊM TOPPING TRÊN TỪNG SẢN PHẨM
  // ==========================================
  const handleOpenProductToppingModal = (prod) => {
    setToppingAssignProduct(prod);
    setIsAddingToppingToProduct(false);
    setToppingAssignSearch('');
  };

  const handleRemoveToppingFromProduct = async (toppingId) => {
    if (!toppingAssignProduct || updatingProductToppings) return;
    const currentToppings = Array.isArray(toppingAssignProduct.toppings)
      ? toppingAssignProduct.toppings
      : [];
    const nextIds = currentToppings
      .filter((t) => t.id !== toppingId)
      .map((t) => t.id);

    setUpdatingProductToppings(true);
    try {
      const res = await adminProductApi.updateToppings(
        toppingAssignProduct.id,
        nextIds
      );
      const updatedProd = res?.data?.data || res?.data || res;
      if (updatedProd?.id) {
        setToppingAssignProduct(updatedProd);
        setProducts((prev) =>
          prev.map((p) => (p.id === updatedProd.id ? updatedProd : p))
        );
      } else {
        await fetchData();
      }
    } catch (err) {
      showAlert(
        'error',
        'Không thể gỡ topping',
        parseErrorMessage(err, 'Lỗi cập nhật topping cho sản phẩm!')
      );
    } finally {
      setUpdatingProductToppings(false);
    }
  };

  const handleAddToppingToProduct = async (toppingId) => {
    if (!toppingAssignProduct || updatingProductToppings) return;
    const currentToppings = Array.isArray(toppingAssignProduct.toppings)
      ? toppingAssignProduct.toppings
      : [];
    if (currentToppings.some((t) => t.id === toppingId)) return;

    const nextIds = [...currentToppings.map((t) => t.id), toppingId];

    setUpdatingProductToppings(true);
    try {
      const res = await adminProductApi.updateToppings(
        toppingAssignProduct.id,
        nextIds
      );
      const updatedProd = res?.data?.data || res?.data || res;
      if (updatedProd?.id) {
        setToppingAssignProduct(updatedProd);
        setProducts((prev) =>
          prev.map((p) => (p.id === updatedProd.id ? updatedProd : p))
        );
      } else {
        await fetchData();
      }
    } catch (err) {
      showAlert(
        'error',
        'Không thể thêm topping',
        parseErrorMessage(err, 'Lỗi gán topping vào sản phẩm!')
      );
    } finally {
      setUpdatingProductToppings(false);
    }
  };

  // ==========================================
  // HANDLERS QUẢN LÝ TOPPING (THÊM / SỬA / XÓA)
  // ==========================================
  const handleOpenToppingModal = () => {
    setToppingTab('ACTIVE');
    setToppingFormMode('LIST');
    setIsToppingModalOpen(true);
  };

  const handleOpenCreateTopping = () => {
    setEditingTopping(null);
    setToppingFormData({
      name: '',
      price: 5000,
      isAvailable: true,
      isVisible: true,
    });
    setToppingImageFile(null);
    setToppingImagePreview('');
    setToppingFormMode('CREATE');
  };

  const handleOpenEditTopping = (top) => {
    setEditingTopping(top);
    setToppingFormData({
      name: top.name || '',
      price: top.price ?? 0,
      isAvailable: top.isAvailable ?? true,
      isVisible: top.isVisible ?? true,
    });
    setToppingImageFile(null);
    setToppingImagePreview(top.imageUrl || '');
    setToppingFormMode('EDIT');
  };

  const handleToppingImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        return showAlert(
          'error',
          'Lỗi chọn ảnh',
          'Kích thước ảnh topping tối đa 5MB!'
        );
      }
      setToppingImageFile(file);
      setToppingImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmitToppingForm = async (e) => {
    e.preventDefault();
    if (!toppingFormData.name.trim()) {
      return showAlert(
        'error',
        'Lỗi nhập liệu',
        'Tên topping không được để trống!'
      );
    }
    if (Number(toppingFormData.price) < 0) {
      return showAlert(
        'error',
        'Lỗi nhập liệu',
        'Giá topping không được là số âm!'
      );
    }

    setSaving(true);
    try {
      const payload = {
        name: toppingFormData.name.trim(),
        price: Number(toppingFormData.price || 0),
        imageUrl: toppingImagePreview || '',
        isAvailable: Boolean(toppingFormData.isAvailable),
        isVisible: Boolean(toppingFormData.isVisible),
      };

      if (toppingFormMode === 'CREATE') {
        await adminToppingApi.create(payload, toppingImageFile);
        showAlert('success', 'Thành công', 'Đã thêm topping mới!');
      } else {
        await adminToppingApi.update(
          editingTopping.id,
          payload,
          toppingImageFile
        );
        showAlert('success', 'Thành công', 'Đã cập nhật topping!');
      }
      setToppingFormMode('LIST');
      await fetchData();
    } catch (err) {
      showAlert('error', 'Thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleToppingAvailability = async (id) => {
    setSaving(true);
    try {
      await adminToppingApi.toggleAvailability(id);
      await fetchData();
    } catch (err) {
      showAlert('error', 'Thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDeleteTopping = async (top) => {
    if (!(await ask({
      title: 'Chuyển topping vào thùng rác',
      message: `Topping "${top.name}" sẽ được gỡ khỏi các sản phẩm đang sử dụng.`,
      confirmLabel: 'Chuyển vào thùng rác', danger: true,
    }))) return;
    setSaving(true);
    try {
      await adminToppingApi.softDelete(top.id);
      showAlert(
        'success',
        'Đã xóa',
        `Topping "${top.name}" đã được chuyển vào thùng rác!`
      );
      await fetchData();
    } catch (err) {
      showAlert('error', 'Không thể xóa', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreTopping = async (id) => {
    setSaving(true);
    try {
      await adminToppingApi.restore(id);
      showAlert('success', 'Khôi phục thành công', 'Topping đã hoạt động lại!');
      await fetchData();
    } catch (err) {
      showAlert('error', 'Khôi phục thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleHardDeleteTopping = async (top) => {
    if (!(await ask({
      title: 'Xóa vĩnh viễn topping',
      message: `Xác nhận xóa vĩnh viễn topping "${top.name}"?`,
      confirmLabel: 'Xóa vĩnh viễn', danger: true,
    }))) return;
    setSaving(true);
    try {
      await adminToppingApi.hardDelete(top.id);
      showAlert(
        'success',
        'Đã xóa vĩnh viễn',
        `Topping "${top.name}" đã bị xóa hoàn toàn!`
      );
      await fetchData();
    } catch (err) {
      showAlert('error', 'Không thể xóa vĩnh viễn', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // CATEGORY HANDLERS
  // ==========================================
  const handleOpenCategoryModal = () => {
    setCategoryFormMode('LIST');
    setIsCategoryModalOpen(true);
  };

  const handleOpenCreateCategory = () => {
    setEditingCategory(null);
    setCategoryFormData({ name: '', description: '' });
    setCategoryImageFile(null);
    setCategoryImagePreview('');
    setCategoryFormMode('CREATE');
  };

  const handleOpenEditCategory = (cat) => {
    setEditingCategory(cat);
    setCategoryFormData({
      name: cat.name || '',
      description: cat.description || '',
    });
    setCategoryImageFile(null);
    setCategoryImagePreview(cat.imageUrl || '');
    setCategoryFormMode('EDIT');
  };

  const handleCategoryImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        return showAlert(
          'error',
          'Lỗi chọn ảnh',
          'Kích thước ảnh danh mục tối đa 5MB!'
        );
      }
      setCategoryImageFile(file);
      setCategoryImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmitCategoryForm = async (e) => {
    e.preventDefault();
    if (!categoryFormData.name.trim())
      return showAlert(
        'error',
        'Lỗi nhập liệu',
        'Tên danh mục không được để trống!'
      );

    setSaving(true);
    try {
      const categoryRequest = {
        name: categoryFormData.name.trim(),
        description: categoryFormData.description || '',
      };

      if (categoryFormMode === 'CREATE') {
        await adminCategoryApi.create(categoryRequest, categoryImageFile);
        showAlert('success', 'Thành công', 'Đã thêm danh mục mới!');
      } else {
        await adminCategoryApi.update(
          editingCategory.id,
          categoryRequest,
          categoryImageFile
        );
        showAlert('success', 'Thành công', 'Đã cập nhật danh mục!');
      }
      setCategoryFormMode('LIST');
      fetchData();
    } catch (err) {
      showAlert('error', 'Thất bại', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!(await ask({ title: 'Xóa danh mục', message: 'Xác nhận xóa danh mục này?', confirmLabel: 'Xóa danh mục', danger: true }))) return;
    setSaving(true);
    try {
      await adminCategoryApi.delete(id);
      showAlert('success', 'Đã xóa', 'Danh mục đã bị xóa thành công!');
      fetchData();
    } catch (err) {
      showAlert('error', 'Không thể xóa', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return '---';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  };

  const filteredProducts = products.filter((p) =>
    p.name?.toLowerCase().includes(search.toLowerCase())
  );

  // Danh sách topping chưa được gán cho sản phẩm đang mở popup
  const unassignedToppingsForModal = toppingAssignProduct
    ? toppings.filter((t) => {
        const alreadyAssigned = (toppingAssignProduct.toppings || []).some(
          (assigned) => assigned.id === t.id
        );
        const matchesSearch =
          !toppingAssignSearch.trim() ||
          t.name?.toLowerCase().includes(toppingAssignSearch.toLowerCase());
        return !alreadyAssigned && matchesSearch;
      })
    : [];

  return (
    <div
      translate="no"
      className="flex flex-col h-[calc(100vh-2rem)] md:h-[calc(100vh-100px)] pb-4 overflow-hidden font-sans"
    >
      {/* Header */}
      <div className="flex-shrink-0">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
              <Coffee className="text-amber-500" /> Quản Lý Sản Phẩm
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Thêm, sửa, xem danh sách sản phẩm, danh mục và topping đi kèm.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleOpenToppingModal}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl font-bold transition flex items-center gap-2 cursor-pointer"
            >
              <Sparkles size={18} className="text-amber-400" /> Quản Lý Topping
            </button>
            <button
              onClick={handleOpenCategoryModal}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl font-bold transition flex items-center gap-2 cursor-pointer"
            >
              <Tag size={18} className="text-amber-500" /> Quản Lý Danh Mục
            </button>
            <button
              onClick={handleOpenCreate}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2.5 rounded-xl font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer"
            >
              <Plus size={18} /> Thêm Mới
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row justify-between items-center bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6 gap-4">
          <div className="flex bg-slate-950 p-1.5 rounded-xl border border-slate-800 w-full md:w-auto">
            <button
              onClick={() => setViewMode('ACTIVE')}
              className={`flex-1 md:w-40 py-2 text-sm font-bold rounded-lg transition cursor-pointer ${
                viewMode === 'ACTIVE'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Đang Bán
            </button>
            <button
              onClick={() => setViewMode('TRASH')}
              className={`flex-1 md:w-40 py-2 text-sm font-bold rounded-lg transition flex items-center justify-center gap-2 cursor-pointer ${
                viewMode === 'TRASH'
                  ? 'bg-rose-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-rose-400'
              }`}
            >
              <ArchiveX size={16} /> Thùng Rác
            </button>
          </div>

          <div className="relative w-full md:w-96">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              size={18}
            />
            <input
              type="text"
              placeholder="Tìm tên đồ uống..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2 pl-10 pr-4 text-sm text-slate-100 focus:border-amber-500 transition"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse relative">
            <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 font-bold shadow-sm">
              <tr>
                <th className="p-4 pl-6">Sản Phẩm</th>
                <th className="p-4">Danh Mục</th>
                <th className="p-4">Topping</th>
                <th className="p-4">Giá / Size</th>
                <th className="p-4 text-center">Trạng Thái</th>
                <th className="p-4">
                  <span className="flex items-center gap-1.5">
                    <Clock size={14} />{' '}
                    {viewMode === 'ACTIVE' ? 'Ngày Tạo' : 'Ngày Xóa'}
                  </span>
                </th>
                <th className="p-4 text-right pr-6">Hành Động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loading ? (
                <tr>
                  <td colSpan="7" className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải danh sách sản phẩm…" /></td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-slate-400">
                    Không có dữ liệu ở mục này!
                  </td>
                </tr>
              ) : (
                filteredProducts.map((prod) => {
                  const prodToppings = Array.isArray(prod.toppings)
                    ? prod.toppings
                    : [];

                  return (
                    <tr
                      key={prod.id}
                      className="hover:bg-slate-800/30 transition group"
                    >
                      <td className="p-4 pl-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex-shrink-0 flex items-center justify-center">
                            <MediaImage
                              src={prod.imageUrl || DEFAULT_IMAGE}
                              alt={prod.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <p
                              className={`font-bold ${
                                viewMode === 'TRASH'
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-200'
                              }`}
                            >
                              {prod.name}
                            </p>
                            <ProductStockControl product={prod} editable={viewMode === 'ACTIVE'}
                              onUpdated={(stockQuantity) => setProducts((items) =>
                                items.map((item) => item.id === prod.id ? { ...item, stockQuantity } : item))} />
                          </div>
                        </div>
                      </td>

                      <td className="p-4">
                        <span className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                          {prod.categories?.[0]?.name || 'Chưa phân loại'}
                        </span>
                      </td>

                      {/* CỘT TOPPING CỦA TỪNG SẢN PHẨM (CLICK ĐỂ XEM / BỎ / THÊM) */}
                      <td className="p-4">
                        <button
                          type="button"
                          disabled={viewMode !== 'ACTIVE'}
                          onClick={() => handleOpenProductToppingModal(prod)}
                          className={`text-left rounded-xl p-2 border transition flex flex-wrap items-center gap-1.5 max-w-[230px] ${
                            viewMode === 'ACTIVE'
                              ? 'bg-slate-950/70 border-slate-800 hover:border-amber-500/60 hover:bg-slate-800/80 cursor-pointer'
                              : 'bg-slate-950/40 border-slate-800/60 opacity-60 cursor-not-allowed'
                          }`}
                          title="Click để xem, bỏ bớt hoặc thêm topping cho món này"
                        >
                          {prodToppings.length === 0 ? (
                            <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
                              <Plus size={13} className="text-amber-500" />
                              <span>Chưa gán topping</span>
                            </span>
                          ) : (
                            <>
                              {prodToppings.slice(0, 2).map((top) => (
                                <span
                                  key={top.id}
                                  className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 truncate max-w-[110px]"
                                >
                                  {top.name}
                                </span>
                              ))}
                              {prodToppings.length > 2 && (
                                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300">
                                  +{prodToppings.length - 2}
                                </span>
                              )}
                            </>
                          )}
                        </button>
                      </td>

                      <td className="p-4">
                        {prod.sizes && prod.sizes.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-amber-400 font-medium">
                              {prod.sizes.length} Kích cỡ
                            </span>
                            <span className="text-xs text-slate-400">
                              Từ{' '}
                              {Math.min(
                                ...prod.sizes.map((s) => s.price)
                              ).toLocaleString()}
                              đ
                            </span>
                          </div>
                        ) : (
                          <span className="font-bold text-amber-400">
                            {formatMoneyVnd(prod.price)}
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        {viewMode === 'TRASH' ? (
                          <span className="inline-flex items-center gap-1 text-xs text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
                            Đã xóa
                          </span>
                        ) : prod.isAvailable ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>{' '}
                            Còn hàng
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>{' '}
                            Hết hàng
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-sm text-slate-300">
                        {viewMode === 'ACTIVE'
                          ? formatDateTime(prod.createdAt)
                          : formatDateTime(prod.deletedAt)}
                      </td>

                      <td className="p-4 pr-6 text-right">
                        <div className="flex justify-end gap-2 opacity-100">
                          {viewMode === 'ACTIVE' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenView(prod)}
                                className="p-2 bg-slate-800 hover:bg-blue-500/20 text-slate-400 hover:text-blue-400 rounded-lg transition cursor-pointer"
                                title="Xem chi tiết"
                                aria-label={`Xem chi tiết ${prod.name}`}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(prod)}
                                className="p-2 bg-slate-800 hover:bg-amber-500/20 text-slate-400 hover:text-amber-400 rounded-lg transition cursor-pointer"
                                title="Chỉnh sửa"
                                aria-label={`Chỉnh sửa ${prod.name}`}
                              >
                                <Edit size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setProductToDelete(prod);
                                  setIsDeleteOpen(true);
                                }}
                                className="p-2 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg transition cursor-pointer"
                                title="Xóa vào thùng rác"
                                aria-label={`Xóa ${prod.name} vào thùng rác`}
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => handleRestore(prod.id)}
                                disabled={saving}
                                className="p-2 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white rounded-lg transition flex items-center gap-1 px-3 text-xs font-bold cursor-pointer"
                                title="Khôi phục"
                              >
                                <ArchiveRestore size={16} /> Khôi phục
                              </button>
                              <button
                                onClick={() => {
                                  setProductToDelete(prod);
                                  setIsHardDeleteOpen(true);
                                }}
                                disabled={saving}
                                className="p-2 bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white rounded-lg transition flex items-center gap-1 px-3 text-xs font-bold cursor-pointer"
                                title="Xóa vĩnh viễn"
                              >
                                <Trash2 size={16} /> Xóa vĩnh viễn
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODAL XEM / BỎ / THÊM TOPPING NGAY TRÊN TỪNG SẢN PHẨM                 */}
      {/* ===================================================================== */}
      {toppingAssignProduct && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 shadow-2xl relative">
            <button
              onClick={() => setToppingAssignProduct(null)}
              className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 transition cursor-pointer"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-3.5 mb-5 pr-8">
              <MediaImage
                src={toppingAssignProduct.imageUrl || DEFAULT_IMAGE}
                alt={toppingAssignProduct.name}
                className="w-12 h-12 rounded-2xl object-cover border border-slate-700 shrink-0"
              />
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
                  <Sparkles size={12} /> Topping cho phép gọi kèm
                </span>
                <h2 className="text-lg font-bold text-slate-100">
                  {toppingAssignProduct.name}
                </h2>
              </div>
            </div>

            {/* DANH SÁCH TOPPING HIỆN CÓ CỦA SẢN PHẨM */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase">
                  Đang áp dụng ({toppingAssignProduct.toppings?.length || 0})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setIsAddingToppingToProduct(!isAddingToppingToProduct)
                  }
                  className="text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  {isAddingToppingToProduct ? (
                    <>
                      <X size={14} /> Đóng danh sách thêm
                    </>
                  ) : (
                    <>
                      <Plus size={14} /> Thêm topping
                    </>
                  )}
                </button>
              </div>

              {!toppingAssignProduct.toppings ||
              toppingAssignProduct.toppings.length === 0 ? (
                <div className="p-5 rounded-2xl bg-slate-950/70 border border-dashed border-slate-800 text-center text-xs text-slate-400">
                  Sản phẩm này chưa có topping nào. Khách sẽ chỉ gọi nguyên bản
                  không kèm topping.
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                  {toppingAssignProduct.toppings.map((top) => (
                    <div
                      key={top.id}
                      className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded-xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MediaImage
                          src={top.imageUrl || DEFAULT_TOPPING_IMAGE}
                          alt={top.name}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-800 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-200 text-sm truncate">
                            {top.name}
                          </p>
                          <p className="text-xs text-amber-400 font-semibold">
                            +{formatMoneyVnd(Number(top.price || 0))}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={updatingProductToppings}
                        onClick={() => handleRemoveToppingFromProduct(top.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white text-xs font-bold flex items-center gap-1 transition disabled:opacity-50 cursor-pointer shrink-0"
                        title="Bỏ topping này khỏi sản phẩm"
                      >
                        {updatingProductToppings ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <X size={13} />
                        )}
                        <span>Bỏ ra</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* KHUNG CHỌN THÊM TOPPING NGAY TẠI CHỖ */}
            {isAddingToppingToProduct && (
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-400 uppercase">
                    Chọn topping muốn thêm
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setToppingAssignProduct(null);
                      handleOpenToppingModal();
                      handleOpenCreateTopping();
                    }}
                    className="text-[11px] text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Tạo topping mới
                  </button>
                </div>

                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="text"
                    placeholder="Tìm tên topping..."
                    value={toppingAssignSearch}
                    onChange={(e) => setToppingAssignSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-100 focus:border-amber-500 outline-none"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {unassignedToppingsForModal.length === 0 ? (
                    <p className="text-center text-xs text-slate-500 py-4">
                      Không còn topping khả dụng nào khác để thêm!
                    </p>
                  ) : (
                    unassignedToppingsForModal.map((top) => (
                      <div
                        key={top.id}
                        className="flex items-center justify-between p-2.5 bg-slate-950/60 hover:bg-slate-800/70 border border-slate-800 rounded-xl transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MediaImage
                            src={top.imageUrl || DEFAULT_TOPPING_IMAGE}
                            alt={top.name}
                            className="w-8 h-8 rounded-lg object-cover border border-slate-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-200 truncate">
                              {top.name}
                            </p>
                            <p className="text-[11px] text-amber-400">
                              +{formatMoneyVnd(Number(top.price || 0))}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={updatingProductToppings}
                          onClick={() => handleAddToppingToProduct(top.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 text-xs font-bold flex items-center gap-1 transition disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <Plus size={13} />
                          <span>Thêm</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end mt-5 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setToppingAssignProduct(null)}
                className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL QUẢN LÝ DANH MỤC TOPPING (THÊM / SỬA / XÓA)                     */}
      {/* ===================================================================== */}
      {isToppingModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-3xl p-6 shadow-2xl relative">
            <button
              onClick={() => setIsToppingModalOpen(false)}
              className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 transition cursor-pointer"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold text-amber-500 mb-5 flex items-center gap-2">
              <Sparkles size={20} /> Quản Lý Topping
            </h2>

            {toppingFormMode === 'LIST' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setToppingTab('ACTIVE')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        toppingTab === 'ACTIVE'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Đang dùng ({toppings.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setToppingTab('TRASH')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        toppingTab === 'TRASH'
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-400 hover:text-rose-400'
                      }`}
                    >
                      Thùng rác ({trashToppings.length})
                    </button>
                  </div>

                  {toppingTab === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={handleOpenCreateTopping}
                      className="text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 px-3.5 py-2 rounded-xl flex items-center gap-1 transition cursor-pointer"
                    >
                      <Plus size={14} /> Thêm topping mới
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                  {(toppingTab === 'ACTIVE' ? toppings : trashToppings)
                    .length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 bg-slate-950/60 rounded-2xl border border-slate-800">
                      {toppingTab === 'ACTIVE'
                        ? 'Chưa có topping nào. Bấm "Thêm topping mới" để tạo!'
                        : 'Thùng rác topping đang trống.'}
                    </div>
                  ) : (
                    (toppingTab === 'ACTIVE' ? toppings : trashToppings).map(
                      (top) => (
                        <div
                          key={top.id}
                          className="flex justify-between items-center p-3 bg-slate-950 border border-slate-800 rounded-xl gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <MediaImage
                              src={top.imageUrl || DEFAULT_TOPPING_IMAGE}
                              alt={top.name}
                              className="w-10 h-10 rounded-xl object-cover border border-slate-800 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-200 text-sm truncate">
                                  {top.name}
                                </p>
                                {toppingTab === 'ACTIVE' && (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      top.isAvailable
                                        ? 'bg-emerald-500/15 text-emerald-400'
                                        : 'bg-rose-500/15 text-rose-400'
                                    }`}
                                  >
                                    {top.isAvailable ? 'Còn hàng' : 'Tạm hết'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-amber-400 font-bold mt-0.5">
                                +{formatMoneyVnd(Number(top.price || 0))}
                                {typeof top.assignedProductCount ===
                                  'number' && (
                                  <span className="text-slate-500 font-normal ml-2">
                                    • Đang gắn {top.assignedProductCount} món
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {toppingTab === 'ACTIVE' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    handleToggleToppingAvailability(top.id)
                                  }
                                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                                    top.isAvailable
                                      ? 'text-emerald-400 hover:bg-emerald-500/10'
                                      : 'text-slate-500 hover:bg-slate-800'
                                  }`}
                                  title="Bật/Tắt trạng thái còn hàng"
                                >
                                  <Power size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditTopping(top)}
                                  className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition cursor-pointer"
                                  title="Chỉnh sửa topping"
                                >
                                  <Edit size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSoftDeleteTopping(top)}
                                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                                  title="Chuyển vào thùng rác"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleRestoreTopping(top.id)}
                                  className="px-2.5 py-1.5 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                                >
                                  <ArchiveRestore size={14} /> Khôi phục
                                </button>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleHardDeleteTopping(top)}
                                  className="px-2.5 py-1.5 bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                                >
                                  <Trash2 size={14} /> Xóa hẳn
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    )
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitToppingForm} className="space-y-4">
                <div className="flex flex-col items-center mb-2">
                  <label className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950 flex flex-col items-center justify-center cursor-pointer hover:border-amber-500 transition overflow-hidden relative">
                    {toppingImagePreview ? (
                      <MediaImage
                        src={toppingImagePreview}
                        alt="Topping preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-slate-500 flex flex-col items-center gap-1">
                        <Camera size={20} />
                        <span className="text-[10px] font-bold">
                          Ảnh topping
                        </span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleToppingImageChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                    Tên Topping <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={toppingFormData.name}
                    onChange={(e) =>
                      setToppingFormData({
                        ...toppingFormData,
                        name: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500"
                    placeholder="VD: Trân châu đường đen, Kem cheese..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                    Giá Bán Thêm (VNĐ) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={toppingFormData.price}
                    onChange={(e) =>
                      setToppingFormData({
                        ...toppingFormData,
                        price: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm font-bold text-amber-400 focus:border-amber-500"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={toppingFormData.isAvailable}
                    onChange={(e) =>
                      setToppingFormData({
                        ...toppingFormData,
                        isAvailable: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-sm text-slate-300">
                    Còn hàng (Cho phép khách & phục vụ chọn)
                  </span>
                </label>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button aria-label="Quay lại danh sách"
                    type="button"
                    onClick={() => setToppingFormMode('LIST')}
                    className="px-4 py-2 rounded-xl text-slate-400 hover:text-slate-200 font-bold text-sm cursor-pointer"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-6 py-2 rounded-xl text-sm flex items-center justify-center min-w-[110px] cursor-pointer"
                  >
                    {saving ? (
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="animate-spin" size={14} /> Đang
                        lưu...
                      </span>
                    ) : (
                      'Lưu Topping'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PRODUCT FORM MODAL (THÊM / SỬA / XEM SẢN PHẨM + CHỌN TOPPING)        */}
      {/* ===================================================================== */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl relative my-8">
            <button
              onClick={() => setIsFormOpen(false)}
              className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 transition cursor-pointer"
            >
              <X size={20} />
            </button>

            <h2 className="text-xl font-bold text-amber-500 mb-6 flex items-center gap-2">
              {formMode === 'CREATE' ? (
                <Plus size={20} />
              ) : formMode === 'VIEW' ? (
                <Eye size={20} />
              ) : (
                <Edit size={20} />
              )}
              {formMode === 'CREATE'
                ? 'Thêm Sản Phẩm Mới'
                : formMode === 'VIEW'
                ? 'Chi Tiết Sản Phẩm'
                : 'Cập Nhật Sản Phẩm'}
            </h2>

            <form onSubmit={handleSubmitForm} className="space-y-6">
              <div className="flex flex-col md:flex-row gap-6">
                <div className="w-full md:w-1/3 flex flex-col items-center">
                  <label
                    className={`w-full aspect-square rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950/50 transition flex flex-col items-center justify-center overflow-hidden relative group ${
                      formMode === 'VIEW'
                        ? 'cursor-not-allowed opacity-80'
                        : 'hover:bg-slate-900 hover:border-amber-500 cursor-pointer'
                    }`}
                  >
                    {imagePreview ? (
                      <>
                        <MediaImage
                          src={imagePreview}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                        {formMode !== 'VIEW' && (
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                            <Camera className="text-white" size={32} />
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-slate-500 flex flex-col items-center gap-2">
                        <ImageIcon size={32} />
                        <span className="text-xs font-bold uppercase tracking-wider">
                          Tải ảnh lên
                        </span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={formMode === 'VIEW'}
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500 mt-2 text-center">
                    Định dạng: JPG, PNG, WEBP.
                    <br />
                    Tối đa 5MB.
                  </p>
                </div>

                <div className="w-full md:w-2/3 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                      Tên Đồ Uống <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={formMode === 'VIEW'}
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      className={`w-full border rounded-xl py-2.5 px-4 text-sm transition ${
                        formMode === 'VIEW'
                          ? 'bg-slate-800/60 border-slate-800 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-500'
                      }`}
                      placeholder="VD: Cà phê sữa đá"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1">
                          <Tag size={14} /> Danh Mục
                        </label>
                        {formMode !== 'VIEW' && (
                          <button
                            type="button"
                            onClick={handleOpenCreateCategory}
                            className="text-[11px] text-amber-500 hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus size={12} /> Thêm nhanh
                          </button>
                        )}
                      </div>
                      <select
                        required
                        disabled={formMode === 'VIEW'}
                        value={formData.categoryId}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            categoryId: e.target.value,
                          })
                        }
                        className={`w-full border rounded-xl py-2.5 px-4 text-sm outline-none transition ${
                          formMode === 'VIEW'
                            ? 'bg-slate-800/60 border-slate-800 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-500'
                        }`}
                      >
                        <option value="" disabled>
                          -- Chọn --
                        </option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1">
                        <Layers size={14} /> Tồn Kho
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        disabled={formMode !== 'CREATE'}
                        value={formData.stockQuantity}
                        onChange={(event) => {
                          if (/^\d*$/.test(event.target.value)) setFormData({ ...formData, stockQuantity: event.target.value });
                        }}
                        className={`w-full border rounded-xl py-2.5 px-4 text-sm transition ${
                          formMode === 'VIEW'
                            ? 'bg-slate-800/60 border-slate-800 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-500'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                      Mô tả sản phẩm
                    </label>
                    <textarea
                      rows="3"
                      disabled={formMode === 'VIEW'}
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          description: e.target.value,
                        })
                      }
                      className={`w-full border rounded-xl py-2 px-4 text-sm resize-y transition ${
                        formMode === 'VIEW'
                          ? 'bg-slate-800/60 border-slate-800 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-500'
                      }`}
                      placeholder="Thành phần, hương vị..."
                    ></textarea>
                  </div>
                </div>
              </div>

              {/* CHỌN TOPPING ĐƯỢC PHÉP GỌI KÈM SẢN PHẨM */}
              <div className="border-t border-slate-800 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-bold text-amber-500 uppercase flex items-center gap-1.5">
                    <Sparkles size={15} /> Topping Hợp Lệ ({formData.toppingIds.length})
                  </label>
                  {formMode !== 'VIEW' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsFormOpen(false);
                        handleOpenToppingModal();
                        handleOpenCreateTopping();
                      }}
                      className="text-xs text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={13} /> Tạo topping mới
                    </button>
                  )}
                </div>

                {toppings.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Chưa có topping nào trong hệ thống.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                    {toppings.map((top) => {
                      const isSelected = formData.toppingIds.includes(top.id);
                      return (
                        <button
                          key={top.id}
                          type="button"
                          disabled={formMode === 'VIEW'}
                          onClick={() => toggleFormTopping(top.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/60'
                          } ${
                            formMode === 'VIEW'
                              ? 'cursor-not-allowed opacity-85'
                              : 'cursor-pointer'
                          }`}
                        >
                          {isSelected && <Check size={13} />}
                          <span>{top.name}</span>
                          <span className="opacity-75">
                            (+{formatMoneyVnd(Number(top.price || 0))})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Price & Sizes */}
              <div className="border-t border-slate-800 pt-5 mt-2">
                <div className="flex items-center justify-between mb-4">
                  <label className="text-sm font-bold text-amber-500 uppercase">
                    Thiết lập Giá & Size
                  </label>
                  <label
                    className={`flex items-center gap-2 ${
                      formMode === 'VIEW'
                        ? 'cursor-not-allowed opacity-80'
                        : 'cursor-pointer'
                    }`}
                  >
                    <span className="text-xs font-medium text-slate-400">
                      Sản phẩm có chia Size?
                    </span>
                    <div className="relative inline-flex items-center">
                      <input
                        type="checkbox"
                        disabled={formMode === 'VIEW'}
                        className="sr-only peer"
                        checked={hasSizes}
                        onChange={() => setHasSizes(!hasSizes)}
                      />
                      <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                    </div>
                  </label>
                </div>

                {!hasSizes ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                      Giá Bán Cố Định (VNĐ)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={formMode === 'VIEW'}
                      value={formData.price}
                      onChange={(e) =>
                        setFormData({ ...formData, price: e.target.value })
                      }
                      className={`w-full md:w-1/2 border rounded-xl py-2.5 px-4 text-sm font-bold transition ${
                        formMode === 'VIEW'
                          ? 'bg-slate-800/60 border-slate-800 text-amber-500/70 cursor-not-allowed'
                          : 'bg-slate-950 border-slate-700 text-amber-400 focus:border-amber-500'
                      }`}
                    />
                  </div>
                ) : (
                  <div className="space-y-3 bg-slate-950/50 p-4 rounded-2xl border border-slate-800">
                    {sizes.map((size, index) => (
                      <div key={size.id ?? size.rowKey} className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[2.5rem_minmax(0,1fr)_minmax(5rem,8rem)_2.5rem] sm:gap-3">
                        <label
                          className={`w-10 h-10 shrink-0 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center overflow-hidden relative ${
                            formMode === 'VIEW'
                              ? 'cursor-not-allowed'
                              : 'cursor-pointer hover:border-amber-500'
                          }`}
                        >
                          {size.imagePreview ? (
                            <MediaImage
                              src={size.imagePreview}
                              alt="Size preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Camera size={16} className="text-slate-500" />
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={formMode === 'VIEW'}
                            onChange={(e) => handleSizeImageChange(index, e)}
                            className="hidden"
                          />
                        </label>

                        <input
                          type="text"
                          disabled={formMode === 'VIEW'}
                          aria-label={`Tên kích cỡ ${index + 1}`}
                          maxLength={50}
                          placeholder="Tên kích cỡ"
                          value={size.sizeName || ''}
                          onChange={(e) =>
                            updateSize(index, 'sizeName', e.target.value)
                          }
                          className={`min-w-0 w-full border rounded-lg py-2 px-3 text-sm transition ${
                            formMode === 'VIEW'
                              ? 'bg-slate-800/60 border-slate-800 text-slate-400 cursor-not-allowed'
                              : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-amber-500'
                          }`}
                        />
                        <input
                          type="number"
                          disabled={formMode === 'VIEW'}
                          aria-label={`Giá kích cỡ ${index + 1}`}
                          min="0.01"
                          step="0.01"
                          placeholder="Giá (₫)"
                          value={size.price ?? 0}
                          onChange={(e) =>
                            updateSize(index, 'price', e.target.value)
                          }
                          className={`col-start-2 row-start-2 min-w-0 w-full border sm:col-start-3 sm:row-start-1 rounded-lg py-2 px-3 text-sm font-bold transition ${
                            formMode === 'VIEW'
                              ? 'bg-slate-800/60 border-slate-800 text-amber-500/70 cursor-not-allowed'
                              : 'bg-slate-900 border-slate-700 text-amber-400 focus:border-amber-500'
                          }`}
                        />

                        {formMode !== 'VIEW' && (
                          <button
                            type="button"
                            onClick={() => removeSizeRow(index)}
                            aria-label={`Xóa kích cỡ ${index + 1}`}
                            className="col-start-3 row-start-1 rounded-lg p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-500 sm:col-start-4"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>
                    ))}
                    {formMode !== 'VIEW' && (
                      <button
                        type="button"
                        onClick={addSizeRow}
                        className="text-xs font-bold text-amber-500 hover:text-amber-400 flex items-center gap-1 py-1 cursor-pointer"
                      >
                        <Plus size={14} /> Thêm Size Mới
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Status */}
              <div className="flex gap-6 border-t border-slate-800 pt-5">
                <label
                  className={`flex items-center gap-2 ${
                    formMode === 'VIEW'
                      ? 'cursor-not-allowed opacity-80'
                      : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={formMode === 'VIEW'}
                    checked={formData.isAvailable}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        isAvailable: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-sm text-slate-300">
                    Còn Hàng (Có thể bán)
                  </span>
                </label>
              </div>

              {/* Footer */}
              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition cursor-pointer"
                >
                  {formMode === 'VIEW' ? 'Đóng' : 'Hủy'}
                </button>

                {formMode === 'VIEW' ? (
                  <button
                    type="button"
                    onClick={(e) => handleSwitchToEdit(e)}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-blue-500/20 cursor-pointer"
                  >
                    <Edit size={16} /> Chỉnh Sửa
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-8 py-2.5 rounded-xl transition flex items-center justify-center min-w-[150px] shadow-lg shadow-amber-500/20 cursor-pointer"
                  >
                    {saving ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="animate-spin" size={16} /> Đang
                        lưu...
                      </span>
                    ) : (
                      'Lưu Sản Phẩm'
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 shadow-2xl relative">
            <button
              onClick={() => setIsCategoryModalOpen(false)}
              className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 transition cursor-pointer"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold text-amber-500 mb-6 flex items-center gap-2">
              <Tag size={20} /> Quản Lý Danh Mục
            </h2>

            {categoryFormMode === 'LIST' ? (
              <div className="space-y-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-400 uppercase">
                    Danh sách danh mục
                  </span>
                  <button
                    onClick={handleOpenCreateCategory}
                    className="text-xs font-bold text-amber-500 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={14} /> Thêm danh mục
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex justify-between items-center p-3 bg-slate-950 border border-slate-800 rounded-xl"
                    >
                      <div className="flex items-center gap-3">
                        {cat.imageUrl && (
                          <MediaImage
                            src={cat.imageUrl}
                            alt={cat.name}
                            className="w-8 h-8 rounded-lg object-cover border border-slate-800"
                          />
                        )}
                        <div>
                          <p className="font-bold text-slate-200 text-sm">
                            {cat.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {cat.description || 'Không có mô tả'}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleOpenEditCategory(cat)}
                          className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition cursor-pointer"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitCategoryForm} className="space-y-4">
                <div className="flex flex-col items-center mb-2">
                  <label className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950 flex flex-col items-center justify-center cursor-pointer hover:border-amber-500 transition overflow-hidden relative">
                    {categoryImagePreview ? (
                      <MediaImage
                        src={categoryImagePreview}
                        alt="Category preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-slate-500 flex flex-col items-center gap-1">
                        <Camera size={20} />
                        <span className="text-[10px] font-bold">Ảnh bìa</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCategoryImageChange}
                      className="hidden"
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                    Tên Danh Mục <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={categoryFormData.name}
                    onChange={(e) =>
                      setCategoryFormData({
                        ...categoryFormData,
                        name: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500"
                    placeholder="VD: Cà phê, Trà sữa..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                    Mô Tả
                  </label>
                  <textarea
                    rows="2"
                    value={categoryFormData.description}
                    onChange={(e) =>
                      setCategoryFormData({
                        ...categoryFormData,
                        description: e.target.value,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2 px-4 text-sm text-slate-100 focus:border-amber-500 resize-none"
                    placeholder="Mô tả danh mục..."
                  ></textarea>
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button aria-label="Quay lại danh sách"
                    type="button"
                    onClick={() => setCategoryFormMode('LIST')}
                    className="px-4 py-2 rounded-xl text-slate-400 hover:text-slate-200 font-bold text-sm cursor-pointer"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-6 py-2 rounded-xl text-sm flex items-center justify-center min-w-[100px] cursor-pointer"
                  >
                    {saving ? (
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="animate-spin" size={14} /> Đang
                        lưu...
                      </span>
                    ) : (
                      'Lưu'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Soft Delete Confirmation Modal */}
      {isDeleteOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center">
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-rose-500/10 text-rose-500 rounded-full">
                <Trash2 size={40} />
              </div>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mb-2">
              Chuyển vào thùng rác?
            </h3>
            <p className="text-sm text-slate-400 mb-6">
              Bạn có chắc muốn chuyển <b>{productToDelete?.name}</b> vào thùng
              rác?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setIsDeleteOpen(false)}
                className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={confirmDelete}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl font-bold bg-rose-500 text-white hover:bg-rose-600 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="animate-spin" size={16} /> Đang xóa...
                  </span>
                ) : (
                  'Xóa ngay'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hard Delete Confirmation Modal */}
      {isHardDeleteOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center">
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-rose-500/10 text-rose-500 rounded-full">
                <AlertTriangle size={40} />
              </div>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mb-2">
              Xóa vĩnh viễn sản phẩm?
            </h3>
            <p className="text-sm text-slate-400 mb-6">
              Hành động này sẽ xóa hoàn toàn <b>{productToDelete?.name}</b> khỏi
              CSDL và <b>không thể hoàn tác</b>!
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setIsHardDeleteOpen(false)}
                className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={confirmHardDelete}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl font-bold bg-rose-600 text-white hover:bg-rose-700 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="animate-spin" size={16} /> Đang xóa...
                  </span>
                ) : (
                  'Xóa vĩnh viễn'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
};

export default ProductManagementPage;
