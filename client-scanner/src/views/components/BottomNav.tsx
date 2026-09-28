import React from "react";
import { QrCode, ChartBar, Gear } from "@phosphor-icons/react";

type Tab = "scan" | "stats" | "settings";

interface Props {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

const tabs = [
  {
    id: "scan" as Tab,
    label: "Soát Vé",
    icon: (active: boolean) => <QrCode size={22} weight={active ? "bold" : "regular"} />,
  },
  {
    id: "stats" as Tab,
    label: "Thống Kê",
    icon: (active: boolean) => <ChartBar size={22} weight={active ? "bold" : "regular"} />,
  },
  {
    id: "settings" as Tab,
    label: "Cài Đặt",
    icon: (active: boolean) => <Gear size={22} weight={active ? "bold" : "regular"} />,
  },
];

export default function BottomNav({ activeTab, onTabChange }: Props) {
  return (
    <div className="fixed bottom-0 inset-x-0 z-30 bg-[#14211D] border-t border-[#233A31] flex pb-safe shadow-2xl">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className="relative flex-1 flex flex-col items-center justify-center py-2.5 gap-1 min-h-[58px] transition-transform duration-150 active:scale-95"
          >
            {active && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-[#FF5A36]" />
            )}
            <span className={["transition-transform duration-200", active ? "text-[#FF5A36] scale-110" : "text-[#6B8A7D]"].join(" ")}>
              {tab.icon(active)}
            </span>
            <span
              className={[
                "text-[11px] font-mono font-bold transition-colors duration-200",
                active ? "text-[#FFFDF7]" : "text-[#6B8A7D]",
              ].join(" ")}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
