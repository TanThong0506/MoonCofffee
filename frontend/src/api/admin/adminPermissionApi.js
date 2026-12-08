import axiosClient from '../axiosClient';

const BASE_URL = '/admin/permissions';

const normalizePayload = (permissionIds) => {
  if (Array.isArray(permissionIds)) {
    return { permissionIds };
  }
  return permissionIds || { permissionIds: [] };
};

const adminPermissionApi = {
  getMatrix: () => {
    return axiosClient.get(`${BASE_URL}/matrix`);
  },

  updateUserPermissions: (userId, permissionIds) => {
    return axiosClient.put(
      `${BASE_URL}/users/${userId}`,
      normalizePayload(permissionIds)
    );
  },

  updateRolePermissions: (roleId, permissionIds, syncUsers = true) => {
    return axiosClient.put(
      `${BASE_URL}/roles/${roleId}`,
      normalizePayload(permissionIds),
      {
        params: { syncUsers },
      }
    );
  },

  resetUserPermissions: (userId) => {
    return axiosClient.post(`${BASE_URL}/users/${userId}/reset`);
  },
};

export default adminPermissionApi;