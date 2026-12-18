import { useState } from 'react';
import { Tabs } from 'radix-ui';
import {
  CalendarBlank,
  Clock,
  MapPin,
  Users,
  CheckCircle,
  Ticket,
  ArrowRight,
  ShieldCheck,
  CaretDown,
  Minus,
  Plus,
  Info,
  Sparkle
} from '@phosphor-icons/react';
import CountdownTimer from '../components/CountdownTimer';
import { SafeImage } from '../components/SafeImage';
import { resolveMediaUrl, DEFAULT_EVENT_FALLBACK } from '../lib/media';
import { SPEAKERS, FAQS, formatDateLabel, formatTimeRangeLabel } from '../data/event';
import type { ApiEvent, ApiTicketType, TicketCounts } from '../types';

interface Props {
  event: ApiEvent;
  ticketTypes: ApiTicketType[];
  tickets: TicketCounts;
  onTicketsChange: (t: TicketCounts) => void;
  onBuyTickets: () => void;
}

type TabKey = 'agenda' | 'speakers' | 'rules' | 'faq';

function formatNaturalPrice(prices: number[]): string {
  if (!prices || prices.length === 0) return 'Đang cập nhật';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) {
    return min === 0 ? 'Miễn phí' : `${min.toLocaleString('vi-VN')} ₫`;
  }
  const minText = min === 0 ? 'miễn phí' : `${min.toLocaleString('vi-VN')} ₫`;
  const maxText = `${max.toLocaleString('vi-VN')} ₫`;
  return `Từ ${minText} đến ${maxText}`;
}

