import { useState, useEffect } from "react";

interface TimeLeft {
  days: number;
  hours: number;
  mins: number;
  secs: number;
}

function calcTimeLeft(targetDate: Date): TimeLeft {
  const diff = targetDate.getTime() - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, mins: 0, secs: 0 };
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    mins: Math.floor((diff % 3600000) / 60000),
    secs: Math.floor((diff % 60000) / 1000),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

interface Props {
  targetDate: string | Date;
  compact?: boolean;
}

export default function CountdownTimer({ targetDate, compact = false }: Props) {
  const target = typeof targetDate === "string" ? new Date(targetDate) : targetDate;
  const [time, setTime] = useState<TimeLeft>(() => calcTimeLeft(target));

  useEffect(() => {
    const id = setInterval(() => setTime(calcTimeLeft(target)), 1000);
    return () => clearInterval(id);
  }, [target.getTime()]);

  const units: [keyof TimeLeft, string][] = [
    ["days", "Ngày"],
    ["hours", "Giờ"],
    ["mins", "Phút"],
    ["secs", "Giây"],
  ];

  if (compact) {
    return (
      <div className="flex items-center gap-1 font-mono text-sm font-semibold text-[#14211D]">
        <span>{pad(time.days)}d</span>
        <span className="text-[#FF5A36]">:</span>
        <span>{pad(time.hours)}h</span>
        <span className="text-[#FF5A36]">:</span>
        <span>{pad(time.mins)}m</span>
        <span className="text-[#FF5A36]">:</span>
        <span className="text-[#16A34A]">{pad(time.secs)}s</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-2 w-full min-w-0">
      {units.map(([key, label]) => (
        <div key={key} className="min-w-0 text-center">
          <div className="rounded-lg border border-[#2D4D41] bg-[#14211D] px-1 py-2 shadow-inner">
            <span className="font-mono text-lg sm:text-xl font-bold text-[#C7F36B] leading-none tabular-nums">{pad(time[key])}</span>
          </div>
          <span className="block mt-1 text-[9px] font-mono font-bold uppercase tracking-wider text-[#6B8A7D]">{label}</span>
        </div>
      ))}
    </div>
  );
}
