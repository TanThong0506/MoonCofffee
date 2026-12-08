import React from 'react';
import { useCashierActivity } from './cashier/useCashierActivity';
import CashierActivityView from './cashier/CashierActivityView';

export default function CashierActivityPage() {
  const state = useCashierActivity();
  return <CashierActivityView state={state} />;
}
