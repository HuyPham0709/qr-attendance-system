/** Ảnh bìa sự kiện — vẽ tay bằng SVG thay vì ảnh chụp ngoài (không phụ
 * thuộc mạng/ảnh third-party, luôn hiển thị đúng dù demo offline), chọn
 * 1 trong 3 motif gắn với chủ đề soát vé/sự kiện (cổng an ninh, thẻ đeo
 * QR, lưới tín hiệu) theo hash tên sự kiện — mỗi event có 1 "ảnh" ổn
 * định, không đổi giữa các lần render. */

const PALETTES = [
  { a: "#FF5A36", b: "#C7F36B", glow: "#FF5A36" },
  { a: "#1F362E", b: "#FF5A36", glow: "#2D4D41" },
  { a: "#C7F36B", b: "#14211D", glow: "#1F362E" },
];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function GateMotif({ id }: { id: string }) {
  return (
    <>
      <rect x="18" y="30" width="10" height="60" rx="3" fill={`url(#grad-${id})`} opacity="0.9" />
      <rect x="172" y="30" width="10" height="60" rx="3" fill={`url(#grad-${id})`} opacity="0.9" />
      {[0, 1, 2].map((i) => (
        <line
          key={i}
          x1="28"
          y1={42 + i * 14}
          x2="172"
          y2={42 + i * 14}
          stroke="white"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
      ))}
      <circle cx="100" cy="60" r="16" fill="none" stroke="white" strokeOpacity="0.6" strokeWidth="2.5" />
      <path d="M93 60l5 5 10-11" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

function BadgeMotif({ id }: { id: string }) {
  return (
    <>
      <path d="M100 22 L92 34 H108 Z" fill="white" fillOpacity="0.35" />
      <rect x="72" y="34" width="56" height="66" rx="10" fill={`url(#grad-${id})`} opacity="0.92" />
      <rect x="84" y="48" width="32" height="6" rx="3" fill="white" fillOpacity="0.55" />
      <rect x="84" y="58" width="22" height="5" rx="2.5" fill="white" fillOpacity="0.35" />
      <rect x="84" y="72" width="32" height="20" rx="4" fill="white" fillOpacity="0.16" />
      {[0, 1].map((r) =>
        [0, 1].map((c) => (
          <rect key={`${r}-${c}`} x={88 + c * 14} y={75 + r * 8} width="6" height="6" fill="white" fillOpacity="0.5" />
        ))
      )}
    </>
  );
}

function PulseMotif({ id }: { id: string }) {
  return (
    <>
      {[26, 20, 14].map((r, i) => (
        <circle key={r} cx="100" cy="60" r={r * 1.6} fill="none" stroke="white" strokeOpacity={0.12 + i * 0.08} strokeWidth="2" />
      ))}
      <circle cx="100" cy="60" r="9" fill={`url(#grad-${id})`} />
      {Array.from({ length: 6 }).map((_, i) => {
        const angle = (i / 6) * Math.PI * 2;
        const x = 100 + Math.cos(angle) * 44;
        const y = 60 + Math.sin(angle) * 30;
        return <circle key={i} cx={x} cy={y} r="3" fill="white" fillOpacity="0.5" />;
      })}
    </>
  );
}

const MOTIFS = [GateMotif, BadgeMotif, PulseMotif];

export default function EventCoverArt({ eventId, name }: { eventId: string; name: string }) {
  const h = hashString(eventId || name);
  const palette = PALETTES[h % PALETTES.length];
  const Motif = MOTIFS[Math.floor(h / 3) % MOTIFS.length];
  const gradId = `${eventId}`.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "ev";

  return (
    <svg viewBox="0 0 200 120" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`bg-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.a} stopOpacity="0.35" />
          <stop offset="100%" stopColor={palette.b} stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`grad-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.a} />
          <stop offset="100%" stopColor={palette.b} />
        </linearGradient>
        <radialGradient id={`spot-${gradId}`} cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor={palette.glow} stopOpacity="0.45" />
          <stop offset="100%" stopColor={palette.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="120" fill="#0b1120" />
      <rect width="200" height="120" fill={`url(#bg-${gradId})`} />
      <rect width="200" height="120" fill={`url(#spot-${gradId})`} />
      {/* dot grid */}
      {Array.from({ length: 10 }).map((_, r) =>
        Array.from({ length: 16 }).map((_, c) => (
          <circle key={`${r}-${c}`} cx={c * 14 + 4} cy={r * 14 + 4} r="1" fill="white" fillOpacity="0.06" />
        ))
      )}
      <Motif id={gradId} />
    </svg>
  );
}
