import React from 'react';
import { useWaiterActivity } from './waiter/useWaiterActivity';
import WaiterActivityView from './waiter/WaiterActivityView';

export default function WaiterActivityPage() {
  const state = useWaiterActivity();
  return <WaiterActivityView state={state} />;
}
