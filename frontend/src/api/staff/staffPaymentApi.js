import axiosClient from '../axiosClient';
import {requireId,requireSource} from './staffActivityApi';
export const staffPaymentApi = {
  confirmCash: (id,source,customer,cashReceived,expectedAmount,replacedPayPalOrderId) => axiosClient.put(`/staff/common/orders/${requireId(id)}/confirm-payment`,{
    ...customer,source:requireSource(source),paymentMethod:'CASH',cashReceived,expectedAmount,replacedPayPalOrderId,
  }),
  createPayPalQr: (id,source,customer={}) => axiosClient.post(`/staff/common/activity/orders/${requireId(id)}/paypal`,{...customer,source:requireSource(source)}),
  cancelPayPalQr: (id, paypalOrderId) => axiosClient.delete(
    `/staff/common/activity/orders/${requireId(id)}/paypal`,
    { headers: { 'X-PayPal-Order-Id': paypalOrderId } }
  ),
  getPaymentStatus: (id, paypalOrderId) => axiosClient.get(
    `/staff/common/activity/orders/${requireId(id)}/payment-status`,
    paypalOrderId ? { headers: { 'X-PayPal-Order-Id': paypalOrderId } } : undefined
  ),
};
