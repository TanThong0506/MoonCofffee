import axiosClient from "./axiosClient";

export const auditLogApi = {
  // 1. Lấy thông báo cá nhân và nhật ký tồn kho nếu tài khoản thuộc bộ phận quản lý
  getMyActivities: (page = 0, size = 15) => {
    const query = typeof page === "object" ? page : { page, size };
    return axiosClient.get("/audit-logs/my", {
      params: {
        page: query.page ?? 0,
        size: query.size ?? 15,
      },
    });
  },

  // 2. Tra cứu toàn bộ Audit Log hệ thống (Chỉ ADMIN & OWNER)
  getAdminLogs: ({ targetTable, action, keyword, fromDate, toDate, page = 0, size = 20 } = {}) => {
    return axiosClient.get("/admin/audit-logs", {
      params: {
        targetTable: targetTable?.trim() || undefined,
        action: action?.trim() || undefined,
        keyword: keyword?.trim() || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        size,
      },
    });
  },

  archiveOldLogs: (days = 30) => {
    return axiosClient.delete("/admin/audit-logs/cleanup", {
      params: { days },
    });
  },

  listArchives: () => axiosClient.get("/admin/audit-logs/archives"),
  getArchive: async (name) => {
    try {
      return await axiosClient.get(`/admin/audit-logs/archives/${encodeURIComponent(name)}`, {
        responseType: "blob",
      });
    } catch (error) {
      const body = error.response?.data;
      if (body instanceof Blob) {
        error.response.data = await body.text();
      }
      throw error;
    }
  },
};

export default auditLogApi;
