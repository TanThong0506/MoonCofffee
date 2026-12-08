export const getFallbackWaiterId = () => {
  try {
    const storedUser =
      localStorage.getItem('user_info') || localStorage.getItem('user');
    if (!storedUser) return null;
    const parsed = JSON.parse(storedUser);
    return (
      parsed?.id ||
      parsed?.userId ||
      parsed?.staffId ||
      parsed?.user?.id ||
      parsed?.user?.userId ||
      null
    );
  } catch {
    return null;
  }
};

export const normalizeStaffId = (rawId) =>
  rawId && typeof rawId !== 'object' ? rawId : null;

export const appendCustomerParams = (params, customerOrEmail) => {
  if (!customerOrEmail) return;

  if (typeof customerOrEmail === 'string') {
    const trimmed = customerOrEmail.trim();
    if (trimmed) {
      params.append('customerEmail', trimmed);
    }
    return;
  }

  if (typeof customerOrEmail === 'number') {
    params.append('customerId', customerOrEmail);
    return;
  }

  if (typeof customerOrEmail === 'object') {
    const cId = customerOrEmail.customerId ?? customerOrEmail.id;
    const cEmail = customerOrEmail.customerEmail ?? customerOrEmail.email;
    const cPhone = customerOrEmail.customerPhone ?? customerOrEmail.phone;

    if (cId) params.append('customerId', cId);
    if (cEmail && String(cEmail).trim()) {
      params.append('customerEmail', String(cEmail).trim());
    }
    if (cPhone && String(cPhone).trim()) {
      params.append('customerPhone', String(cPhone).trim());
    }
  }
};

