import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, X } from 'lucide-react';
import axiosClient from '../../../api/axiosClient';
import { readSessionToken } from '../../auth/authSession';
import './customerChat.css';

const suggestions = [
  'Có món nào mới ra không?',
  'Món nào bán chạy nhất?',
  'Món nào được đánh giá cao nhất?',
  'Đặt bàn thế nào?',
];

function MoonCup() {
  return <span className="moon-chat-cup" aria-hidden="true">
    <span className="moon-chat-cup__steam"><span /><span /></span>
    <span className="moon-chat-cup__saucer" />
    <span className="moon-chat-cup__handle" />
    <span className="moon-chat-cup__body"><span className="moon-chat-cup__eyes" /></span>
    <span className="moon-chat-cup__rim" />
  </span>;
}

export default function CustomerChat({ onLogin, hidden }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const trigger = useRef(null);
  const closeButton = useRef(null);
  const transcript = useRef(null);
  const request = useRef(null);

  useEffect(() => {
    const clear = () => {
      request.current?.abort();
      request.current = null;
      setMessages([]);
      setPending(false);
    };
    const onStorageChange = (event) => {
      if (!event.key || ['token', 'access_token', 'accessToken'].includes(event.key)) clear();
    };
    window.addEventListener('authChange', clear);
    window.addEventListener('profileUpdated', clear);
    window.addEventListener('storage', onStorageChange);
    return () => {
      request.current?.abort();
      window.removeEventListener('authChange', clear);
      window.removeEventListener('profileUpdated', clear);
      window.removeEventListener('storage', onStorageChange);
    };
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, open, pending]);

  useEffect(() => {
    if (open && !hidden) closeButton.current?.focus({ preventScroll: true });
  }, [open, hidden]);

  const dismiss = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const send = async (value) => {
    const message = value.trim();
    if (!message || request.current) return;
    const controller = new AbortController();
    const token = readSessionToken();
    const canDisplay = () => !controller.signal.aborted && readSessionToken() === token;
    request.current = controller;
    setQuestion('');
    setMessages((previous) => [...previous.slice(-19), { text: message, user: true }]);
    setPending(true);
    try {
      const previousQuestion = messages.filter((entry) => entry.user || entry.publicMemo).slice(-8)
        .map((entry) => entry.user ? `Khách: ${entry.text}` : `Trợ lý: ${entry.publicMemo.slice(0, 400)}`)
        .join('\n').slice(-1800);
      const reply = await axiosClient.post('/public/chat', { message, previousQuestion }, {
        signal: controller.signal, timeout: 45000, skipSessionRedirect: true,
      });
      if (canDisplay()) setMessages((previous) => [...previous, reply]);
    } catch (error) {
      if (!canDisplay()) return;
      const expired = error.response?.status === 401;
      setMessages((previous) => [...previous, {
        text: expired ? 'Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại để tiếp tục nhé.'
          : (error.response?.data?.message || 'Chưa kết nối được với trợ lý. Bạn thử lại nhé.'),
        needsLogin: expired,
      }]);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  };

  return <div hidden={hidden} className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-[45] sm:left-6">
    <section id="moon-customer-chat" aria-labelledby="moon-customer-chat-title" aria-hidden={!open} inert={!open} data-open={open}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); dismiss(); } }}
      className="moon-chat-panel absolute bottom-full left-0 mb-3 flex h-[min(32rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[#E2CBA8] bg-[#FCF8F1] text-[#37251C] shadow-[0_18px_60px_rgba(49,30,17,0.22)]">
      <header className="flex shrink-0 items-center justify-between bg-[#352319] px-4 py-3 text-[#FFF5E5]">
        <h2 id="moon-customer-chat-title" className="flex items-center gap-2 text-sm font-semibold">
          <span className="moon-chat-avatar"><MoonCup /></span> Trợ lý MOON COFFEE
        </h2>
        <button ref={closeButton} type="button" aria-label="Đóng trò chuyện" onClick={dismiss}
          className="grid size-9 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div ref={transcript} role="log" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 text-sm">
        <p className="moon-chat-greeting w-fit max-w-[94%] rounded-2xl rounded-tl-sm bg-[#F1E5D3] px-3 py-2 font-medium">Moon kính chào quý khách</p>
        {!messages.length && <div className="flex flex-wrap gap-2">
            {suggestions.map((item) => <button key={item} type="button" onClick={() => send(item)}
              className="rounded-full border border-[#E2CBA8] px-3 py-1.5 text-left text-xs hover:bg-[#F1E5D3] focus-visible:outline-2 focus-visible:outline-amber-800">
              {item}
            </button>)}
        </div>}
        {messages.map(({ text, user, links, needsLogin, aiGenerated }, index) => <div key={index}
          className={`w-fit max-w-[94%] rounded-2xl px-3 py-2 ${user ? 'ml-auto bg-[#463021] text-[#FFF5E5]' : 'bg-[#F1E5D3]'}`}>
          <p className="whitespace-pre-wrap break-words leading-relaxed">{text}</p>
          {aiGenerated && <p className="mt-1 text-xs text-[#624424]">Tóm tắt tự động từ bảng tin</p>}
          {!!links?.length && <ul className="mt-2 space-y-1">
            {links.map(({ label, path }) => <li key={`${path}:${label}`}><Link to={path} onClick={dismiss}
              className="inline-block font-semibold text-[#674019] underline underline-offset-4">{label}</Link></li>)}
          </ul>}
          {needsLogin && <button type="button" onClick={() => { dismiss(); onLogin?.(trigger.current); }}
            className="mt-2 font-semibold text-[#674019] underline underline-offset-4">Đăng nhập</button>}
        </div>)}
        {pending && <div className="flex w-fit items-center gap-1 rounded-2xl bg-[#F1E5D3] px-3 py-3" role="status">
          <span className="mr-1 text-xs text-[#6C513D]">Đang xem thông tin của quán</span>
          {[0, 130, 260].map((delay) => <span key={delay} aria-hidden="true" style={{ animationDelay: `${delay}ms` }}
            className="size-1.5 rounded-full bg-[#906B50] motion-safe:animate-pulse" />)}
        </div>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void send(question); }}
        className="flex shrink-0 gap-2 border-t border-[#E2CBA8] bg-[#FCF8F1] p-3">
        <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500}
          aria-label="Tin nhắn cho Moon Coffee" placeholder="Nhắn cho Moon Coffee…"
          className="min-w-0 flex-1 rounded-xl border border-[#D9BD93] bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-amber-800" />
        <button type="submit" aria-label="Gửi câu hỏi" disabled={pending || !question.trim()}
          className="grid size-11 place-items-center rounded-xl bg-[#463021] text-white disabled:opacity-45">
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
    </section>
    <button ref={trigger} type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-controls="moon-customer-chat"
      aria-label={open ? 'Đóng trợ lý Moon Coffee' : 'Mở trợ lý Moon Coffee'}
      className="moon-chat-trigger pointer-events-auto grid size-12 place-items-center rounded-full border border-[#E2CBA8] bg-[#352319] shadow-lg hover:bg-[#493120] focus-visible:outline-2 focus-visible:outline-amber-800">
      <span className="moon-chat-avatar"><MoonCup /></span>
    </button>
  </div>;
}
