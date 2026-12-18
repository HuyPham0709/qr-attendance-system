import { useEffect, useState } from "react";
import { formatDateLabel } from "../data/event";
import { lookupTickets, resendQrEmail, listEvents, ApiError } from "../lib/api";
import type { LookupAttendeeResult, ApiEvent } from "../types";
import {
  MagnifyingGlass,
  QrCode,
  EnvelopeSimple,
  Copy,
  CheckCircle,
  Clock,
  WarningCircle,
  ArrowRight,
  ShieldCheck,
  Tag,
  MapPin,
  CalendarBlank,
  Ticket
} from "@phosphor-icons/react";

interface Props {
  eventId?: string;
  onSelectEvent?: (eventId: string) => void;
  onBack?: () => void;
}

function SuggestedEvents({ onSelectEvent }: { onSelectEvent?: (eventId: string) => void }) {
  const [events, setEvents] = useState<ApiEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    listEvents({ limit: 3 })
      .then((res) => {
        if (!cancelled) setEvents(res.data);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (events === null) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-xl bg-[#ECE8DD] animate-pulse" />
        ))}
      </div>
    );
  }

  if (events.length === 0) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {events.map((ev) => (
        <button
          key={ev._id}
          onClick={() => onSelectEvent?.(ev._id)}
          disabled={!onSelectEvent}
          className="text-left rounded-xl overflow-hidden border border-[#E2DDD0] bg-[#FFFDF7] hover:border-[#14211D] p-3.5 space-y-2 transition-all cursor-pointer shadow-xs"
        >
          <div className="font-bold text-[#14211D] text-xs line-clamp-1">{ev.name}</div>
          <div className="text-[11px] font-mono text-[#8E9893] truncate">
            {formatDateLabel(ev.startAt)}
          </div>
          <div className="text-[11px] text-[#FF5A36] font-bold flex items-center gap-1 pt-1 border-t border-[#E2DDD0]">
            Xem chi tiết <ArrowRight size={12} weight="bold" />
          </div>
        </button>
      ))}
    </div>
  );
}

