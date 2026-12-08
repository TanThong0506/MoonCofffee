import PermissionRoute from './components/PermissionRoute';
import { ActionDialogProvider } from "./components/ActionDialog";
import React from "react";
import { MotionConfig } from "framer-motion";
import { CoffeePageLoading } from "./components/CoffeePour";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";

// LAYOUTS
import AdminLayout from "./layouts/AdminLayout";
import ManagerLayout from "./layouts/ManagerLayout";
import CustomerLayout from "./layouts/CustomerLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { EMPLOYEE_ROLES, LOGIN_PORTALS, MANAGEMENT_ROLES, isWorkspacePath } from "./modules/auth/portalAccess";
import NotFoundForbiddenPage from "./pages/NotFoundForbiddenPage";
import PaymentResultPage from "./pages/PaymentResultPage";
import "./layouts/workspaceTheme.css";

// MODULES: AUTH
const LoginPage = React.lazy(() => import("./modules/auth/pages/LoginPage"));
const CustomerLoginPage = React.lazy(() => import("./modules/auth/pages/CustomerLoginPage"));
const ProfilePage = React.lazy(() => import("./modules/auth/pages/ProfilePage"));

// MODULES: CUSTOMER — giữ entry point tương thích sau refactor Order & Booking
import CustomerMenuPage from "./modules/customer/pages/CustomerMenuPage";
import CustomerProductDetailPage from "./modules/customer/pages/CustomerProductDetailPage";
import CustomerNewsDetailPage from "./modules/customer/pages/CustomerNewsDetailPage";

const CustomerHomePage = React.lazy(() => import("./modules/customer/pages/CustomerHomePage"));
const CustomerAboutPage = React.lazy(() => import("./modules/customer/pages/CustomerAboutPage"));
const BookingPage = React.lazy(() => import("./modules/customer/pages/BookingPage"));
const CustomerOrderPage_2 = React.lazy(() => import("./modules/customer/pages/CustomerOrderPage_2"));
const CustomerCheckedInTablesPage = React.lazy(() => import("./modules/customer/pages/order/CustomerCheckedInTablesPage"));
const CustomerFeedbackPage = React.lazy(() => import("./modules/customer/pages/CustomerFeedbackPage"));
const PublicCustomerOrderPage = React.lazy(() => import("./modules/customer/pages/PublicCustomerOrderPage"));

const StoreNetworkSettingsPage = React.lazy(() => import("./modules/admin/pages/StoreNetworkSettingsPage"));
const ManagerDashboard = React.lazy(() => import("./modules/manager/pages/ManagerDashboard"));
const ManagerSchedulePage = React.lazy(() => import("./modules/manager/pages/ManagerSchedulePage"));
const ManagerProductPage = React.lazy(() => import("./modules/manager/pages/ManagerProductPage"));
const ManagerVoucherPage = React.lazy(() => import("./modules/manager/pages/ManagerVoucherPage"));
const ManagerNewsPage = React.lazy(() => import("./modules/manager/pages/ManagerNewsPage"));
const ManagerRevenuePage = React.lazy(() => import("./modules/manager/pages/ManagerRevenuePage"));
const ManagerTopProductsPage = React.lazy(() => import("./modules/manager/pages/ManagerTopProductsPage"));
const ManagerUserPage = React.lazy(() => import("./modules/manager/pages/ManagerUserPage"));
const ManagerFeedbackPage = React.lazy(() => import("./modules/manager/pages/ManagerFeedbackPage"));

const DashboardPage = React.lazy(() => import("./modules/admin/pages/DashboardPage"));
const ProductManagementPage = React.lazy(() => import("./modules/admin/pages/ProductManagementPage"));
const UserManagementPage = React.lazy(() => import("./modules/admin/pages/UserManagementPage"));
const PermissionManagementPage = React.lazy(() => import("./modules/admin/pages/PermissionManagementPage"));
const NewsManagementPage = React.lazy(() => import("./modules/admin/pages/NewsManagementPage"));
const AreaTableManagementPage = React.lazy(() => import("./modules/admin/pages/AreaTableManagementPage"));
const AdminSchedulePage = React.lazy(() => import("./modules/admin/pages/AdminSchedulePage"));
const RevenueReportPage = React.lazy(() => import("./modules/admin/pages/RevenueReportPage"));
const TopProductsReportPage = React.lazy(() => import("./modules/admin/pages/TopProductsReportPage"));
const VoucherManagementPage = React.lazy(() => import("./modules/admin/pages/VoucherManagementPage"));
const FeedbackManagementPage = React.lazy(() => import("./modules/admin/pages/FeedbackManagementPage"));
const TableActivityPage = React.lazy(() => import("./modules/admin/pages/TableActivityPage"));
const AdminAuditLogPage = React.lazy(() => import("./modules/admin/pages/AdminAuditLogPage"));

