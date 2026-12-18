import { useEffect, useState } from "react";
import { listEvents, ApiError } from "../lib/api";
import { formatDateLabel } from "../data/event";
import type { ApiEvent } from "../types";
import {
  CalendarBlank,
  MapPin,
  Ticket,
  ArrowRight,
  ShieldCheck,
  QrCode,
  Sparkle,
  WarningCircle,
  Tag
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { SafeImage } from "../components/SafeImage";
import { DEFAULT_EVENT_FALLBACK } from "../lib/media";

interface Props {
  onSelectEvent: (eventId: string) => void;
  onGoToLookup: () => void;
}

function statusBadge(event: ApiEvent) {
  if (new Date(event.endAt).getTime() <= Date.now()) {
    return { label: "ĐÃ KẾT THÚC", cls: "bg-[#48534E] text-[#FFFDF7] border-transparent" };
  }
  const status = event.status;
  if (status === "ongoing") {
    return {
      label: "ĐANG DIỄN RA",
      cls: "bg-[#C7F36B] text-[#14211D] border-[#14211D]/20",
    };
  }
  return {
    label: "SẮP DIỄN RA",
    cls: "bg-[#14211D] text-[#FFFDF7] border-transparent",
  };
}

function EventCard({ event, onClick }: { event: ApiEvent; onClick: () => void }) {
  const badge = statusBadge(event);
  const ended = new Date(event.endAt).getTime() <= Date.now();

  return (
    <div
      onClick={onClick}
      className="group relative bg-[#FFFDF7] border border-[#E2DDD0] hover:border-[#14211D] rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col"
    >
      {/* Banner / Poster */}
      <div className="relative w-full aspect-[16/10] overflow-hidden bg-[#ECE8DD]">
        {event.banner ? (
          <SafeImage
            src={event.banner}
            fallbackSrc={DEFAULT_EVENT_FALLBACK}
            alt={event.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full bg-[#E2DDD0] flex items-center justify-center text-[#8E9893]">
            <Ticket size={48} weight="thin" />
          </div>
        )}

        {/* Status Pill */}
        <span
          className={`absolute top-3 left-3 text-[11px] font-mono font-bold px-3 py-1 rounded-md border shadow-xs ${badge.cls}`}
        >
          {badge.label}
        </span>

        {event.tags && event.tags.length > 0 && (
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
            {event.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#14211D]/80 text-[#FFFDF7] backdrop-blur-xs"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-5 flex flex-col gap-3 flex-1">
        <div>
          <h3 className="font-extrabold text-[#14211D] text-lg leading-snug group-hover:text-[#FF5A36] transition-colors line-clamp-2">
            {event.name}
          </h3>
          {event.description && (
            <p className="text-[#48534E] text-xs leading-relaxed line-clamp-2 mt-1.5">
              {event.description}
            </p>
          )}
        </div>

        {/* Perforated Divider */}
        <div className="ticket-perforation my-1" />

        {/* Metadata Strip */}
        <div className="space-y-2 text-xs font-mono text-[#48534E]">
          <div className="flex items-center gap-2">
            <CalendarBlank size={15} weight="bold" className="text-[#FF5A36] shrink-0" />
            <span className="truncate">{formatDateLabel(event.startAt)}</span>
          </div>

          {event.location?.address && (
            <div className="flex items-center gap-2 text-[#8E9893]">
              <MapPin size={15} weight="bold" className="text-[#14211D] shrink-0" />
              <span className="truncate">{event.location.address}</span>
            </div>
          )}
        </div>

        {/* Action Button */}
        <div className="mt-auto pt-3 flex items-center justify-between text-xs font-bold text-[#14211D] border-t border-[#E2DDD0]">
          <span className="text-[#FF5A36] group-hover:translate-x-1 transition-transform flex items-center gap-1">
            {ended ? 'Xem sự kiện' : 'Chọn vé & Đăng ký'} <ArrowRight size={14} weight="bold" />
          </span>
          <span className="text-[11px] font-mono text-[#8E9893]">QR ký số</span>
        </div>
      </div>
    </div>
  );
}

export default function Home({ onSelectEvent, onGoToLookup }: Props) {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listEvents();
      setEvents(res.data);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
      } else {
        setError("Không thể kết nối đến máy chủ sự kiện.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Editorial Asymmetric Hero Masthead */}
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="bg-[#14211D] text-[#FFFDF7] rounded-3xl p-6 sm:p-10 lg:p-12 relative overflow-hidden border border-[#20332D]"
      >
        {/* Subtle grid pattern */}
        <div
          className="absolute inset-0 opacity-4"
          style={{
            backgroundImage: "linear-gradient(#C7F36B 1px, transparent 1px), linear-gradient(to right, #C7F36B 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Headline */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#20332D] border border-[#2B4039] text-[#C7F36B] text-xs font-mono font-bold uppercase tracking-wider">
              <Sparkle size={15} weight="fill" />
              Sự Kiện Trực Tiếp 2026
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
              Vé Điện Tử Thông Minh &amp; Soát Vé Tức Thời
            </h1>

            <p className="text-sm sm:text-base text-[#8E9893] leading-relaxed max-w-xl">
              Nền tảng đăng ký và nhận thẻ vé QR được ký để kiểm tra tại cổng.
              Điểm danh mượt mà, lưu trữ ngoại tuyến và bảo mật mã hóa cao cấp.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={onGoToLookup}
                className="px-5 py-3 rounded-xl bg-[#FF5A36] hover:bg-[#E84824] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
              >
                <QrCode size={18} weight="bold" />
                Tra Cứu Vé Đã Mua
              </button>

              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#1E2E29] border border-[#2B4039] text-xs font-mono text-[#8E9893]">
                <ShieldCheck size={18} className="text-[#C7F36B]" />
                AES-256 + HMAC Verified
              </div>
            </div>
          </div>

          {/* Right Ticket Stub Visual */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-sm bg-[#FFFDF7] text-[#14211D] rounded-2xl p-6 shadow-2xl border border-[#E2DDD0] relative ticket-stub">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2DDD0]">
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#8E9893]">
                  Digital Event Pass
                </div>
                <div className="px-2 py-0.5 rounded bg-[#C7F36B] text-[#14211D] font-mono text-[10px] font-extrabold uppercase">
                  Verified
                </div>
              </div>

              <div className="py-4 space-y-1">
                <div className="text-base font-extrabold tracking-tight">TECH SUMMIT 2026</div>
                <div className="text-xs text-[#8E9893] font-mono">Hội Nghị Công Nghệ &amp; AI</div>
              </div>

              <div className="ticket-perforation my-2" />

              <div className="py-3 grid grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <div className="text-[#8E9893] text-[10px] uppercase">Cổng vào</div>
                  <div className="font-bold text-[#14211D]">GATE 01 - MAIN</div>
                </div>
                <div>
                  <div className="text-[#8E9893] text-[10px] uppercase">Phiên bản</div>
                  <div className="font-bold text-[#14211D]">SIGNED QR PASS</div>
                </div>
              </div>

              <div className="pt-2 text-center">
                <div className="p-3 bg-white border border-[#E2DDD0] rounded-xl inline-block mx-auto">
                  <div className="w-24 h-24 bg-[#14211D] rounded flex items-center justify-center text-[#C7F36B]">
                    <QrCode size={64} weight="bold" />
                  </div>
                </div>
                <div className="text-[10px] font-mono text-[#8E9893] mt-2">
                  Mã vé có chữ ký xác thực
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Events Section */}
      <div className="space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2DDD0]">
          <div>
            <h2 className="text-xl font-black text-[#14211D] tracking-tight flex items-center gap-2">
              <Tag size={20} className="text-[#FF5A36]" />
              Danh Sách Sự Kiện
            </h2>
            <p className="text-xs text-[#8E9893] font-mono mt-0.5">
              Xem lịch trình và chọn vé khi sự kiện còn mở đăng ký
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#14211D] px-2.5 py-1 bg-[#FFFDF7] border border-[#E2DDD0] rounded-md">
            {events.length} Sự kiện
          </span>
        </div>

        {/* Loading Skeleton */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl overflow-hidden p-4 space-y-4 animate-pulse"
              >
                <div className="w-full aspect-[16/10] bg-[#ECE8DD] rounded-xl" />
                <div className="h-5 bg-[#ECE8DD] rounded w-3/4" />
                <div className="h-4 bg-[#ECE8DD] rounded w-1/2" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="p-8 bg-[#FCEEEE] border border-[#C63D3D]/30 rounded-2xl text-center space-y-3 max-w-md mx-auto">
            <WarningCircle size={32} className="text-[#C63D3D] mx-auto" />
            <div className="text-sm font-bold text-[#C63D3D]">{error}</div>
            <button
              onClick={load}
              className="px-4 py-2 bg-[#14211D] text-white rounded-lg text-xs font-mono font-bold cursor-pointer"
            >
              Thử lại kết nối
            </button>
          </div>
        )}

        {/* Event Grid */}
        {!loading && !error && events.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <EventCard
                key={event._id}
                event={event}
                onClick={() => onSelectEvent(event._id)}
              />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && events.length === 0 && (
          <div className="p-12 bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl text-center space-y-3">
            <Ticket size={40} className="text-[#8E9893] mx-auto" />
            <div className="text-sm font-bold text-[#14211D]">Chưa có sự kiện nào được công bố</div>
            <p className="text-xs text-[#8E9893]">
              Vui lòng quay lại sau hoặc liên hệ ban tổ chức để biết thêm chi tiết.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
