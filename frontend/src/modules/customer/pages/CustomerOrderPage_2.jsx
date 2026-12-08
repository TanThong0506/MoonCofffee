import { CustomerTakeawayPage } from './order/takeaway/CustomerTakeawayPage';

if (typeof window !== 'undefined' && !window.global) window.global = window;

export { CustomerTakeawayPage as TakeawayOrderPage };
export default CustomerTakeawayPage;
