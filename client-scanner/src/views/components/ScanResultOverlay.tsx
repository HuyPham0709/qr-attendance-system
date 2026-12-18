import type { ScanState } from "../../controllers/useScanner";
import type { ScanResponse } from "../../models/types";
import {
  CheckCircle,
  CloudArrowUp,
  Prohibit,
  XCircle,
  WarningOctagon,
  ArrowClockwise,
  MapPin,
  Clock,
  IdentificationCard,
  ShieldCheck
} from "@phosphor-icons/react";

interface Props {
  scanState: ScanState;
  response: ScanResponse | null;
  onReset: () => void;
  onSwitchEvent: () => void;
}

export default function ScanResultOverlay({ scanState, response, onReset, onSwitchEvent }: Props) {
  if (scanState === "idle" || scanState === "scanning") return null;

  const isSuccess = scanState === "success";
  const isOffline = scanState === "offline_pending";
  const isDuplicate = scanState === "duplicate";
  const isInvalid = scanState === "invalid" || scanState === "expired" || scanState === "wrong_geo" || scanState === "wrong_event" || scanState === "not_assigned" || scanState === "revoked" || scanState === "event_not_open";
  const isSystemError = scanState === "system_error";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-md transition-all"
    >
      {/* 1. SERVER CONFIRMED SUCCESS CARD */}
      {isSuccess && response?.attendee && (
        <div className="w-full max-w-md bg-[#0E2A1F] border-2 border-[#16845B] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 text-[#FFFDF7]">
          <div className="w-20 h-20 rounded-full bg-[#16845B]/30 border border-[#16845B] flex items-center justify-center mx-auto text-[#C7F36B]">
            <CheckCircle size={56} weight="fill" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#C7F36B] px-3 py-1 bg-[#16845B]/40 rounded-full inline-block border border-[#C7F36B]/30">
              ● XÁC NHẬN CHÍNH THỨC TỪ SERVER
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white pt-2">
              {response.attendee.fullName}
            </h2>
            <div className="text-sm font-mono text-[#C7F36B] font-bold">
              {response.attendee.ticketTypeName || "Khán Giả"}
            </div>
          </div>

          <div className="bg-[#143B2C] border border-[#1F5540] rounded-2xl p-4 text-xs font-mono text-left space-y-2">
            <div className="flex justify-between">
              <span className="text-[#8E9893]">Thời gian:</span>
              <span className="font-bold text-white">{new Date().toLocaleTimeString("vi-VN")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E9893]">Trạng thái:</span>
              <span className="text-[#C7F36B] font-bold flex items-center gap-1">
                <ShieldCheck size={14} weight="fill" /> Đã ghi sổ CheckInLog
              </span>
            </div>
          </div>

          <button
            onClick={onReset}
            className="w-full bg-[#C7F36B] hover:bg-[#B5E655] text-[#14211D] text-base font-bold uppercase font-mono py-4 rounded-xl shadow-lg transition-all cursor-pointer active:scale-[0.98] min-h-[52px]"
          >
            Quét Khách Tiếp Theo
          </button>
        </div>
      )}

      {/* 2. OFFLINE PENDING DISPATCH SLIP */}
      {isOffline && (
        <div className="w-full max-w-md bg-[#2B1D0B] border-2 border-[#C97812] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 text-[#FFFDF7]">
          <div className="w-20 h-20 rounded-full bg-[#C97812]/30 border border-[#C97812] flex items-center justify-center mx-auto text-[#F59E0B]">
            <CloudArrowUp size={52} weight="bold" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#F59E0B] px-3 py-1 bg-[#C97812]/40 rounded-full inline-block border border-[#F59E0B]/30">
              ⚡ ĐÃ LƯU OFFLINE VÀO THIẾT BỊ
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white pt-2">
              CHỜ XÁC NHẬN VÉ
            </h2>
            <p className="text-xs text-[#E2DDD0] leading-relaxed max-w-xs mx-auto">
              Lượt quét đã lưu trên thiết bị và sẽ gửi khi có mạng. Chưa xác minh được vé; hãy chờ kết quả từ hệ thống trước khi cho khách vào.
            </p>
          </div>

          <div className="bg-[#3D2910] border border-[#523816] rounded-2xl p-4 text-xs font-mono text-left space-y-2">
            <div className="flex justify-between">
              <span className="text-[#D5CEBD]">Hàng đợi ngoại tuyến:</span>
              <span className="font-bold text-[#F59E0B]">IndexedDB v2 Ready</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#D5CEBD]">Thời điểm quét:</span>
              <span className="font-bold text-white">{new Date().toLocaleTimeString("vi-VN")}</span>
            </div>
          </div>

          <button
            onClick={onReset}
            className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#14211D] text-base font-bold uppercase font-mono py-4 rounded-xl shadow-lg transition-all cursor-pointer active:scale-[0.98] min-h-[52px]"
          >
            Tiếp Tục Quét Offline
          </button>
        </div>
      )}

      {/* 3. DUPLICATE TICKET VIOLATION */}
      {isDuplicate && (
        <div className="w-full max-w-md bg-[#2B0E0E] border-2 border-[#C63D3D] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 text-[#FFFDF7]">
          <div className="w-20 h-20 rounded-full bg-[#C63D3D]/30 border border-[#C63D3D] flex items-center justify-center mx-auto text-[#FF6B6B]">
            <Prohibit size={56} weight="bold" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#FF8585] px-3 py-1 bg-[#C63D3D]/40 rounded-full inline-block border border-[#FF8585]/30">
              ✕ CẢNH BÁO QUAY VÒNG VÉ
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white pt-2">
              MÃ VÉ ĐÃ ĐƯỢC DÙNG
            </h2>
            {response?.attendee && (
              <div className="text-sm font-mono text-[#FF8585] font-bold">
                Khách: {response.attendee.fullName}
              </div>
            )}
            <p className="text-xs text-[#E2DDD0] leading-relaxed max-w-xs mx-auto">
              Vé này đã có lượt quét hợp lệ trước đó. Vui lòng giữ khách lại để đối chiếu thông tin với ban tổ chức.
            </p>
          </div>

          <div className="bg-[#3D1414] border border-[#521C1C] rounded-2xl p-4 text-xs font-mono text-left space-y-2">
            <div className="flex justify-between">
              <span className="text-[#D5CEBD]">Lý do từ chối:</span>
              <span className="font-bold text-[#FF6B6B]">DUPLICATE_SCAN</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#D5CEBD]">Thời điểm từ chối:</span>
              <span className="font-bold text-white">{new Date().toLocaleTimeString("vi-VN")}</span>
            </div>
          </div>

          <button
            onClick={onReset}
            className="w-full bg-[#C63D3D] hover:bg-[#B03232] text-white text-base font-bold uppercase font-mono py-4 rounded-xl shadow-lg transition-all cursor-pointer active:scale-[0.98] min-h-[52px]"
          >
            Đã Hiểu · Quét Lượt Khác
          </button>
        </div>
      )}

      {/* 4. INVALID / EXPIRED / REVOKED / WRONG GEO */}
      {isInvalid && (
        <div className="w-full max-w-md bg-[#14211D] border-2 border-[#8E9893] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 text-[#FFFDF7]">
          <div className="w-20 h-20 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mx-auto text-[#FF6B6B]">
            <XCircle size={56} weight="bold" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#8E9893] px-3 py-1 bg-white/10 rounded-full inline-block">
               {scanState === "wrong_event" || scanState === "not_assigned" ? "SAI CA TRỰC" : "TỪ CHỐI BẢO MẬT"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white pt-2">
              {scanState === "revoked"
                ? "VÉ ĐÃ BỊ THU HỒI"
                : scanState === "expired"
                ? "MÃ QR ĐÃ HẾT HẠN"
                : scanState === "wrong_geo"
                ? "SAI VỊ TRÍ CỔNG"
                : scanState === "wrong_event"
                ? "VÉ KHÁC SỰ KIỆN"
                : scanState === "not_assigned"
                ? "CHƯA ĐƯỢC PHÂN CÔNG"
                : scanState === "event_not_open"
                ? "CHƯA MỞ HOẶC ĐÃ ĐÓNG CỔNG"
                : "MÃ VÉ KHÔNG HỢP LỆ"}
            </h2>
            <p className="text-xs text-[#8E9893] leading-relaxed max-w-xs mx-auto">
              {response?.message || "Mã QR không đúng định dạng hoặc không vượt qua kiểm tra mật mã HMAC."}
            </p>
          </div>

          <button
            onClick={scanState === "wrong_event" || scanState === "not_assigned" ? onSwitchEvent : onReset}
            className="w-full bg-white/20 hover:bg-white/30 text-white text-base font-bold uppercase font-mono py-4 rounded-xl transition-all cursor-pointer active:scale-[0.98] min-h-[52px]"
          >
            {scanState === "wrong_event" || scanState === "not_assigned" ? "Chọn lại sự kiện" : "Quét Lại"}
          </button>
        </div>
      )}

      {/* 5. SYSTEM ERROR */}
      {isSystemError && (
        <div className="w-full max-w-md bg-[#2B1212] border-2 border-[#C63D3D] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 text-[#FFFDF7]">
          <div className="w-20 h-20 rounded-full bg-[#C63D3D]/30 border border-[#C63D3D] flex items-center justify-center mx-auto text-[#FF6B6B]">
            <WarningOctagon size={56} weight="bold" />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#FF8585] px-3 py-1 bg-[#C63D3D]/40 rounded-full inline-block">
              LỖI HẠ TẦNG
            </span>
            <h2 className="text-2xl font-black tracking-tight text-white pt-2">
              KHÔNG LƯU ĐƯỢC LƯỢT QUÉT
            </h2>
            <p className="text-xs text-[#E2DDD0] leading-relaxed max-w-xs mx-auto">
              {response?.message || "Bộ nhớ IndexedDB hoặc hệ thống gặp trục trặc tạm thời."}
            </p>
          </div>

          <button
            onClick={onReset}
            className="w-full bg-[#C63D3D] text-white text-base font-bold uppercase font-mono py-4 rounded-xl transition-all cursor-pointer min-h-[52px]"
          >
            Thử Lại Ngay
          </button>
        </div>
      )}
    </div>
  );
}