const StaffDashboard = React.lazy(() => import("./modules/staff/pages/StaffDashboard"));
const StaffSchedule = React.lazy(() => import("./modules/staff/pages/StaffSchedule"));
const StaffScheduleSalary = React.lazy(() => import("./modules/staff/pages/StaffSalary"));
const StaffNewsPage = React.lazy(() => import("./modules/staff/pages/StaffNewsPage"));
const WaiterActivityPage = React.lazy(() => import("./modules/staff/pages/WaiterActivityPage"));
const BaristaActivityPage = React.lazy(() => import("./modules/staff/pages/BaristaActivityPage"));
const BaristaProductPage = React.lazy(() => import("./modules/staff/pages/BaristaProductPage"));
const CashierActivityPage = React.lazy(() => import("./modules/staff/pages/CashierActivityPage"));
const CashierBookingSchedulePage = React.lazy(() => import("./modules/staff/pages/CashierBookingSchedulePage"));
const CustomerOrderPage_1 = React.lazy(() => import("./modules/customer/pages/CustomerOrderPage_1"));

const CUSTOMER_SITE_ROLES = ["CUSTOMER", ...EMPLOYEE_ROLES, ...MANAGEMENT_ROLES];

function WorkspaceTheme({ children }) {
  const { pathname } = useLocation();
  return isWorkspacePath(pathname) ? <div className="workspace-theme workspace-shell">{children}</div> : children;
}

