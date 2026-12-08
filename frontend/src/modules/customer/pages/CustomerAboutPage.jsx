import { STORE_NAME } from '../../../config/storeBrand';
import { useEffect } from 'react';
import { CalendarDays, Coffee, QrCode, ShoppingBag } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import MediaImage from '../../../components/MediaImage';
import shopImage from '../../../assets/about/coffee-and-chill.webp';
import bookingImage from '../../../assets/about/booking.webp';
import dineInImage from '../../../assets/about/dine-in.webp';
import takeawayImage from '../../../assets/about/takeaway.webp';

const guides = [
  {
    id: 'dat-ban',
    title: 'Đặt bàn trước',
    summary: 'Chọn bàn cho buổi hẹn của bạn.',
    icon: CalendarDays,
    image: bookingImage,
    alt: 'Bàn hai người với hai tách cà phê cạnh cửa sổ',
    steps: [
      ['Chọn ngày và giờ', 'Mở trang Đặt bàn, chọn khung giờ và điền số khách.'],
      ['Chọn khu vực và bàn', 'Xem các bàn còn trống trong khung giờ đó. Bạn có thể chọn thêm đồ uống nếu muốn.'],
      ['Gửi yêu cầu và theo dõi', 'Nếu có món đặt trước, bạn có thể trả tại quán hoặc trả trước bằng PayPal. Theo dõi trạng thái trên trang Đặt bàn và báo nhân viên khi đến.'],
    ],
    action: { to: '/booking', label: 'Mở trang đặt bàn' },
  },
  {
    id: 'goi-mon-tai-ban',
    title: 'Gọi món tại bàn',
    summary: 'Quét mã QR ngay tại chỗ ngồi.',
    icon: QrCode,
    image: dineInImage,
    alt: 'Khách dùng điện thoại quét mã QR minh họa bên ly cà phê đá',
    caption: 'Ảnh minh họa. Hãy dùng mã QR trên bàn của bạn.',
    steps: [
      ['Mở trang của bàn', 'Dùng camera điện thoại quét mã QR trên bàn hoặc nhờ nhân viên gọi món giúp.'],
      ['Chọn món rồi gửi', 'Chọn đồ uống, kích cỡ và ghi chú nếu cần. Kiểm tra giỏ rồi bấm gọi món.'],
      ['Theo dõi và thanh toán', 'Xem trạng thái món và hóa đơn trên trang của bàn. Thanh toán qua PayPal hoặc nhờ thu ngân xác nhận khi trả tiền mặt.'],
    ],
  },
  {
    id: 'goi-mon-mang-ve',
    title: 'Gọi món mang về',
    summary: 'Đặt tại quán và nhận món mang đi.',
    icon: ShoppingBag,
    image: takeawayImage,
    alt: 'Nhân viên trao hai ly cà phê mang về cho khách tại quầy',
    steps: [
      ['Mở trang mang về khi ở quán', 'Kết nối Wi-Fi của quán rồi mở trang Gọi món mang về.'],
      ['Gửi đơn và chờ nhân viên xác nhận', 'Chọn món, kiểm tra giỏ rồi gửi đơn. Sau khi đơn được xác nhận, chọn trả tiền mặt tại quầy hoặc qua PayPal.'],
      ['Theo dõi đến khi nhận món', 'Xem trạng thái đơn trên điện thoại và nhận đồ uống từ nhân viên khi món đã sẵn sàng.'],
    ],
    action: { to: '/order/takeaway', label: 'Mở trang gọi món mang về' },
  },
];


