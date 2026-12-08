import React from 'react';
import StaffPayPalQrModal from '../../../staff/pages/shared/StaffPayPalQrModal';


export default function AdminPayPalView({state}) {
 const { staffPayment } = state;
 return (<>
<StaffPayPalQrModal flow={staffPayment} />
 </>);
}
