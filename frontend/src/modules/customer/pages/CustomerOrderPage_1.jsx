import PermissionRoute from '../../../components/PermissionRoute';
import { useParams, useSearchParams, useLocation } from 'react-router-dom';
import { QR_TABLE_STORAGE_KEY } from './order/dine-in/dineInConstants';
import { CustomerTakeawayPage } from './order/takeaway/CustomerTakeawayPage';
import { CustomerDineInPage } from './order/dine-in/CustomerDineInPage';
import React from 'react';

if (typeof window !== 'undefined' && !window.global) window.global = window;

const CustomerOrderPage_1 = ({ tableId = null, orderType = null } = {}) => {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const explicitTable = tableId ?? params.tableId ?? params.id ?? searchParams.get('tableId') ?? searchParams.get('table') ?? Object.values(params)[0];
  const saved = typeof window !== 'undefined'
    ? localStorage.getItem(QR_TABLE_STORAGE_KEY) || localStorage.getItem('smartcoffee_active_qr_table_id')
    : null;
  const activeId = explicitTable ?? saved;
  const takeaway = orderType === 'TAKEAWAY' || searchParams.get('type')?.toUpperCase() === 'TAKEAWAY' || location.pathname.toLowerCase().includes('takeaway');
  const isTakeaway = takeaway || (!explicitTable && !Number(activeId));
  return <PermissionRoute customerOnly required={[isTakeaway ? 'CUSTOMER_TAKEAWAY' : 'CUSTOMER_DINE_IN']}>
    {isTakeaway ? <CustomerTakeawayPage />
      : <CustomerDineInPage key={String(activeId ?? 'missing')} tableId={activeId} />}
  </PermissionRoute>;
};

export { CustomerOrderPage_1 as TableOrderPage };
export default CustomerOrderPage_1;