export default function CustomerAboutPage() {
  const { hash, key } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const section = document.getElementById(hash.slice(1));
    if (!section) return;
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash, key]);

  return (
    <div className="coffee-customer-page">
      <div className="coffee-customer-frame">
        <section aria-labelledby="about-title" className="coffee-about-hero overflow-hidden rounded-3xl bg-[#36271f] text-[#fff6e8] lg:grid lg:grid-cols-[0.85fr_1.15fr]">
          <div className="flex flex-col items-start justify-center px-6 py-10 sm:px-10 sm:py-14 lg:px-12">
            <p className="mb-4 flex items-center gap-2.5 text-sm font-medium text-[#e4bc83]"><Coffee size={18} aria-hidden="true" /> Quán cà phê ở Đà Nẵng</p>
            <h1 id="about-title" className="coffee-customer-title">{STORE_NAME}</h1>
            <p className="mt-5 max-w-[34ch] text-base leading-relaxed text-[#f0dec8] sm:mt-7 sm:text-lg">Ghé quán để hẹn bạn bè, nghỉ chân cùng một tách cà phê hay chọn một ly mang theo cho ngày bận rộn.</p>
            <Link to="/about#huong-dan" className="mt-7 inline-flex min-h-11 items-center gap-3 rounded-full bg-[#f1d5aa] px-5 py-2.5 text-sm font-bold text-[#39281e] transition-colors hover:bg-[#ffe8c3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffe8c3] sm:mt-9">
              Xem hướng dẫn
            </Link>
          </div>
          <figure className="relative min-w-0">
            <MediaImage src={shopImage} alt="Không gian quán cà phê với nội thất gỗ, ghế mây và ánh nắng" width={1536} height={1024} loading="eager" fetchPriority="high" className="h-full min-h-56 w-full object-cover lg:absolute lg:inset-0" />
            <figcaption className="absolute right-3 bottom-3 rounded-full bg-[#2c2019]/85 px-3 py-1 text-xs text-[#fff7ea]">Ảnh minh họa</figcaption>
          </figure>
        </section>

        <section id="huong-dan" tabIndex={-1} aria-labelledby="about-guides" className="scroll-mt-28 pt-12 focus:outline-none sm:pt-17">
          <h2 id="about-guides" className="coffee-customer-heading">Bạn muốn làm gì?</h2>
          <nav aria-label="Hướng dẫn sử dụng tại quán" className="mt-5 grid gap-3 sm:mt-6 sm:grid-cols-3">
            {guides.map(({ id, title, summary, icon: Icon }) => (
              <Link key={id} to={`/about#${id}`} aria-current={hash === `#${id}` ? 'location' : undefined} className="coffee-customer-surface flex min-w-0 items-center gap-3 p-3.5 transition-colors hover:border-[#a37d49] lg:p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#efe2ca] text-[#79532c]"><Icon size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[#695649]">{summary}</span>
                </span>
              </Link>
            ))}
          </nav>
        </section>

        <div className="mt-7 space-y-7 sm:mt-9 sm:space-y-9">
          {guides.map((guide, index) => {
            return (
              <section id={guide.id} key={guide.id} tabIndex={-1} aria-labelledby={`${guide.id}-title`} className="coffee-customer-surface grid scroll-mt-28 overflow-hidden focus:outline-none lg:grid-cols-2">
                <figure className={`relative aspect-[3/2] min-w-0 overflow-hidden bg-[#efe2ca] lg:aspect-auto ${index % 2 ? 'lg:order-2' : ''}`}>
                  <MediaImage src={guide.image} alt={guide.alt} width={1536} height={1024} className="absolute inset-0 size-full object-cover" />
                  {guide.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-[#2c2019]/85 px-4 py-2 text-xs text-[#fff7ea]">{guide.caption}</figcaption>}
                </figure>

                <div className="min-w-0 p-5 sm:p-8 lg:p-10">
                  <h2 id={`${guide.id}-title`} className="coffee-customer-heading">{guide.title}</h2>
                  <ol className="mt-5 list-decimal space-y-3.5 pl-5 marker:font-semibold marker:text-[#79532c] sm:mt-6">
                    {guide.steps.map(([title, description]) => (
                      <li key={title} className="pl-1.5">
                        <h3 className="text-sm font-bold sm:text-base">{title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#655347]">{description}</p>
                      </li>
                    ))}
                  </ol>

                  {guide.action && <Link to={guide.action.to} className="coffee-customer-pill coffee-customer-primary mt-6">{guide.action.label}</Link>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
