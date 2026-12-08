import { PaymentErrorBanner } from '../order/payment/PaymentErrorBanner';
import React from 'react';


export default function BookingPaymentBanner({ model }) {
  const { paymentErrorBanner, setPaymentErrorBanner } = model;
  return (
<>
{paymentErrorBanner && (
          <div className="max-w-4xl mx-auto mb-6">
            <PaymentErrorBanner
              banner={paymentErrorBanner}
              onClose={() => setPaymentErrorBanner(null)}
            />
          </div>
        )}
</>
  );
}
