import { useEffect, useState } from "react";
import type { Event, Gate } from "../../models/types";
import {
  ArrowsClockwise,
  CheckCircle,
  ClockCountdown,
  UsersThree,
  ChartPieSlice,
  Door,
  ShieldCheck,
  Broadcast,
} from "@phosphor-icons/react";

interface Props {
  event: Event;
  gate: Gate;
  onRefresh: () => Promise<void>;
}

function ProgressGauge({ checked, total }: { checked: number; total: number }) {
  const radius = 64;
  const cx = 80;
  const cy = 80;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(checked / total, 1) : 0;
  const strokeDashoffset = circumference - ratio * circumference;
  const pct = Math.round(ratio * 100);

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0">
      <svg width="160" height="160" viewBox="0 0 160 160" className="transform -rotate-90">
        {/* Track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#233A31"
          strokeWidth="14"
        />
        {/* Fill arc */}
        {ratio > 0 && (
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#C7F36B"
            strokeWidth="14"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        )}
      </svg>
      {/* Center readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
        <span className="font-mono font-black text-3xl text-[#FFFDF7] tabular-nums tracking-tight">
          {pct}%
        </span>
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#8EA399] font-bold mt-0.5">
          Thông qua
        </span>
      </div>
    </div>
  );
}

export default function StatsScreen({ event, gate, onRefresh }: Props) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>(() => {
    return new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  });

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
      setLastUpdated(
        new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    handleRefresh();
  }, []);

  const { totalRegistered, totalCheckedIn, gateStats } = event.stats;
  const remaining = Math.max(0, totalRegistered - totalCheckedIn);
  const pct = Math.round(totalRegistered > 0 ? (totalCheckedIn / totalRegistered) * 100 : 0);

  return (
    <div className="min-h-dvh bg-[#0B1310] text-[#FFFDF7] pb-28 lg:pb-16">
      {/* Top Header & Operational Toolbar */}
      <header className="border-b border-[#233A31] bg-[#14211D]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {/* Title & Event context with comfortable line-height */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#16845B]/20 border border-[#16845B]/40 text-[#C7F36B] text-xs font-mono font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-pulse" />
                TRẠM THỰC ĐỊA // LIVE
              </span>
              <span className="text-xs font-mono text-[#8EA399] uppercase tracking-wider">
                CỔNG: <strong className="text-[#FFFDF7]">{gate.name}</strong>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-[#FFFDF7] tracking-tight mt-1.5 leading-snug">
              Thống Kê Vận Hành Ca Trực
            </h1>
            <p className="text-sm sm:text-base text-[#8EA399] mt-0.5 leading-relaxed truncate font-medium">
              {event.name}
            </p>
          </div>

          {/* Operational Toolbar */}
          <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
            <div className="text-right hidden sm:block">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#8EA399]">
                Cập nhật lần cuối
              </div>
              <div className="text-xs font-mono font-bold text-[#FFFDF7]">
                {lastUpdated}
              </div>
            </div>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#233A31] hover:bg-[#2D4D41] active:scale-95 text-[#FFFDF7] text-sm font-bold transition-all min-h-[44px] border border-[#2D4D41] shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Làm mới số liệu thực tế"
            >
              <ArrowsClockwise
                size={18}
                className={isRefreshing ? "animate-spin text-[#FF5A36]" : "text-[#C7F36B]"}
              />
              <span>{isRefreshing ? "Đang đồng bộ..." : "Làm mới"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Dashboard */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Operational Overview Hero Card */}
        <section className="bg-[#14211D] border border-[#233A31] rounded-2xl p-5 sm:p-7 shadow-lg shadow-black/20">
          <div className="flex items-center justify-between border-b border-[#233A31] pb-4 mb-6">
            <div className="flex items-center gap-2">
              <ChartPieSlice size={20} className="text-[#FF5A36]" weight="duotone" />
              <h2 className="text-base sm:text-lg font-bold text-[#FFFDF7]">
                Tiến Độ Kiểm Soát Khách Vào Cổng
              </h2>
            </div>
            <span className="text-xs font-mono text-[#8EA399]">
              Dữ liệu toàn sự kiện
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left: Gauge + Visual context */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center p-4 bg-[#0B1310]/50 rounded-xl border border-[#233A31]/60">
              <ProgressGauge checked={totalCheckedIn} total={totalRegistered} />
              <div className="mt-4 text-center">
                <p className="text-xs font-mono text-[#8EA399]">
                  Đã tiếp nhận <strong className="text-[#C7F36B] font-bold">{totalCheckedIn}</strong> trên tổng số{" "}
                  <strong className="text-[#FFFDF7] font-bold">{totalRegistered}</strong> vé hợp lệ
                </p>
              </div>
            </div>

            {/* Right: 3 Core KPIs */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* KPI 1: Đã vào */}
              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                    Đã Check-in
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#16845B]/20 border border-[#16845B]/40 flex items-center justify-center text-[#C7F36B]">
                    <CheckCircle size={20} weight="fill" />
                  </div>
                </div>
                <div className="mt-4">
                  <div className="font-mono font-black text-3xl sm:text-4xl text-[#C7F36B] tabular-nums">
                    {totalCheckedIn}
                  </div>
                  <div className="text-xs text-[#8EA399] mt-1">
                    Đạt {pct}% tổng đăng ký
                  </div>
                </div>
              </div>

              {/* KPI 2: Còn lại */}
              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                    Chưa Điểm Danh
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#FF5A36]/20 border border-[#FF5A36]/40 flex items-center justify-center text-[#FF5A36]">
                    <ClockCountdown size={20} weight="fill" />
                  </div>
                </div>
                <div className="mt-4">
                  <div className="font-mono font-black text-3xl sm:text-4xl text-[#FF5A36] tabular-nums">
                    {remaining}
                  </div>
                  <div className="text-xs text-[#8EA399] mt-1">
                    Chiếm {100 - pct}% dự kiến
                  </div>
                </div>
              </div>

              {/* KPI 3: Tổng vé */}
              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                    Tổng Danh Sách
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#233A31] border border-[#2D4D41] flex items-center justify-center text-[#FFFDF7]">
                    <UsersThree size={20} weight="fill" />
                  </div>
                </div>
                <div className="mt-4">
                  <div className="font-mono font-black text-3xl sm:text-4xl text-[#FFFDF7] tabular-nums">
                    {totalRegistered}
                  </div>
                  <div className="text-xs text-[#8EA399] mt-1">
                    Vé phát hành được duyệt
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Gate Operational Status Section (Always visible, even if 1 gate) */}
        <section className="bg-[#14211D] border border-[#233A31] rounded-2xl p-5 sm:p-7 shadow-lg shadow-black/20">
          <div className="flex items-center justify-between border-b border-[#233A31] pb-4 mb-6">
            <div className="flex items-center gap-2">
              <Door size={20} className="text-[#C7F36B]" weight="duotone" />
              <h2 className="text-base sm:text-lg font-bold text-[#FFFDF7]">
                Trạng Thái Trạm Soát Vé
              </h2>
            </div>
            <span className="text-xs font-mono text-[#8EA399]">
              {gateStats && gateStats.length > 1 ? `${gateStats.length} cổng trực tuyến` : "1 cổng chỉ định"}
            </span>
          </div>

          {gateStats && gateStats.length > 1 ? (
            /* Multi-gate breakdown */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {gateStats.map((gs) => {
                const gPct = totalRegistered > 0 ? (gs.checkedIn / totalRegistered) * 100 : 0;
                const isCurrent = gs.gate === gate.code || gs.gateName === gate.name;
                return (
                  <div
                    key={gs.gate}
                    className={`rounded-xl p-4.5 border transition-colors ${
                      isCurrent
                        ? "bg-[#192C25] border-[#FF5A36]/60 shadow-xs"
                        : "bg-[#0B1310]/50 border-[#233A31]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <div className="font-bold text-base text-[#FFFDF7] flex items-center gap-2">
                          {gs.gateName}
                          {isCurrent && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#FF5A36] text-[#FFFDF7] font-bold">
                              Trạm này
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-mono text-[#8EA399]">Mã: {gs.gate}</span>
                      </div>
                      <span className="font-mono font-black text-2xl text-[#C7F36B] tabular-nums">
                        {gs.checkedIn}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="h-2 bg-[#233A31] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#C7F36B] rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(gPct, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-mono text-[#8EA399]">
                        <span>Tỷ lệ tải</span>
                        <span className="font-bold text-[#FFFDF7]">{Math.round(gPct)}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Single gate operational detailed view */
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5">
                <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                  Trạm Vận Hành Hiện Tại
                </span>
                <div className="mt-2 text-xl font-bold text-[#FFFDF7]">
                  {gate.name}
                </div>
                <div className="text-xs font-mono text-[#8EA399] mt-0.5">
                  Mã cổng: <span className="text-[#C7F36B]">{gate.code}</span>
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#C7F36B] font-mono font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#C7F36B] animate-pulse" />
                  Kết nối thông suốt
                </div>
              </div>

              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5">
                <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                  Lưu Lượng Ca Trực
                </span>
                <div className="mt-2 text-3xl font-black font-mono text-[#C7F36B] tabular-nums">
                  {totalCheckedIn}
                </div>
                <div className="text-xs text-[#8EA399] mt-1">
                  100% lưu lượng sự kiện qua cổng này
                </div>
                <div className="mt-2 text-xs font-mono text-[#8EA399]">
                  Tốc độ ổn định
                </div>
              </div>

              <div className="bg-[#0B1310]/60 border border-[#233A31] rounded-xl p-4.5">
                <span className="text-xs font-mono uppercase tracking-wider text-[#8EA399] font-bold">
                  Cơ Chế Kiểm Soát
                </span>
                <div className="mt-2 text-base font-bold text-[#FFFDF7]">
                  QR Động HMAC & Offline Sync
                </div>
                <div className="text-xs text-[#8EA399] mt-1 leading-relaxed">
                  Trạm sẵn sàng ghi nhận thẻ vé ngoại tuyến khi mất sóng mạng cục bộ.
                </div>
                <div className="mt-2 text-xs font-mono text-[#C7F36B]">
                  Bảo vệ chống quét lặp: BẬT
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Operational Security & Sync Notice */}
        <section className="bg-[#14211D]/60 border border-[#233A31] rounded-xl p-4 sm:p-5 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-lg bg-[#233A31] flex items-center justify-center text-[#C7F36B] shrink-0 mt-0.5">
            <ShieldCheck size={20} weight="duotone" />
          </div>
          <div className="text-xs sm:text-sm text-[#8EA399] leading-relaxed">
            <strong className="text-[#FFFDF7] font-semibold block sm:inline">
              Chứng thực an toàn ca trực:
            </strong>{" "}
            Mọi vé check-in tại trạm đều được xác thực chữ ký số thời gian thực và tự động sao lưu vào IndexedDB. Khi phát sinh sự cố mạng, dữ liệu vẫn được bảo toàn và tự động đẩy về máy chủ khi có tín hiệu.
          </div>
        </section>
      </main>
    </div>
  );
}
