import { useState } from "react";
import {
  SpeakerHigh,
  SpeakerSlash,
  ArrowsClockwise,
  SignOut,
  IdentificationBadge,
  CloudArrowUp,
  Moon,
  Sun
} from "@phosphor-icons/react";
import type { Event, Gate, StaffUser } from "../../models/types";

interface Props {
  staff: StaffUser;
  event: Event;
  gate: Gate;
  onSwitchGate: () => void;
  onLogout: () => void;
  onOpenSyncQueue?: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function SettingsScreen({ staff, event, gate, onSwitchGate, onLogout, onOpenSyncQueue, theme, onToggleTheme }: Props) {
  const [soundEnabled, setSoundEnabled] = useState(true);

  return (
    <div className="min-h-dvh bg-[#0D1613] pb-24 lg:pb-12 text-[#FFFDF7]">
      {/* Header */}
      <div
        className="px-5 lg:px-10 pb-6 lg:h-20 lg:flex lg:items-center lg:pb-0 border-b border-[#233A31]"
        style={{ paddingTop: "max(3rem, calc(env(safe-area-inset-top) + 1.25rem))" }}
      >
        <h1 className="text-[#FFFDF7] font-black text-2xl lg:text-xl">Cài Đặt Thiết Bị</h1>
      </div>

      <div className="px-5 lg:px-10 lg:pt-8 flex flex-col gap-4 lg:max-w-xl lg:mx-auto">
        <button type="button" onClick={onToggleTheme} className="w-full bg-[#14211D] border border-[#233A31] rounded-xl px-4 py-3.5 flex items-center gap-3 min-h-[56px] text-left" aria-label={theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'}>
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          <span className="font-bold text-sm">{theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'}</span>
        </button>
        {/* Staff info */}
        <div className="bg-[#14211D] border border-[#233A31] rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-14 h-14 rounded-xl bg-[#1F362E] border border-[#2D4D41] flex items-center justify-center font-mono font-black text-[#C7F36B] text-2xl shadow-inner">
              {staff.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="text-[#FFFDF7] font-bold text-lg leading-tight truncate">{staff.name}</div>
              <div className="text-[#6B8A7D] font-mono text-xs truncate mt-0.5">{staff.email}</div>
            </div>
          </div>
          <div className="h-px bg-[#233A31] mb-4" />
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[#6B8A7D] text-xs font-mono uppercase tracking-wider">Sự kiện ca trực</span>
              <span className="text-[#FFFDF7] font-bold text-sm truncate max-w-[240px]">{event.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6B8A7D] text-xs font-mono uppercase tracking-wider">Cổng hiện tại</span>
              <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-[#1F362E] border border-[#2D4D41] text-[#FF5A36]">
                {gate.name}
              </span>
            </div>
          </div>
        </div>

        {/* Switch gate */}
        <button
          onClick={onSwitchGate}
          className="w-full bg-[#14211D] border border-[#233A31] hover:border-[#FF5A36]/60 rounded-xl px-4 py-3.5 flex items-center justify-between min-h-[56px] transition-all group active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#1F362E] border border-[#2D4D41] rounded-lg flex items-center justify-center text-[#FF5A36]">
              <ArrowsClockwise size={20} weight="bold" />
            </div>
            <span className="text-[#FFFDF7] font-bold text-sm">Đổi cổng soát vé khác</span>
          </div>
          <span className="text-xs font-mono text-[#6B8A7D] group-hover:text-[#FF5A36] transition-colors">
            Thay đổi →
          </span>
        </button>

        {/* Sound toggle */}
        <div className="bg-[#14211D] border border-[#233A31] rounded-xl px-4 py-3.5 flex items-center justify-between min-h-[56px]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#1F362E] border border-[#2D4D41] rounded-lg flex items-center justify-center text-[#C7F36B]">
              {soundEnabled ? <SpeakerHigh size={20} weight="bold" /> : <SpeakerSlash size={20} weight="bold" />}
            </div>
            <div>
              <div className="text-[#FFFDF7] font-bold text-sm">Âm thanh phản hồi quét</div>
              <div className="text-[#6B8A7D] text-xs font-mono">{soundEnabled ? "Đang bật tiếng bip" : "Đã tắt âm"}</div>
            </div>
          </div>
          <button
            onClick={() => setSoundEnabled((v) => !v)}
            className={[
              "relative w-12 h-7 rounded-full transition-colors active:scale-95",
              soundEnabled ? "bg-[#FF5A36]" : "bg-[#233A31]",
            ].join(" ")}
          >
            <div
              className={[
                "absolute top-0.5 w-6 h-6 bg-[#FFFDF7] rounded-full shadow transition-transform duration-200",
                soundEnabled ? "translate-x-5" : "translate-x-0.5",
              ].join(" ")}
            />
          </button>
        </div>

        {/* Offline sync queue */}
        {onOpenSyncQueue && (
          <button
            onClick={onOpenSyncQueue}
            className="w-full bg-[#14211D] border border-[#233A31] hover:border-[#FF5A36]/60 rounded-xl px-4 py-3.5 flex items-center justify-between min-h-[56px] transition-all group active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-[#1F362E] border border-[#2D4D41] rounded-lg flex items-center justify-center text-[#F59E0B]">
                <CloudArrowUp size={20} weight="bold" />
              </div>
              <div className="text-left">
                <div className="text-[#FFFDF7] font-bold text-sm">Hàng đợi đồng bộ ngoại tuyến</div>
                <div className="text-[#6B8A7D] text-xs font-mono">Quản lý các lượt quét IndexedDB</div>
              </div>
            </div>
            <span className="text-xs font-mono text-[#6B8A7D] group-hover:text-[#FF5A36] transition-colors">
              Chi tiết →
            </span>
          </button>
        )}

        {/* App version */}
        <div className="text-center text-[#6B8A7D] font-mono text-[11px] py-2">
          VENUESIGNAL // GATE INSTRUMENT v2.0
        </div>

        {/* Logout */}
        <button
          onClick={onLogout}
          className="w-full bg-[#2A1513] hover:bg-[#3D1D19] border border-[#5A231C] rounded-xl py-3.5 text-[#FF5A36] text-sm font-bold tracking-wider uppercase transition-all min-h-[52px] flex items-center justify-center gap-2 active:scale-[0.98]"
        >
          <SignOut size={18} weight="bold" />
          Đăng Xuất Ca Trực
        </button>
      </div>
    </div>
  );
}
