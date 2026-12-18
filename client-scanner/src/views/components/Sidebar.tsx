import React from 'react';
import {
  QrCode,
  ChartBar,
  Gear,
  SignOut,
  ArrowsClockwise
} from '@phosphor-icons/react';
import type { Event, Gate, StaffUser } from '../../models/types';

type Tab = 'scan' | 'stats' | 'settings';

interface Props {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  staff: StaffUser | null;
  event: Event | null;
  gate: Gate | null;
  isOnline: boolean;
  onSwitchGate: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: Tab; label: string; icon: (active: boolean) => React.ReactNode }[] = [
  {
    id: 'scan',
    label: 'Soát vé',
    icon: (active) => <QrCode size={20} weight={active ? 'bold' : 'regular'} />,
  },
  {
    id: 'stats',
    label: 'Thống kê',
    icon: (active) => <ChartBar size={20} weight={active ? 'bold' : 'regular'} />,
  },
  {
    id: 'settings',
    label: 'Cài đặt',
    icon: (active) => <Gear size={20} weight={active ? 'bold' : 'regular'} />,
  },
];

export default function Sidebar({
  activeTab,
  onTabChange,
  staff,
  event,
  gate,
  isOnline,
  onSwitchGate,
  onLogout,
}: Props) {
  return (
    <aside
      className="hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col border-r border-[#233A31] bg-[#14211D]"
      style={{ width: 'var(--rail-width)' }}
    >
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 h-20 shrink-0 border-b border-[#233A31]">
        <div className="w-10 h-10 rounded-lg bg-[#1F362E] border border-[#2D4D41] flex items-center justify-center shrink-0">
          <QrCode size={22} weight="bold" className="text-[#FF5A36]" />
        </div>
        <div className="min-w-0">
          <div className="text-[#FFFDF7] font-mono font-black text-sm tracking-wider leading-none">
            VENUESIGNAL
          </div>
          <div className="text-[#C7F36B] font-mono text-[10px] uppercase tracking-wider mt-1">
            Gate Instrument
          </div>
        </div>
      </div>

      {/* Active gate context */}
      {event && gate && (
        <button
          onClick={onSwitchGate}
          className="mx-3 mt-4 rounded-xl border border-[#233A31] bg-[#192C25] hover:border-[#FF5A36] hover:bg-[#1F362E] active:scale-[0.98] transition-all px-3.5 py-3 text-left group"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[#6B8A7D] text-[10px] font-mono uppercase tracking-wider">Trạm kiểm soát</span>
            <span
              className="flex items-center gap-1.5 text-[10px] font-mono font-bold"
              style={{ color: isOnline ? '#C7F36B' : '#FF5A36' }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: isOnline ? '#C7F36B' : '#FF5A36' }}
              />
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div className="text-[#FFFDF7] font-bold text-xs leading-snug line-clamp-2" title={event.name}>
            {event.name}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#233A31]/80">
            <span className="text-[#FF5A36] font-mono text-xs font-bold">{gate.name}</span>
            <span className="text-[#6B8A7D] text-[11px] group-hover:text-[#FFFDF7] transition-colors flex items-center gap-1">
              <ArrowsClockwise size={12} /> Đổi cổng
            </span>
          </div>
        </button>
      )}

      {/* Nav */}
      <nav className="flex-1 px-3 mt-5 flex flex-col gap-1.5">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={[
                'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-all active:scale-[0.97]',
                active
                  ? 'bg-[#FF5A36]/15 text-[#FF5A36] border border-[#FF5A36]/30'
                  : 'text-[#8EA399] hover:text-[#FFFDF7] hover:bg-[#1F362E]',
              ].join(' ')}
            >
              <span className={active ? 'text-[#FF5A36]' : 'text-[#6B8A7D]'}>{item.icon(active)}</span>
              {item.label}
              {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#FF5A36]" />}
            </button>
          );
        })}
      </nav>

      {/* Staff footer */}
      {staff && (
        <div className="px-3 pb-4 pt-3 border-t border-[#233A31]">
          <div className="flex items-center gap-2.5 rounded-lg p-2 bg-[#192C25] border border-[#233A31]">
            <div className="w-8 h-8 rounded bg-[#14211D] border border-[#2D4D41] flex items-center justify-center font-mono font-bold text-[#C7F36B] text-xs shrink-0">
              {staff.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[#FFFDF7] font-bold text-xs truncate" title={staff.name}>
                {staff.name}
              </div>
              <div className="text-[#6B8A7D] font-mono text-[10px] truncate" title={staff.email}>
                {staff.email}
              </div>
            </div>
            <button
              onClick={onLogout}
              title="Đăng xuất"
              className="shrink-0 w-8 h-8 rounded flex items-center justify-center text-[#6B8A7D] hover:text-[#FF5A36] hover:bg-[#14211D] transition-colors"
            >
              <SignOut size={16} weight="bold" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
