import { useId, useState } from 'react';
import { ChevronDown, Plus, Search } from 'lucide-react';
import { AdminTableCart } from './AdminTableOrderPanel';
import AdminTableOrderMenu from './AdminTableOrderMenu';
import { activityButton, primaryActivityButton } from './adminActivityUtils';

export default function AdminTakeawayComposer({ state, managementPortal, editOrder, onCancelEdit, onSaved }) {
  const {
    handleCreateTakeaway, handleAppendTakeaway, customerKeyword, setCustomerKeyword, customerSearchResults,
    setTableOrderMeta, tableOrderCart, submittingTableOrder,
  } = state;
  const [open, setOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [member, setMember] = useState(null);
  const id = useId();
  const cartId = useId();
  const memberName = member?.fullName || member?.name || member?.email;
  const draftCount = tableOrderCart.reduce((total, item) => total + item.quantity, 0);
  const composing = Boolean(editOrder) || open;

  const changeMember = (next) => {
    setMember(next);
    setSearching(false);
    setCustomerKeyword('');
    setTableOrderMeta({ voucherCode: '' });
  };

  const sendOrder = async () => {
    const saved = editOrder
      ? await handleAppendTakeaway(editOrder, tableOrderCart)
      : await handleCreateTakeaway(member?.id);
    if (saved) {
      if (!editOrder) changeMember(null);
      setOpen(false);
      setCartOpen(false);
      onSaved(saved);
    }
  };

  return (
    <div className={`space-y-2 ${composing ? 'pb-14 md:pb-0' : ''}`}>
      {editOrder ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Thêm món vào đơn #{editOrder.orderId}</h3>
          <button type="button" className={activityButton} onClick={onCancelEdit} disabled={submittingTableOrder}>Hủy thêm món</button>
        </div>
      ) : (
        <button type="button" aria-controls={id} aria-expanded={open} className={primaryActivityButton}
          onClick={() => setOpen((value) => !value)}>
          {open ? <ChevronDown size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          Tạo đơn mang về
        </button>
      )}
      <div id={id} inert={!composing} className="activity-disclosure" data-open={composing}>
        <div className="activity-disclosure-body">
          <div className="staff-table-order-layout takeaway-composer rounded-xl border border-slate-800 bg-slate-900">
            <AdminTableOrderMenu state={state} />
            <aside className={`staff-table-bills min-w-0 rounded-xl border border-slate-800 bg-slate-900 ${managementPortal ? 'staff-table-bills--manager' : ''}`}>
              <button type="button" aria-controls={cartId} aria-expanded={cartOpen}
                onClick={() => setCartOpen((shown) => !shown)}
                className="staff-table-bills-toggle min-h-12 w-full items-center justify-between gap-2 px-3 text-sm font-bold">
                <span>{editOrder ? 'Món thêm' : 'Đơn đang tạo'}{draftCount > 0 && ` (${draftCount} món)`}</span>
                <ChevronDown size={17} aria-hidden="true" className={cartOpen ? 'rotate-180' : ''} />
              </button>
              <div id={cartId} className="activity-disclosure activity-desktop-open" data-open={cartOpen}>
                <div className="activity-disclosure-body">
                  <div className="staff-table-bills-body max-h-[50dvh] space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
                    {!editOrder && <><div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="break-words text-sm font-semibold text-slate-100">{memberName || 'Khách vãng lai'}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={activityButton} aria-expanded={searching}
                          disabled={submittingTableOrder} onClick={() => {
                            setSearching((value) => !value);
                            setCustomerKeyword('');
                          }}>
                          <Search size={15} aria-hidden="true" /> {member ? 'Đổi khách' : 'Gắn khách'}
                        </button>
                        {member && <button type="button" className={activityButton} disabled={submittingTableOrder}
                          onClick={() => changeMember(null)}>Bỏ chọn</button>}
                      </div>
                    </div>
                    <div inert={!searching} className="activity-disclosure" data-open={searching}>
                      <div className="activity-disclosure-body">
                        <div className="space-y-1.5">
                          <input type="search" value={customerKeyword} onChange={(event) => setCustomerKeyword(event.target.value)}
                            aria-label="Tìm khách cho đơn mang về" placeholder="Tên, email hoặc số điện thoại"
                            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100" />
                          {customerSearchResults.map((customer) => (
                            <button key={customer.id} type="button" disabled={submittingTableOrder} onClick={() => changeMember(customer)}
                              className="block w-full break-words rounded-lg px-3 py-2 text-left text-sm text-slate-100 hover:bg-slate-800">
                              {customer.fullName || customer.name || customer.email}
                              {customer.phone && <span className="ml-2 text-xs text-slate-400">{customer.phone}</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div></>}
                    <AdminTableCart state={state} customerId={member?.id ?? null} onSubmit={sendOrder} showVoucher={!editOrder}
                      submitLabel={editOrder ? 'Thêm vào đơn' : 'Tạo đơn'} />
                    {draftCount === 0 && <p className="text-sm text-slate-400">Chọn món hoặc combo.</p>}
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
