import QuantityInput from '../../../../components/QuantityInput';
import { cartStockError } from '../../../../utils/catalogStock';
import { formatVND as formatMoneyVnd } from '../../../../utils/money';
import VoucherPickerButton from '../../../../components/VoucherPickerButton';
import React,{useState,useEffect,useRef} from 'react';
import {publicProductApi} from '../../../../api/public/publicProductApi';
import publicOrderApi from '../../../../api/public/publicOrderApi';
import {staffActivityApi} from '../../../../api/staff/staffActivityApi';
import { useProductToppings } from '../../../customer/pages/order/shared/useProductToppings';
const unwrap = r=>r?.data?.data??r?.data??r?.result??r;
const array = r=>Array.isArray(unwrap(r))?unwrap(r):[];
const fmt=n=>formatMoneyVnd(Number(n||0));
const isUnavailable = item => item.isAvailable === false || item.availableQuantity === 0;
export default function StaffCreateOrderModal({table,onClose,onCreated}){
 const [menu,setMenu]=useState([]),[cart,setCart]=useState([]),[choice,setChoice]=useState(null),[keyword,setKeyword]=useState(''),[size,setSize]=useState(''),[toppings,setToppings]=useState({}),[note,setNote]=useState(''),[qty,setQty]=useState(1),[identity,setIdentity]=useState(table?.customerEmail||table?.customerPhone||''),[voucher,setVoucher]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true); const lock=useRef(false);
 const { options: toppingOptions, loading: toppingsLoading, failed: toppingsFailed, retry: retryToppings } =
   useProductToppings(choice && !choice.isCombo && !choice.comboId ? choice : null);
 useEffect(()=>{let alive=true;Promise.all([publicProductApi.getAllProducts(),publicOrderApi.getActiveCombos()]).then(([p,c])=>{if(alive)setMenu([...array(p).filter(x=>!x.isCombo&&!x.comboId),...array(c).map(x=>({...x,isCombo:true}))]);}).catch(e=>{if(alive)setError(e?.response?.data?.message||'Không tải được thực đơn');}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[]);
 const select=p=>{setChoice(p);setSize(p.sizes?.[0]?.sizeName||p.sizes?.[0]?.name||'Tiêu chuẩn');setToppings({});setNote('');setQty(1);};
 const checkStock = (lines) => cartStockError(lines, menu.filter(item => !item.isCombo), menu.filter(item => item.isCombo));
 const add = () => {
   if (!choice) return;
   const isCombo = Boolean(choice.isCombo || choice.comboId);
   const pickedSize = choice.sizes?.find(s => (s.sizeName || s.name) === size);
   const base = Number(pickedSize?.price ?? choice.price ?? choice.comboPrice ?? 0);
   const extras = isCombo ? [] : toppingOptions.filter(t => Number(toppings[t.id]) > 0)
     .map(t => ({ toppingId: t.id, quantity: Number(toppings[t.id]), price: Number(t.price || 0) }));
   const updated = [...cart, {
     productId: isCombo ? null : choice.productId || choice.id,
     comboId: isCombo ? choice.comboId || choice.id : null,
     isCombo, sizeName: isCombo ? 'Combo' : size, note, quantity: qty, toppings: extras, name: choice.name,
     estimatedUnit: base + extras.reduce((sum, topping) => sum + topping.price * topping.quantity, 0),
   }];
   const stockError = checkStock(updated);
   setError(stockError);
   if (stockError) return;
   setCart(updated);
   setChoice(null);
 };
 const resolveCustomerId=async()=>{let customerId=table?.customerId||null;const key=identity.trim();if(key){const customers=array(await publicOrderApi.searchCustomers(key));const match=customers.find(c=>String(c.email||'').toLowerCase()===key.toLowerCase()||String(c.phone||'')===key||String(c.id)===key);if(!match)throw new Error('Không tìm thấy thành viên. Xóa thông tin tìm kiếm nếu là khách vãng lai.');customerId=match.id;}return customerId;};
 const submit=async()=>{if(lock.current||!cart.length)return;const stockError=checkStock(cart);if(stockError){setError(stockError);return;}lock.current=true;setBusy(true);setError('');try{const customerId=await resolveCustomerId();const payload={customerId,voucherCode:voucher.trim()||null,items:cart.map(({name,estimatedUnit,...i})=>({...i,toppings:i.toppings.map(({toppingId,quantity})=>({toppingId,quantity}))}))};if(table?.id)await staffActivityApi.createTableOrder(table.id,payload);else await staffActivityApi.createTakeawayOrder(payload);onCreated?.();}catch(e){setError(e?.response?.data?.message||e.message||'Không thể tạo đơn. Kiểm tra danh sách trước khi thử lại.');}finally{setBusy(false);lock.current=false;}};
 return <div className="fixed inset-0 z-[95] bg-black/60 flex items-center justify-center p-4"><div className="bg-white w-full max-w-3xl rounded-2xl p-5 max-h-[90vh] overflow-y-auto space-y-4"><div className="flex justify-between items-center"><h2 className="font-black text-lg">{table?`Gọi món ${table.tableName||table.name}`:'Tạo đơn mang về'}</h2><button disabled={busy} onClick={onClose} className="border px-3 py-2 rounded-lg">Đóng</button></div>{error&&<p className="bg-rose-50 text-rose-700 p-3 rounded-xl text-sm">{error}</p>}<div className="grid sm:grid-cols-2 gap-2"><input className="border p-2 rounded-lg" placeholder="Email/SĐT/ID thành viên (không bắt buộc)" value={identity} onChange={e=>{setIdentity(e.target.value);setVoucher("");}}/><span className="flex items-center gap-2"><VoucherPickerButton value={voucher} disabled={busy} loadOptions={async()=>staffActivityApi.getVoucherOptionsForCustomer(await resolveCustomerId())} onPick={setVoucher} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />{voucher && <button type="button" onClick={()=>setVoucher("")} className="text-xs underline">Bỏ chọn</button>}</span></div><input className="border p-2 rounded-lg w-full" placeholder="Tìm món hoặc combo" value={keyword} onChange={e=>setKeyword(e.target.value)}/><div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto">{loading?'Đang tải…':menu.filter(p=>String(p.name||'').toLowerCase().includes(keyword.toLowerCase())).map(p=><button type="button" key={`${p.isCombo?'C':'P'}-${p.comboId||p.productId||p.id}`} onClick={()=>select(p)} disabled={isUnavailable(p)} className="border rounded-xl p-2 text-left disabled:opacity-60"><strong className="block text-sm">{p.name}</strong><span className="text-xs text-amber-700">{fmt(p.price ?? p.comboPrice)}</span>{isUnavailable(p)&&<span className="block text-xs font-semibold text-rose-600">{p.isCombo?'Không khả dụng':'Hết nguyên liệu'}</span>}</button>)}</div>{choice&&<div className="border rounded-xl p-3 space-y-2"><h3 className="font-bold">{choice.name}</h3>{!choice.isCombo&&choice.sizes?.length>0&&<select className="border rounded p-2" value={size} onChange={e=>setSize(e.target.value)}>{choice.sizes.map(s=><option key={s.sizeName||s.name}>{s.sizeName||s.name}</option>)}</select>}{toppingsLoading && !toppingOptions.length && <p role="status" className="text-xs">Đang tải topping…</p>}{toppingsFailed && <p role="status" className="text-xs text-rose-600">Chưa tải được topping. <button type="button" className="underline" onClick={retryToppings}>Thử lại</button></p>}{toppingOptions.map(t=><label className="flex justify-between text-sm" key={t.id}>{t.name} +{fmt(t.price)}<QuantityInput value={toppings[t.id] || 0} min={0} max={20} label={"Số lượng " + t.name} onChange={(value) => setToppings((prev) => ({ ...prev, [t.id]: value }))} /></label>)}<input className="border p-2 rounded w-full" placeholder="Ghi chú" value={note} onChange={e=>setNote(e.target.value)}/><QuantityInput value={qty} max={Math.min(99,choice.availableQuantity??99)} onChange={setQty} /><button onClick={add} className="bg-emerald-700 text-white p-2 rounded ml-2">Thêm vào đơn</button></div>}<h3 className="font-bold">Đơn đang tạo</h3>{cart.map((i,n)=><div key={n} className="flex justify-between border-b py-2 text-sm"><span>{i.quantity} × {i.name} ({i.sizeName}) • {fmt(i.estimatedUnit*i.quantity)}</span><button onClick={()=>setCart(prev=>prev.filter((_,k)=>k!==n))} className="text-red-700">Xóa</button></div>)}<p className="text-sm">Tạm tính: <b>{fmt(cart.reduce((s,i)=>s+i.estimatedUnit*i.quantity,0))}</b> (Máy chủ tính giá cuối cùng)</p><button disabled={busy||!cart.length} onClick={submit} className="w-full bg-emerald-700 text-white p-3 rounded-xl font-bold disabled:opacity-50">{busy?'Đang gửi…':table?'Gửi tới pha chế':'Tạo đơn chờ thanh toán'}</button></div></div>;
}
