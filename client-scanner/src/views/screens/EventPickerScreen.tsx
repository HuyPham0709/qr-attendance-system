import { useEffect } from "react";
import type { Event, Gate } from "../../models/types";
import type { EventSelectionState, EventSelectionActions } from "../../controllers/useEventSelection";
import EventCoverArt from "../components/EventCoverArt";

interface Props {
  state: EventSelectionState;
  actions: EventSelectionActions;
  onProceed: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function EventCard({
  event,
  selected,
  onSelect,
  index,
}: {
  event: Event;
  selected: boolean;
  onSelect: (e: Event) => void;
  index: number;
}) {
  const pct = event.stats.totalRegistered > 0
    ? (event.stats.totalCheckedIn / event.stats.totalRegistered) * 100
    : 0;

  return (
    <button
      onClick={() => onSelect(event)}
      style={{ "--i": index } as React.CSSProperties}
      className={[
        "animate-card-in group w-full text-left rounded-2xl overflow-hidden border-2 transition-all duration-300",
        "hover:-translate-y-1 active:translate-y-0 active:scale-[0.99]",
        selected
          ? "border-[#FF5A36] bg-[#FF5A36]/10 shadow-lg shadow-[#FF5A36]/15"
          : "border-[#233A31] bg-[#14211D] hover:border-[#FF5A36]/60 hover:shadow-xl hover:shadow-black/40",
      ].join(" ")}
    >
      {/* Cover art */}
      <div className="relative h-28 overflow-hidden">
        <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-110">
          <EventCoverArt eventId={event.id} name={event.name} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#14211D] via-[#14211D]/20 to-transparent" />
        {selected && (
          <div className="absolute top-3 right-3 w-7 h-7 rounded-full bg-[#FF5A36] flex items-center justify-center shadow-lg">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#FFFDF7]" fill="none" stroke="currentColor" strokeWidth="3">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
        )}
        <div className="absolute bottom-2.5 left-5 right-5 flex items-center justify-between text-xs font-semibold text-slate-200/90 font-mono">
          <span>{formatDate(event.startAt)}</span>
          <span>{formatTime(event.startAt)} – {formatTime(event.endAt)}</span>
        </div>
      </div>

      <div className="p-5 pt-4">
        <h3 className="text-[#FFFDF7] font-black text-xl leading-tight">{event.name}</h3>
        {event.description && (
          <p className="text-[#8EA399] text-sm mt-1.5 leading-relaxed line-clamp-2">{event.description}</p>
        )}

        {/* Progress bar */}
        <div className="mt-4 mb-1">
          <div className="flex justify-between text-sm mb-1.5">
            <span className="text-[#6B8A7D] font-mono text-xs uppercase">Đã vào</span>
            <span className="text-[#FFFDF7] font-bold font-mono tabular-nums">
              {event.stats.totalCheckedIn} / {event.stats.totalRegistered}
            </span>
          </div>
          <div className="h-2 bg-[#192C25] rounded-full overflow-hidden border border-[#233A31]">
            <div
              className="h-full rounded-full transition-all duration-700 ease-out"
              style={{
                width: `${pct}%`,
                background: "linear-gradient(to right, #FF5A36, #C7F36B)",
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-1.5 text-[#8EA399] text-sm font-mono">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            {event.gates.length} cổng
          </div>
          <span className="flex items-center gap-1 text-[#FF5A36] text-sm font-bold opacity-0 group-hover:opacity-100 translate-x-[-4px] group-hover:translate-x-0 transition-all duration-300">
            Vào soát vé
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </span>
        </div>
      </div>
    </button>
  );
}

const GATE_ICON_COLORS = ["#FF5A36", "#C7F36B", "#38BDF8", "#F59E0B", "#10B981"];

function GateCard({
  gate,
  index,
  onSelect,
}: {
  gate: Gate;
  index: number;
  onSelect: (gate: Gate) => void;
}) {
  const color = GATE_ICON_COLORS[index % GATE_ICON_COLORS.length];
  return (
    <button
      onClick={() => onSelect(gate)}
      style={{ "--i": index } as React.CSSProperties}
      className="animate-card-in group w-full text-left rounded-2xl px-5 py-4 border-2 border-[#233A31] bg-[#14211D] hover:border-[#FF5A36]/60 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] hover:shadow-lg hover:shadow-black/40 transition-all duration-300 flex items-center gap-4 min-h-[76px]"
    >
      <div
        className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110"
        style={{ backgroundColor: color + "18", color }}
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" y1="12" x2="3" y2="12" />
        </svg>
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[#FFFDF7] font-bold text-lg leading-snug">{gate.name}</div>
        <div className="text-[#6B8A7D] text-xs font-mono mt-0.5">{gate.code}</div>
      </div>

      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5 text-slate-500 group-hover:text-[#FF5A36] group-hover:translate-x-1 transition-all duration-300 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </button>
  );
}

function EmptyState() {
  return (
    <div className="lg:col-span-2 rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 py-16 px-6 flex flex-col items-center text-center animate-card-in">
      <svg viewBox="0 0 96 96" className="w-20 h-20 mb-5 opacity-80">
        <circle cx="48" cy="48" r="46" fill="none" stroke="#2D4D41" strokeWidth="2" strokeDasharray="4 6" />
        <rect x="28" y="34" width="40" height="30" rx="5" fill="none" stroke="#FF5A36" strokeWidth="2.5" />
        <line x1="36" y1="44" x2="60" y2="44" stroke="#FF5A36" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
        <line x1="36" y1="52" x2="52" y2="52" stroke="#FF5A36" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
      </svg>
      <div className="text-slate-300 font-bold text-lg">Chưa có sự kiện nào được gán</div>
      <p className="text-slate-500 text-sm mt-1.5 max-w-xs">
        Liên hệ ban tổ chức để được gán vào sự kiện trước khi bắt đầu soát vé.
      </p>
    </div>
  );
}

export default function EventPickerScreen({ state, actions, onProceed }: Props) {
  useEffect(() => {
    actions.loadEvents();
  }, []);

  const handleSelectEvent = (event: Event) => {
    actions.selectEvent(event);
    if (event.gates.length === 1) {
      // auto-select and proceed
      onProceed();
    }
  };

  const handleSelectGate = (gate: Gate) => {
    actions.selectGate(gate);
    onProceed();
  };

  const showGatePicker = state.selectedEvent !== null && state.selectedEvent.gates.length > 1;

  return (
    <div className="min-h-dvh bg-slate-950 relative overflow-hidden flex flex-col items-center lg:justify-center lg:py-12">
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-50" style={{ background: 'radial-gradient(circle at 8% 15%, #31523b 0, transparent 34%), radial-gradient(circle at 95% 85%, #40281d 0, transparent 27%)' }} />
      <div className="relative w-full lg:max-w-6xl lg:grid lg:grid-cols-[310px_minmax(0,1fr)] lg:gap-10 lg:px-8">
        <aside className="hidden lg:flex flex-col justify-between rounded-[28px] min-h-[500px] border border-[#315143] bg-[#14211D] p-8 shadow-2xl">
          <div>
            <div className="text-[#C7F36B] text-[11px] font-mono font-bold tracking-[0.24em] uppercase">VENUE / SIGNAL · OPERATOR DESK</div>
            <div className="mt-14 text-[#6B8A7D] font-mono text-xs">{showGatePicker ? '02 / 02' : '01 / 02'}</div>
            <h2 className="text-[#FFFDF7] font-black text-4xl leading-tight mt-3">{showGatePicker ? <>Xác nhận<br /><span className="text-[#C7F36B]">cổng trực.</span></> : <>Bắt đầu<br /><span className="text-[#C7F36B]">ca soát vé.</span></>}</h2>
            <p className="text-[#8EA399] text-sm leading-relaxed mt-5">{showGatePicker ? 'Chọn đúng cổng đang trực để lượt quét được ghi nhận và đối soát chính xác.' : 'Chọn sự kiện được phân công, sau đó xác nhận cổng để mở máy quét.'}</p>
          </div>
          <div className="border-t border-[#315143] pt-5 grid grid-cols-2 gap-4 font-mono text-xs">
            <div><div className="text-[#6B8A7D] uppercase">Sự kiện</div><div className="text-[#FFFDF7] font-bold text-xl mt-1">{state.events.length.toString().padStart(2, '0')}</div></div>
            <div><div className="text-[#6B8A7D] uppercase">Chế độ</div><div className="text-[#C7F36B] font-bold mt-2">● SẴN SÀNG</div></div>
          </div>
        </aside>
        <div className="min-w-0">
        {/* Header */}
        <div
          className="px-5 lg:px-0 pb-6 lg:pb-10"
          style={{ paddingTop: "max(3rem, calc(env(safe-area-inset-top) + 1.25rem))" }}
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-[#1F362E] border border-[#2D4D41] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FF5A36]" fill="none" stroke="currentColor" strokeWidth="2.5">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="17" y="17" width="1" height="1" fill="currentColor" rx="0.5" />
              </svg>
            </div>
            <div>
              <div className="text-[#FFFDF7] font-mono font-black text-2xl tracking-wider leading-none">VENUESIGNAL</div>
              <div className="text-[#C7F36B] font-mono text-xs uppercase tracking-wider mt-1">Gate Instrument</div>
            </div>
          </div>

          {!showGatePicker ? (
            <div>
              <h1 className="text-white font-black text-3xl leading-tight">Chọn sự kiện</h1>
              <p className="text-slate-400 text-base mt-1">Các sự kiện được phân công cho bạn</p>
            </div>
          ) : (
            <div>
              <button
                onClick={actions.clearSelection}
                className="flex items-center gap-2 text-[#FF5A36] text-sm font-semibold mb-3 -ml-1 hover:gap-3 transition-all"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                Quay lại
              </button>
              <h1 className="text-white font-black text-3xl leading-tight">Chọn cổng vào</h1>
              <p className="text-slate-400 text-base mt-1">{state.selectedEvent?.name}</p>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 px-5 lg:px-0 pb-8 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
          {state.loading ? (
            <div className="flex-1 lg:col-span-2 flex items-center justify-center py-16">
              <div className="flex items-center gap-3 text-slate-400 text-base font-semibold">
                <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
                  <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
                Đang tải sự kiện...
              </div>
            </div>
          ) : !showGatePicker ? (
            state.events.length === 0 ? (
              <EmptyState />
            ) : (
              state.events.map((event, i) => (
                <EventCard
                  key={event.id}
                  event={event}
                  index={i}
                  selected={state.selectedEvent?.id === event.id}
                  onSelect={handleSelectEvent}
                />
              ))
            )
          ) : (
            state.selectedEvent?.gates.map((gate, i) => (
              <GateCard key={gate.code} gate={gate} index={i} onSelect={handleSelectGate} />
            ))
          )}
        </div>
        <div className="hidden lg:flex items-center gap-3 border-t border-[#315143] pt-5 text-[#8EA399] text-xs font-mono"><span className="w-2 h-2 bg-[#C7F36B] rounded-full" /> Dữ liệu lượt quét đồng bộ theo sự kiện và cổng đã chọn</div>
        </div>
      </div>
    </div>
  );
}