export default function TicketLookup({ eventId, onSelectEvent, onBack }: Props) {
  const [email, setEmail] = useState("");
  const [ticketCode, setTicketCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<LookupAttendeeResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSearch = async () => {
    const trimmed = email.trim();
    if (!trimmed || !ticketCode.trim()) {
      setSearchError("Vui lòng nhập email và mã vé đã nhận khi đăng ký.");
      return;
    }
    setLoading(true);
    setSearchError(null);
    try {
      const data = await lookupTickets(trimmed, ticketCode.trim().toUpperCase(), eventId);
      setResults(data);
      setSearched(true);
    } catch (e) {
      if (e instanceof ApiError) {
        setSearchError(e.message);
      } else {
        setSearchError("Không thể kết nối đến máy chủ.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async (id: string, code: string) => {
    setSendingId(id);
    try {
      const result = await resendQrEmail(id, code);
      alert(result.emailSent ? "Đã gửi lại vé QR đến hòm thư của bạn." : "Máy chủ chưa cấu hình email; vui lòng liên hệ ban tổ chức.");
    } catch (e) {
      alert("Không thể gửi lại email lúc này. Vui lòng thử lại sau.");
    } finally {
      setSendingId(null);
    }
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Information Panel */}
        <div className="lg:col-span-5 bg-[#14211D] text-[#FFFDF7] rounded-3xl p-8 border border-[#20332D] space-y-6">
          <div className="w-12 h-12 rounded-xl bg-[#FF5A36] text-white flex items-center justify-center font-bold shadow-md">
            <QrCode size={28} weight="bold" />
          </div>

          <div>
            <div className="text-[11px] font-mono text-[#C7F36B] uppercase tracking-widest font-bold">
              Xác Thực &amp; Thu Hồi Vé
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
              Tra Cứu Vé Điện Tử
            </h1>
            <p className="text-xs sm:text-sm text-[#8E9893] mt-2 leading-relaxed">
              Nhập email và mã vé để kiểm tra trạng thái. Dùng “Gửi lại về Email” để nhận mã QR trong hòm thư của chủ vé.
            </p>
          </div>

          <div className="space-y-3 pt-2 text-xs text-[#8E9893] border-t border-[#20332D]">
            <div className="flex items-start gap-2.5">
              <span className="text-[#C7F36B] font-bold mt-0.5">✓</span>
              <span>QR được gửi đến email đã đăng ký, không hiển thị qua trang tra cứu công khai.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-[#C7F36B] font-bold mt-0.5">✓</span>
              <span>Mã QR được mã hóa chữ ký HMAC-SHA256, tự động cập nhật phiên bản.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-[#C7F36B] font-bold mt-0.5">✓</span>
              <span>Có thể gửi lại vé qua email khi máy chủ đã cấu hình dịch vụ thư.</span>
            </div>
          </div>
        </div>

        {/* Right Search Box & Results */}
        <div className="lg:col-span-7 space-y-6">
          {/* Search Box */}
          <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl p-6 shadow-xs space-y-3">
            <label className="block text-xs font-mono font-bold uppercase text-[#48534E]">
              Email dùng khi đăng ký vé:
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E9893]">
                  <MagnifyingGlass size={16} />
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (searched) setSearched(false);
                    if (searchError) setSearchError(null);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  placeholder="nguyenvana@gmail.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#E2DDD0] bg-[#F4F1E8] text-[#14211D] placeholder:text-[#8E9893] focus:bg-[#FFFDF7] focus:border-[#E2DDD0] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2"
                />
              </div>

              <input
                type="text"
                aria-label="Mã vé"
                value={ticketCode}
                onChange={(e) => { setTicketCode(e.target.value.toUpperCase()); setSearched(false); setSearchError(null); }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="Mã vé (ví dụ K7X9Q2)"
                maxLength={16}
                className="w-full sm:w-44 px-3 py-2.5 text-sm font-mono rounded-lg border border-[#E2DDD0] bg-[#F4F1E8] text-[#14211D] focus-visible:outline-2 focus-visible:outline-[#FF5A36]"
              />

              <button
                onClick={handleSearch}
                disabled={loading || !email.trim() || !ticketCode.trim()}
                className="px-6 py-2.5 rounded-lg bg-[#FF5A36] hover:bg-[#E84824] text-white text-xs font-mono font-bold uppercase tracking-wider transition-all disabled:opacity-50 cursor-pointer shadow-xs active:scale-[0.98]"
              >
                {loading ? "Đang tìm..." : "TRA CỨU VÉ"}
              </button>
            </div>

            {searchError && (
              <p className="text-xs text-[#C63D3D] font-medium pt-1">{searchError}</p>
            )}
          </div>

          {/* Search Results */}
          {searched && (
            <div className="space-y-4">
              {results.length === 0 ? (
                <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl p-8 text-center space-y-3">
                  <Ticket size={36} className="text-[#8E9893] mx-auto" />
                  <div className="text-base font-bold text-[#14211D]">
                    Không tìm thấy vé khớp email và mã vé này
                  </div>
                  <p className="text-xs text-[#8E9893] max-w-sm mx-auto">
                    Vui lòng kiểm tra lại địa chỉ email hoặc khám phá các sự kiện đang mở đăng ký dưới đây.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-[#14211D]">Tìm thấy {results.length} vé</span>
                    <span className="text-[#8E9893]">{email}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {results.map((r) => (
                      <div
                        key={r.id}
                        className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl p-5 shadow-xs ticket-stub relative overflow-hidden space-y-4"
                      >
                        {/* Event & Status Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E9893]">
                              Vé Sự Kiện
                            </span>
                            <h3 className="font-extrabold text-base text-[#14211D]">
                              {r.event.name}
                            </h3>
                            <div className="text-xs text-[#48534E] font-mono mt-0.5">
                              {formatDateLabel(r.event.startAt)}
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-bold border ${
                              r.status === "cancelled"
                                ? "bg-[#FCEEEE] text-[#C63D3D] border-[#C63D3D]/30"
                                : r.isCheckedIn
                                ? "bg-[#EAF6F0] text-[#16845B] border-[#16845B]/30"
                                : "bg-[#FDF4E7] text-[#C97812] border-[#C97812]/30"
                            }`}
                          >
                            {r.status === "cancelled" ? (
                              <WarningCircle size={13} weight="fill" />
                            ) : r.isCheckedIn ? (
                              <CheckCircle size={13} weight="fill" />
                            ) : (
                              <Clock size={13} weight="bold" />
                            )}
                            {r.status === "cancelled"
                              ? "ĐÃ HUỶ"
                              : r.isCheckedIn
                              ? "ĐÃ ĐIỂM DANH"
                              : "ĐÃ ĐĂNG KÝ"}
                          </span>
                        </div>

                        <div className="ticket-perforation" />

                        {/* Ticket Code & QR */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F4F1E8] p-3 rounded-xl border border-[#E2DDD0]">
                          <div className="font-mono text-xs text-[#48534E]">
                            Mã vé:{" "}
                            <strong className="text-[#14211D] tracking-wider text-sm">
                              {r.ticketCode || r.id.slice(-8).toUpperCase()}
                            </strong>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleCopyCode(r.id, r.ticketCode || r.id)}
                              className="px-2.5 py-1 text-xs font-mono rounded border border-[#E2DDD0] bg-[#FFFDF7] hover:bg-[#ECE8DD] text-[#14211D] transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <Copy size={13} />
                              {copiedId === r.id ? "Đã copy ✓" : "Copy mã"}
                            </button>

                            <button onClick={() => handleResend(r.id, r.ticketCode || '')}
                              disabled={sendingId === r.id || r.status === 'cancelled'}
                              className="px-2.5 py-1 text-xs font-mono rounded bg-[#14211D] text-[#FFFDF7] hover:bg-[#20332D] transition-colors cursor-pointer disabled:opacity-50">
                              {sendingId === r.id ? 'Đang gửi...' : 'Gửi QR qua email'}
                            </button>
                          </div>
                        </div>

                        {/* Resend Email CTA */}
                        <div className="pt-1 flex items-center justify-between text-xs text-[#8E9893] font-mono">
                          <span>Phiên bản QR: v1</span>
                          <button
                            onClick={() => handleResend(r.id, r.ticketCode || '')}
                            disabled={sendingId === r.id}
                            className="text-[#FF5A36] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                          >
                            <EnvelopeSimple size={14} />
                            {sendingId === r.id ? "Đang gửi..." : "Gửi lại về Email"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Suggested Events Section */}
          <div className="pt-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-[#8E9893] font-bold">
              {searched ? "Hoặc tham gia các sự kiện đang mở:" : "Sự kiện đang mở đăng ký:"}
            </div>
            <SuggestedEvents onSelectEvent={onSelectEvent} />
          </div>
        </div>
      </div>
    </div>
  );
}
