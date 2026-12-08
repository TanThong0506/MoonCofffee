export default function PermissionDenied({ message = 'Tài khoản của bạn không thể sử dụng chức năng này.' }) {
  return (
    <section role="alert" className="mx-auto my-6 max-w-xl rounded-2xl border border-[#e3cbb0] bg-[#fffbf5] px-5 py-6 text-[#573821]">
      <h1 className="text-lg font-bold">Quyền truy cập</h1>
      <p className="mt-1 text-sm">{message}</p>
    </section>
  );
}