export default function EventDetail({
  event,
  ticketTypes,
  tickets,
  onTicketsChange,
  onBuyTickets
}: Props) {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const totalTickets = Object.values(tickets).reduce((s, v) => s + v, 0);
  const totalPrice = ticketTypes.reduce((s, t) => s + t.price * (tickets[t._id] || 0), 0);
  const prices = ticketTypes.map((t) => t.price);
  const priceDisplay = formatNaturalPrice(prices);
  const salesClosed = new Date(event.endAt).getTime() <= Date.now();

  const handleQtyChange = (ticketId: string, delta: number, maxQty: number) => {
    const current = tickets[ticketId] || 0;
    const next = current + delta;
    if (next < 0 || next > maxQty) return;
    onTicketsChange({ ...tickets, [ticketId]: next });
  };

  return (
    <div className="min-h-screen bg-[#F4F1E8] text-[#14211D]">
      {/* 1. HERO BANNER */}
      <section className="relative w-full bg-[#14211D] border-b border-[#E2DDD0]">
        <div className="relative max-w-6xl mx-auto">
          <div className="relative w-full h-[280px] sm:h-[340px] lg:h-[400px] overflow-hidden">
            {event.videoUrl ? (
              <video
                key={event.videoUrl}
                autoPlay
                loop
                muted
                playsInline
                poster={resolveMediaUrl(event.banner)}
                className="w-full h-full object-cover"
              >
                <source src={event.videoUrl} type="video/mp4" />
              </video>
            ) : (
              <SafeImage
                src={event.banner}
                alt={event.name}
                fallbackSrc={DEFAULT_EVENT_FALLBACK}
                className="w-full h-full object-cover"
              />
            )}
            {/* Lớp phủ tối gradient tinh tế để text dễ đọc */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#14211D] via-[#14211D]/60 to-transparent" />
          </div>

          {/* Hero Content Overlay */}
          <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 lg:p-10">
            {event.tags && event.tags.length > 0 && (
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider bg-[#FF5A36] text-[#FFFDF7] px-2.5 py-0.5 rounded"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#FFFDF7] tracking-tight leading-tight">
              {event.name}
            </h1>
            {event.description && (
              <p className="text-[#E2DDD0] text-sm sm:text-base lg:text-lg mt-2 max-w-3xl line-clamp-2">
                {event.description}
              </p>
            )}
            {event.organizerInfo?.name && (
              <div className="flex items-center gap-2.5 mt-3 text-xs sm:text-sm text-[#E2DDD0]">
                <span className="font-mono text-[#C7F36B] uppercase tracking-wider">Tổ chức bởi</span>
                <span className="font-bold text-[#FFFDF7]">{event.organizerInfo.name}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. MAIN CONTENT GRID (2 CỘT TRÊN DESKTOP) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* CỘT TRÁI (8 CỘT): FACTS, HIGHLIGHTS, TICKETS, TABS */}
          <div className="lg:col-span-8 space-y-8">
            {/* Facts Panel */}
            <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-5 sm:p-6 shadow-sm">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#6B8A7D] mb-4 flex items-center gap-1.5">
                <Info size={16} className="text-[#FF5A36]" /> Thông tin ca trực sự kiện
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-start gap-3 p-3.5 bg-[#F4F1E8]/60 border border-[#E2DDD0] rounded-lg">
                  <div className="w-10 h-10 rounded-lg bg-[#14211D] text-[#C7F36B] flex items-center justify-center flex-shrink-0">
                    <CalendarBlank size={20} weight="bold" />
                  </div>
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#6B8A7D]">Ngày tổ chức</p>
                    <p className="font-bold text-sm sm:text-base text-[#14211D]">{formatDateLabel(event.startAt)}</p>
                    <p className="text-xs text-[#6B8A7D] flex items-center gap-1 mt-0.5">
                      <Clock size={12} /> {formatTimeRangeLabel(event.startAt, event.endAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 bg-[#F4F1E8]/60 border border-[#E2DDD0] rounded-lg">
                  <div className="w-10 h-10 rounded-lg bg-[#14211D] text-[#FF5A36] flex items-center justify-center flex-shrink-0">
                    <MapPin size={20} weight="bold" />
                  </div>
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#6B8A7D]">Địa điểm soát vé</p>
                    <p className="font-bold text-sm text-[#14211D] leading-snug">
                      {event.location?.address || 'Địa điểm đang cập nhật'}
                    </p>
                    {event.location?.geoFenceRadiusMeters && (
                      <span className="inline-block mt-1 text-[10px] font-mono bg-[#14211D] text-[#C7F36B] px-1.5 py-0.5 rounded">
                        Geo-fence {event.location.geoFenceRadiusMeters}m
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Highlights */}
            {event.highlights && event.highlights.length > 0 && (
              <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-5 sm:p-6 shadow-sm">
                <h3 className="text-base font-bold text-[#14211D] mb-4 flex items-center gap-2">
                  <Sparkle size={18} weight="fill" className="text-[#FF5A36]" />
                  Điểm nổi bật của chương trình
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {event.highlights.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F4F1E8]/60 border border-[#E2DDD0]/80 text-sm"
                    >
                      <CheckCircle size={18} weight="fill" className="text-[#16A34A] flex-shrink-0 mt-0.5" />
                      <span className="text-[#14211D] leading-relaxed">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Ticket Selector (Ticket Stubs) */}
            <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-5 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4 border-b border-[#E2DDD0] pb-3">
                <div>
                  <h3 className="text-lg font-black text-[#14211D] flex items-center gap-2">
                    <Ticket size={20} weight="fill" className="text-[#FF5A36]" />
                    Chọn Hạng Vé
                  </h3>
                  <p className="text-xs text-[#6B8A7D]">Tối đa 5 vé mỗi hạng trong một lượt đặt</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-[#6B8A7D]">Đơn giá niêm yết</span>
                  <p className="font-mono font-bold text-sm text-[#FF5A36]">{priceDisplay}</p>
                </div>
              </div>

              {salesClosed ? (
                <div className="p-6 text-center text-sm text-[#6B8A7D] bg-[#F4F1E8] rounded-lg">Sự kiện đã kết thúc. Không thể đăng ký thêm vé.</div>
              ) : ticketTypes.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#6B8A7D] bg-[#F4F1E8] rounded-lg">
                  Sự kiện hiện chưa mở bán hạng vé nào. Vui lòng quay lại sau.
                </div>
              ) : (
                <div className="space-y-4">
                  {ticketTypes.map((ticket) => {
                    const unlimited = ticket.quantityLimit == null;
                    const available = unlimited ? Infinity : ticket.quantityLimit! - ticket.quantitySold;
                    const soldOut = !unlimited && available <= 0;
                    const maxQty = Math.min(unlimited ? 5 : available, 5);
                    const qty = tickets[ticket._id] || 0;

                    return (
                      <div
                        key={ticket._id}
                        className={`ticket-option relative rounded-xl border p-4 sm:p-5 transition-all ${
                          soldOut
                            ? 'bg-[#E2DDD0]/30 border-[#E2DDD0] opacity-60'
                            : qty > 0
                            ? 'bg-[#FFFDF7] border-[#FF5A36] ring-1 ring-[#FF5A36] shadow-sm'
                            : 'bg-[#FFFDF7] border-[#E2DDD0] hover:border-[#14211D]'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-base text-[#14211D]">{ticket.name}</h4>
                              {soldOut ? (
                                <span className="text-[10px] font-mono font-bold bg-[#E2DDD0] text-[#14211D] px-2 py-0.5 rounded">
                                  HẾT VÉ
                                </span>
                              ) : (
                                <span className="ticket-availability-badge text-[10px] font-mono font-bold bg-[#C7F36B] text-[#14211D] px-2 py-0.5 rounded">
                                  {unlimited ? 'KHÔNG GIỚI HẠN' : `CÒN ${available} VÉ`}
                                </span>
                              )}
                            </div>
                            {ticket.description && (
                              <p className="text-xs sm:text-sm text-[#6B8A7D] mt-1 leading-relaxed">
                                {ticket.description}
                              </p>
                            )}
                            {ticket.perks && ticket.perks.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-2.5">
                                {ticket.perks.map((perk, i) => (
                                  <span
                                    key={i}
                                    className="text-[11px] font-mono bg-[#F4F1E8] border border-[#E2DDD0] text-[#14211D] px-2 py-0.5 rounded"
                                  >
                                    ✓ {perk}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#E2DDD0]">
                            <div className="text-left sm:text-right">
                              <p className="font-mono font-bold text-lg text-[#14211D]">
                                {ticket.price === 0 ? 'Miễn phí' : `${ticket.price.toLocaleString('vi-VN')} ₫`}
                              </p>
                            </div>

                            {!soldOut && (
                              <div className="flex items-center gap-2 bg-[#F4F1E8] border border-[#E2DDD0] rounded-lg p-1">
                                <button
                                  type="button"
                                  aria-label={`Giảm số lượng vé ${ticket.name}`}
                                  onClick={() => handleQtyChange(ticket._id, -1, maxQty)}
                                  disabled={qty === 0}
                                  className="w-8 h-8 rounded bg-[#FFFDF7] border border-[#E2DDD0] hover:bg-[#E2DDD0] disabled:opacity-30 disabled:cursor-not-allowed text-[#14211D] font-bold flex items-center justify-center transition-transform active:scale-95"
                                >
                                  <Minus size={14} weight="bold" />
                                </button>
                                <span className="w-7 text-center font-mono font-bold text-base text-[#14211D]">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tăng số lượng vé ${ticket.name}`}
                                  onClick={() => handleQtyChange(ticket._id, 1, maxQty)}
                                  disabled={qty >= maxQty}
                                  className="w-8 h-8 rounded bg-[#14211D] hover:bg-[#FF5A36] disabled:opacity-30 disabled:cursor-not-allowed text-[#FFFDF7] font-bold flex items-center justify-center transition-colors active:scale-95"
                                >
                                  <Plus size={14} weight="bold" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Gallery Section */}
            {event.gallery && event.gallery.length > 0 && (
              <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-5 sm:p-6 shadow-sm">
                <h3 className="text-base font-bold text-[#14211D] mb-4 flex items-center gap-2">
                  <Users size={18} weight="fill" className="text-[#FF5A36]" />
                  Hình ảnh không gian sự kiện
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {event.gallery.slice(0, 6).map((item, idx) => (
                    <div
                      key={idx}
                      className="aspect-video rounded-lg overflow-hidden border border-[#E2DDD0] bg-[#14211D]"
                    >
                      <SafeImage
                        src={item}
                        alt={`${event.name} tư liệu ${idx + 1}`}
                        fallbackSrc={DEFAULT_EVENT_FALLBACK}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Radix Tabs Section */}
            <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-5 sm:p-6 shadow-sm">
              <Tabs.Root defaultValue="agenda">
                <Tabs.List className="flex border-b border-[#E2DDD0] mb-5 gap-1 overflow-x-auto pb-1" aria-label="Thông tin chi tiết sự kiện">
                  <Tabs.Trigger
                    value="agenda"
                    className="px-4 py-2 text-sm font-bold rounded-t-lg transition-colors text-[#6B8A7D] hover:text-[#14211D] data-[state=active]:text-[#FF5A36] data-[state=active]:border-b-2 data-[state=active]:border-[#FF5A36] data-[state=active]:bg-[#F4F1E8]/50"
                  >
                    Lịch trình
                  </Tabs.Trigger>
                  <Tabs.Trigger
                    value="speakers"
                    className="px-4 py-2 text-sm font-bold rounded-t-lg transition-colors text-[#6B8A7D] hover:text-[#14211D] data-[state=active]:text-[#FF5A36] data-[state=active]:border-b-2 data-[state=active]:border-[#FF5A36] data-[state=active]:bg-[#F4F1E8]/50"
                  >
                    Diễn giả
                  </Tabs.Trigger>
                  <Tabs.Trigger
                    value="rules"
                    className="px-4 py-2 text-sm font-bold rounded-t-lg transition-colors text-[#6B8A7D] hover:text-[#14211D] data-[state=active]:text-[#FF5A36] data-[state=active]:border-b-2 data-[state=active]:border-[#FF5A36] data-[state=active]:bg-[#F4F1E8]/50"
                  >
                    Quy định check-in
                  </Tabs.Trigger>
                  <Tabs.Trigger
                    value="faq"
                    className="px-4 py-2 text-sm font-bold rounded-t-lg transition-colors text-[#6B8A7D] hover:text-[#14211D] data-[state=active]:text-[#FF5A36] data-[state=active]:border-b-2 data-[state=active]:border-[#FF5A36] data-[state=active]:bg-[#F4F1E8]/50"
                  >
                    Hỏi đáp (FAQ)
                  </Tabs.Trigger>
                </Tabs.List>

                {/* Tab Agenda */}
                <Tabs.Content value="agenda" className="outline-none">
                  {event.agenda && event.agenda.length > 0 ? (
                    <div className="divide-y divide-[#E2DDD0]">
                      {event.agenda.map((slot, i) => (
                        <div key={i} className="py-3 sm:py-4 flex gap-4 items-start">
                          <span className="w-16 font-mono font-bold text-sm text-[#FF5A36] flex-shrink-0 pt-0.5">
                            {slot.time}
                          </span>
                          <div>
                            <p className="font-bold text-sm sm:text-base text-[#14211D]">{slot.title}</p>
                            {slot.description && (
                              <p className="text-xs sm:text-sm text-[#6B8A7D] mt-1">{slot.description}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[#6B8A7D] py-4">Lịch trình chi tiết sẽ được ban tổ chức công bố sớm.</p>
                  )}
                </Tabs.Content>

                {/* Tab Speakers */}
                <Tabs.Content value="speakers" className="outline-none">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2">
                    {SPEAKERS.map((s, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-lg bg-[#F4F1E8] border border-[#E2DDD0] text-center"
                      >
                        <div className="w-14 h-14 rounded-full bg-[#14211D] text-[#C7F36B] font-mono font-bold flex items-center justify-center mx-auto mb-3 text-lg">
                          {s.avatar || s.name.charAt(0)}
                        </div>
                        <p className="font-bold text-sm text-[#14211D]">{s.name}</p>
                        <p className="text-xs text-[#FF5A36] font-mono mt-0.5">{s.role}</p>
                        <p className="text-xs text-[#6B8A7D] mt-2 line-clamp-2">{s.topic}</p>
                      </div>
                    ))}
                  </div>
                </Tabs.Content>

                {/* Tab Rules */}
                <Tabs.Content value="rules" className="outline-none">
                  <div className="space-y-3 py-2 text-sm text-[#14211D]">
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F4F1E8] border border-[#E2DDD0]">
                      <ShieldCheck size={20} className="text-[#FF5A36] flex-shrink-0 mt-0.5" />
                      <p>
                        Mỗi mã QR chỉ có giá trị cho một lượt qua cổng. Không chuyển nhượng hoặc chia sẻ ảnh chụp màn hình cho người khác.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F4F1E8] border border-[#E2DDD0]">
                      <ShieldCheck size={20} className="text-[#FF5A36] flex-shrink-0 mt-0.5" />
                      <p>
                        Vui lòng có mặt trước giờ khai mạc 15 phút để hoàn tất thủ tục soát vé và nhận tài liệu tại bàn lễ tân.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F4F1E8] border border-[#E2DDD0]">
                      <ShieldCheck size={20} className="text-[#FF5A36] flex-shrink-0 mt-0.5" />
                      <p>
                        Trường hợp mất mã QR, bạn có thể sử dụng tính năng "Tra cứu vé &amp; QR" ở thanh menu trên cùng để nhận lại vé qua email đã đăng ký.
                      </p>
                    </div>
                  </div>
                </Tabs.Content>

                {/* Tab FAQ */}
                <Tabs.Content value="faq" className="outline-none">
                  <div className="space-y-2 py-2">
                    {FAQS.map((faq, i) => {
                      const isOpen = openFaq === i;
                      return (
                        <div key={i} className="border border-[#E2DDD0] rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setOpenFaq(isOpen ? null : i)}
                            className="w-full flex items-center justify-between p-3.5 text-left bg-[#F4F1E8]/50 hover:bg-[#F4F1E8] transition-colors"
                          >
                            <span className="font-bold text-sm text-[#14211D]">{faq.q}</span>
                            <CaretDown
                              size={16}
                              className={`text-[#6B8A7D] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                            />
                          </button>
                          {isOpen && (
                            <div className="p-3.5 bg-[#FFFDF7] border-t border-[#E2DDD0] text-sm text-[#6B8A7D] leading-relaxed">
                              {faq.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Tabs.Content>
              </Tabs.Root>
            </div>
          </div>

          {/* CỘT PHẢI (4 CỘT): STICKY REGISTRATION SUMMARY TRÊN DESKTOP */}
          <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-6">
            <div className="bg-[#FFFDF7] border-2 border-[#14211D] rounded-xl p-5 sm:p-6 shadow-md">
              <div className="border-b border-[#E2DDD0] pb-4 mb-4">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B8A7D]">
                  Thời gian mở cổng
                </span>
                <div className="mt-2">
                  <CountdownTimer targetDate={event.startAt} />
                </div>
              </div>

              <div className="space-y-3 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-[#6B8A7D]">Hạng vé niêm yết:</span>
                  <span className="font-mono font-bold text-[#14211D]">{priceDisplay}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[#6B8A7D]">Số vé đang chọn:</span>
                  <span className="font-mono font-bold text-[#14211D]">{totalTickets} vé</span>
                </div>
                <div className="pt-3 border-t border-[#E2DDD0] flex justify-between items-baseline">
                  <span className="font-bold text-base text-[#14211D]">Tổng thanh toán:</span>
                  <span className="font-mono font-black text-2xl text-[#FF5A36]">
                    {totalPrice === 0 ? '0 ₫' : `${totalPrice.toLocaleString('vi-VN')} ₫`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onBuyTickets}
                disabled={totalTickets === 0 || salesClosed}
                className="w-full min-h-[48px] py-3.5 px-6 rounded-lg bg-[#FF5A36] hover:bg-[#e04a28] disabled:bg-[#E2DDD0] disabled:text-[#6B8A7D] disabled:cursor-not-allowed text-[#FFFDF7] font-bold text-sm tracking-wider uppercase transition-all shadow-sm flex items-center justify-center gap-2 active:scale-95"
              >
                {salesClosed ? 'ĐÃ KẾT THÚC' : totalTickets === 0 ? 'CHƯA CHỌN VÉ' : 'ĐĂNG KÝ VÉ NGAY'}
                <ArrowRight size={18} weight="bold" />
              </button>

              <div className="mt-4 pt-4 border-t border-[#E2DDD0] text-center">
                <p className="text-[11px] text-[#6B8A7D] flex items-center justify-center gap-1">
                  <ShieldCheck size={14} className="text-[#16A34A]" /> Vé điện tử hiển thị ngay sau đăng ký; email được gửi khi hệ thống đã cấu hình
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* 3. MOBILE ONLY BOTTOM BAR (Chỉ hiện khi trên điện thoại, ẩn trên desktop lg:hidden) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#14211D] border-t border-[#2D4D41] p-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#C7F36B]">
              {totalTickets > 0 ? `${totalTickets} vé đang chọn` : 'Chưa chọn vé'}
            </span>
            <p className="font-mono font-bold text-lg text-[#FFFDF7] leading-tight">
              {totalTickets > 0 ? `${totalPrice.toLocaleString('vi-VN')} ₫` : priceDisplay}
            </p>
          </div>
          <button
            type="button"
            onClick={onBuyTickets}
            disabled={totalTickets === 0 || salesClosed}
            className="min-h-[48px] px-6 py-2.5 rounded-lg bg-[#FF5A36] hover:bg-[#e04a28] disabled:bg-[#2D4D41] disabled:text-[#6B8A7D] text-[#FFFDF7] font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95"
          >
            {salesClosed ? 'ĐÃ KẾT THÚC' : totalTickets === 0 ? 'CHỌN VÉ' : 'ĐĂNG KÝ'}
            <ArrowRight size={16} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
