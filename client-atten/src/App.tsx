import { useEffect, useState } from "react";
import Home from "./screens/Home";
import EventDetail from "./screens/EventDetail";
import DigitalPass from "./screens/DigitalPass";
import GroupTickets from "./screens/GroupTickets";
import TicketLookup from "./screens/TicketLookup";
import CheckoutModal from "./components/CheckoutModal";
import { useEventData } from "./hooks/useEventData";
import type { TicketCounts, CheckoutResult } from "./types";
import { Ticket, MagnifyingGlass, ArrowLeft, Moon, Sun } from "@phosphor-icons/react";
import { applyTheme, initialTheme } from "./lib/theme";

type Screen = "home" | "event" | "pass" | "lookup";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [tickets, setTickets] = useState<TicketCounts>({});
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResult | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => { applyTheme(theme); }, [theme]);

  const { event, ticketTypes, loading, error, reload } = useEventData(selectedEventId);

  useEffect(() => {
    if (ticketTypes.length > 0) {
      setTickets(Object.fromEntries(ticketTypes.map((t) => [t._id, 0])));
    }
  }, [ticketTypes]);

  const handleBuyTickets = () => {
    if (!event || new Date(event.endAt).getTime() <= Date.now()) return;
    const total = Object.values(tickets).reduce((s, v) => s + v, 0);
    if (total === 0) return;
    setIsCheckoutOpen(true);
  };

  const handleCheckoutComplete = (result: CheckoutResult) => {
    setCheckoutResult(result);
    setIsCheckoutOpen(false);
    setScreen("pass");
  };

  const handleBackToEvent = () => {
    setScreen("event");
    setTickets(Object.fromEntries(ticketTypes.map((t) => [t._id, 0])));
    setCheckoutResult(null);
  };

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setTickets({});
    setCheckoutResult(null);
    setScreen("event");
  };

  const handleGoHome = () => {
    setScreen("home");
    setSelectedEventId(null);
    setTickets({});
    setCheckoutResult(null);
  };

  return (
    <div className="min-h-full bg-[#F4F1E8] text-[#14211D] flex flex-col font-sans">
      {/* Editorial Navigation Header */}
      <nav className="sticky top-0 z-40 bg-[#FFFDF7]/95 backdrop-blur-md border-b border-[#E2DDD0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            onClick={handleGoHome}
            className="flex items-center gap-3 hover:opacity-85 transition-opacity cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center font-black shadow-xs">
              <Ticket size={22} weight="bold" />
            </div>
            <div className="text-left">
              <div className="font-extrabold text-[#14211D] text-base tracking-tight leading-none">
                VENUE<span className="text-[#FF5A36]">SIGNAL</span>
              </div>
              <div className="text-[10px] font-mono text-[#8E9893] uppercase tracking-wider mt-0.5">
                Official Event Passes
              </div>
            </div>
          </button>

          {/* Nav Actions */}
          <div className="flex items-center gap-3">
            <button type="button" className="theme-toggle" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'} title="Đổi giao diện">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            {screen !== "home" && (
              <button
                onClick={handleGoHome}
                className="hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#E2DDD0] bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#14211D] transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} weight="bold" />
                Tất cả sự kiện
              </button>
            )}

            <button
              onClick={() => setScreen("lookup")}
              className={`text-xs font-bold px-3.5 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                screen === "lookup"
                  ? "bg-[#14211D] text-[#FFFDF7] shadow-xs"
                  : "bg-[#FFFDF7] text-[#14211D] border border-[#E2DDD0] hover:bg-[#F4F1E8]"
              }`}
            >
              <MagnifyingGlass size={15} weight="bold" />
              Tra Cứu Vé QR
            </button>

          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1">
        {screen === "home" && (
          <Home
            onSelectEvent={handleSelectEvent}
            onGoToLookup={() => setScreen("lookup")}
          />
        )}

        {screen === "event" && loading && (
          <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#FF5A36] border-t-transparent animate-spin mx-auto" />
            <p className="text-xs font-mono text-[#8E9893]">Đang tải thông tin sự kiện...</p>
          </div>
        )}

        {screen === "event" && !loading && error && (
          <div className="max-w-md mx-auto px-4 py-16 text-center space-y-3">
            <p className="text-sm font-bold text-[#C63D3D]">{error}</p>
            <button
              onClick={reload}
              className="px-4 py-2 bg-[#14211D] text-white rounded-lg text-xs font-mono font-bold cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {screen === "event" && !loading && !error && event && (
          <EventDetail
            event={event}
            ticketTypes={ticketTypes}
            tickets={tickets}
            onTicketsChange={setTickets}
            onBuyTickets={handleBuyTickets}
          />
        )}

        {screen === "pass" && checkoutResult && event && (
          checkoutResult.succeeded.length === 1 && checkoutResult.failed.length === 0 ? (
            <DigitalPass attendee={checkoutResult.succeeded[0]} event={event} onBack={handleBackToEvent} />
          ) : (
            <GroupTickets event={event} result={checkoutResult} onBack={handleBackToEvent} />
          )
        )}

        {screen === "lookup" && (
          <TicketLookup
            onBack={handleGoHome}
            onSelectEvent={handleSelectEvent}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#14211D] text-[#FFFDF7] border-t border-[#20332D] py-10 px-4 sm:px-6 lg:px-8 mt-16">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center font-bold">
              <Ticket size={18} weight="bold" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">VENUE SIGNAL ATTENDANCE</div>
              <div className="text-[#8E9893] text-xs font-mono">Hệ thống phân phối và xác thực vé QR</div>
            </div>
          </div>

          <div className="text-xs text-[#8E9893] font-mono text-center sm:text-right">
            <div>AES-256-GCM + HMAC-SHA256 Token Protection</div>
            <div className="mt-0.5">© 2026 QR Attendance System. All rights reserved.</div>
          </div>
        </div>
      </footer>

      {/* Checkout Modal */}
      {isCheckoutOpen && event && (
        <CheckoutModal
          eventId={event._id}
          eventName={event.name}
          ticketTypes={ticketTypes}
          tickets={tickets}
          onComplete={handleCheckoutComplete}
          onClose={() => setIsCheckoutOpen(false)}
        />
      )}
    </div>
  );
}