function App() {
  return (
    <Router>
      <MotionConfig reducedMotion="user">
      <WorkspaceTheme>
      <ActionDialogProvider>
      <React.Suspense fallback={<CoffeePageLoading fullscreen />}>
        <Routes>
        {/* 1. LUỒNG PUBLIC */}
        <Route path={LOGIN_PORTALS.CUSTOMER.path} element={<CustomerLoginPage />} />
        <Route path="/register" element={<Navigate to={`${LOGIN_PORTALS.CUSTOMER.path}?mode=register`} replace />} />
        <Route path={LOGIN_PORTALS.STAFF.path} element={<LoginPage key="staff" portal="STAFF" />} />
        <Route path={LOGIN_PORTALS.MANAGEMENT.path} element={<LoginPage key="management" portal="MANAGEMENT" />} />
        {/* Callback PayPal dùng chung; khách vãng lai cũng truy cập được. */}
        <Route path="/payment-result" element={<PaymentResultPage />} />

        {/* 2. LUỒNG KHÁCH HÀNG & GỌI MÓN QR */}
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<CustomerHomePage />} />
          <Route path="/about" element={<CustomerAboutPage />} />
          <Route path="/menu" element={<CustomerMenuPage />} />
          <Route path="/product/:reference" element={<CustomerProductDetailPage />} />
          <Route path="/news/:id" element={<CustomerNewsDetailPage />} />
          <Route element={<PermissionRoute required={['CUSTOMER_BOOKING']} customerOnly />}>
            <Route path="/booking" element={<BookingPage />} />
          </Route>
          <Route element={<PermissionRoute required={['CUSTOMER_FEEDBACK']} customerOnly />}>
            <Route path="/customer/feedback" element={<CustomerFeedbackPage />} />
          </Route>
          {/* Giữ nguyên URL QR và route cũ, các component con không cần route riêng. */}
          <Route path="/order" element={<CustomerOrderPage_1 />} />
          <Route path="/order/table/:tableId" element={<CustomerOrderPage_1 />} />
          <Route element={<PermissionRoute required={['CUSTOMER_BOOKING']} customerOnly />}>
            <Route path="/order/checked-in/:bookingId?" element={<CustomerCheckedInTablesPage />} />
          </Route>
          <Route element={<PermissionRoute required={['CUSTOMER_TAKEAWAY']} customerOnly />}>
            <Route path="/order/takeaway" element={<CustomerOrderPage_2 />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={CUSTOMER_SITE_ROLES} resumeAfterLogin />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route element={<PermissionRoute required={['CUSTOMER_ORDER_HISTORY']} customerOnly />}>
              <Route path="/orders" element={<PublicCustomerOrderPage />} />
            </Route>
          </Route>
        </Route>

        {/* 3. LUỒNG NHÂN VIÊN CHUNG */}
        <Route element={<ProtectedRoute allowedRoles={EMPLOYEE_ROLES} redirectTo={LOGIN_PORTALS.STAFF.path} />}>
          <Route path="/staff" element={<Navigate to="/staff/dashboard" replace />} />
          <Route path="/staff/dashboard" element={<StaffDashboard />} />
          <Route element={<PermissionRoute required={['STAFF_SCHEDULE_VIEW']} />}>
            <Route path="/staff/schedule" element={<StaffSchedule />} />
          </Route>
          <Route element={<PermissionRoute required={['STAFF_SALARY_VIEW']} />}>
            <Route path="/staff/salary" element={<StaffScheduleSalary />} />
          </Route>
          <Route element={<PermissionRoute required={['STAFF_NEWS']} />}>
            <Route path="/staff/news" element={<StaffNewsPage />} />
          </Route>
          <Route path="/staff/profile" element={<ProfilePage />} />
        </Route>

        {/* 3.1 HOẠT ĐỘNG PHỤC VỤ */}
        <Route element={<ProtectedRoute allowedRoles={["WAITER"]} redirectTo={LOGIN_PORTALS.STAFF.path} />}>
          <Route element={<PermissionRoute required={['WAITER_ACTIVITY']} />}>
            <Route path="/staff/waiter-activity" element={<WaiterActivityPage />} />
          </Route>
        </Route>

        {/* 3.2 HOẠT ĐỘNG PHA CHẾ */}
        <Route element={<ProtectedRoute allowedRoles={["BARISTA"]} redirectTo={LOGIN_PORTALS.STAFF.path} />}>
          <Route element={<PermissionRoute required={['BARISTA_QUEUE_VIEW']} />}>
            <Route path="/staff/barista-activity" element={<BaristaActivityPage />} />
          </Route>
          <Route path="/staff/products" element={<BaristaProductPage />} />
        </Route>

        {/* 3.3 HOẠT ĐỘNG THU NGÂN */}
        <Route element={<ProtectedRoute allowedRoles={["CASHIER"]} redirectTo={LOGIN_PORTALS.STAFF.path} />}>
          <Route element={<PermissionRoute required={['CASHIER_ACTIVITY']} />}>
            <Route path="/staff/cashier-activity" element={<CashierActivityPage />} />
          </Route>
          <Route element={<PermissionRoute required={['CASHIER_ACTIVITY']} />}>
            <Route path="/staff/booking-schedule" element={<CashierBookingSchedulePage />} />
          </Route>
        </Route>

        {/* 4. CỔNG CHỦ QUÁN & QUẢN LÝ */}
        <Route element={<ProtectedRoute allowedRoles={MANAGEMENT_ROLES} redirectTo={LOGIN_PORTALS.MANAGEMENT.path} />}>
          <Route path="/owner/*" element={<Navigate to="/manager/dashboard" replace />} />
          <Route element={<ManagerLayout />}>
            <Route path="/manager" element={<Navigate to="/manager/dashboard" replace />} />
            <Route path="/manager/dashboard" element={<ManagerDashboard />} />
            <Route path="/manager/profile" element={<ProfilePage />} />

            <Route path="/manager/revenue-report" element={<ManagerRevenuePage />} />
            <Route path="/manager/top-products-report" element={<ManagerTopProductsPage />} />

            <Route path="/manager/employees" element={<ManagerUserPage />} />
            <Route path="/manager/ranks" element={<ManagerUserPage />} />
            <Route path="/manager/schedules" element={<ManagerSchedulePage />} />
            <Route path="/manager/products" element={<ManagerProductPage />} />
            <Route path="/manager/vouchers" element={<ManagerVoucherPage />} />
            <Route path="/manager/feedbacks" element={<ManagerFeedbackPage />} />
            <Route path="/manager/news" element={<ManagerNewsPage />} />
            <Route path="/manager/areas-tables/:areaId?" element={<AreaTableManagementPage managementPortal />} />
            <Route element={<ProtectedRoute allowedRoles={["OWNER"]} redirectTo={LOGIN_PORTALS.MANAGEMENT.path} />}>
              <Route path="/manager/network-settings" element={<StoreNetworkSettingsPage />} />
              <Route path="/manager/audit-logs" element={<AdminAuditLogPage />} />
            </Route>
            <Route path="/manager/table-activity/:view?/:tableId?" element={<TableActivityPage managementPortal />} />
          </Route>
        </Route>

        {/* 5. CỔNG QUẢN TRỊ HỆ THỐNG (Chỉ ADMIN) */}
        <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} redirectTo={LOGIN_PORTALS.MANAGEMENT.path} />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/dashboard" element={<DashboardPage />} />
            <Route path="/admin/profile" element={<ProfilePage />} />

            <Route path="/admin/users" element={<UserManagementPage />} />
            <Route path="/admin/permissions" element={<PermissionManagementPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogPage />} />

            <Route path="/admin/products" element={<ProductManagementPage />} />
            <Route path="/admin/news" element={<NewsManagementPage />} />
            <Route path="/admin/schedules" element={<AdminSchedulePage />} />
            <Route path="/admin/areas-tables/:areaId?" element={<AreaTableManagementPage />} />
            <Route path="/admin/network-settings" element={<StoreNetworkSettingsPage />} />
            <Route path="/admin/table-activity/:view?/:tableId?" element={<TableActivityPage />} />

            <Route path="/admin/revenue-report" element={<RevenueReportPage />} />
            <Route path="/admin/top-products-report" element={<TopProductsReportPage />} />

            <Route path="/admin/vouchers" element={<VoucherManagementPage />} />
            <Route path="/admin/feedbacks" element={<FeedbackManagementPage />} />
            <Route path="/admin/ranks" element={<UserManagementPage />} />
          </Route>
        </Route>

        {/* 6. 404 / 403 */}
        <Route
          path="*"
          element={<NotFoundForbiddenPage message="Đường dẫn bạn truy cập không tồn tại hoặc bạn không đủ quyền hạn." />}
        />
        </Routes>
      </React.Suspense>
      </ActionDialogProvider>
      </WorkspaceTheme>
      </MotionConfig>
    </Router>
  );
}

export default App;
