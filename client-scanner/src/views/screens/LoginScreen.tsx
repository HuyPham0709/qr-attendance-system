import { useState } from "react";
import type { StaffUser } from "../../models/types";
import { login, ApiError } from "../../models/api";
import {
  QrCode,
  ShieldCheck,
  Broadcast,
  CheckCircle,
  WifiHigh,
  Key,
  EnvelopeSimple,
  ArrowRight,
  IdentificationCard,
  Camera
} from "@phosphor-icons/react";

interface Props {
  onLogin: (user: StaffUser) => void;
}

export default function LoginScreen({ onLogin }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Vui lòng nhập đầy đủ email và mật khẩu soát vé.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const user = await login(email, password);
      if (user) {
        onLogin(user);
      } else {
        setError("Email hoặc mật khẩu không chính xác.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Đăng nhập thất bại, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail("scanner@demo.com");
    setPassword("123456");
    setError("");
  };

  return (
    <div className="min-h-dvh bg-[#14211D] text-[#FFFDF7] flex flex-col lg:flex-row">
      {/* Left Operations Console Desk (Hidden on mobile) */}
      <div className="hidden lg:flex flex-1 p-12 flex-col justify-between border-r border-[#20332D] relative overflow-hidden">
        {/* Subtle grid line */}
        <div
          className="absolute inset-0 opacity-4 pointer-events-none"
          style={{
            backgroundImage: "linear-gradient(#C7F36B 1px, transparent 1px), linear-gradient(to right, #C7F36B 1px, transparent 1px)",
            backgroundSize: "36px 36px"
          }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center font-bold shadow-sm">
              <QrCode size={24} weight="bold" />
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight flex items-center gap-2">
                GATE SCANNER
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C7F36B] text-[#14211D] font-black uppercase">
                  INSTRUMENT
                </span>
              </div>
              <div className="text-xs text-[#8E9893] font-mono">Field Terminal Client v2.0</div>
            </div>
          </div>

          <div className="space-y-4 max-w-md">
            <h1 className="text-3xl font-black tracking-tight leading-tight">
              Thiết Bị Kiểm Soát Vé Tại Cổng Thực Địa
            </h1>
            <p className="text-sm text-[#8E9893] leading-relaxed">
              Dành riêng cho nhân sự soát vé và điều phối luồng vào. Hỗ trợ quét camera tốc độ cao,
              xác thực chữ ký HMAC và tự động lưu ngoại tuyến khi mất sóng.
            </p>

            {/* Field Status Instrument Box */}
            <div className="bg-[#1E2E29] border border-[#2B4039] rounded-2xl p-5 space-y-3 font-mono text-xs mt-6">
              <div className="flex items-center justify-between pb-2 border-b border-[#2B4039]">
                <span className="text-[#8E9893]">CẢM BIẾN QUÉT</span>
                <span className="text-[#C7F36B] flex items-center gap-1.5 font-bold">
                  <Camera size={14} weight="bold" /> BarcodeDetector + ZXing
                </span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-[#2B4039]">
                <span className="text-[#8E9893]">HÀNG ĐỢI OFFLINE</span>
                <span className="text-[#FFFDF7] font-bold">IndexedDB Zero-Loss v2</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#8E9893]">ĐỒNG BỘ IDEMPOTENT</span>
                <span className="text-[#C7F36B] font-bold">ClientScanId Protected</span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs font-mono text-[#8E9893] pt-6 border-t border-[#20332D] flex items-center justify-between">
          <span>Gate Operations Protocol</span>
          <span>Security Hardened 2026</span>
        </div>
      </div>

      {/* Right Login Form (Full width on mobile) */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-6">
          {/* Mobile Brand Header */}
          <div className="lg:hidden text-center space-y-2 mb-4">
            <div className="w-12 h-12 rounded-xl bg-[#FF5A36] text-white flex items-center justify-center font-bold mx-auto shadow-md">
              <QrCode size={28} weight="bold" />
            </div>
            <h2 className="text-xl font-black tracking-tight">GATE SCANNER</h2>
            <div className="text-xs font-mono text-[#8E9893]">Thiết Bị Soát Vé Thực Địa</div>
          </div>

          <div className="bg-[#1E2E29] border border-[#2B4039] rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
            <div>
              <div className="text-[11px] font-mono text-[#C7F36B] uppercase tracking-wider font-bold">
                XÁC THỰC CA TRỰC
              </div>
              <h2 className="text-xl font-black tracking-tight mt-1">Đăng Nhập Ca Soát Vé</h2>
            </div>

            {error && (
              <div className="p-3 bg-[#FCEEEE]/15 border border-[#C63D3D]/40 rounded-lg text-xs text-[#FF8585] font-medium leading-relaxed flex items-start gap-2">
                <span className="font-bold shrink-0">✕</span>
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono uppercase text-[#8E9893] block mb-1.5 font-bold">
                  Email nhân viên
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E9893]">
                    <EnvelopeSimple size={18} />
                  </span>
                  <input
                    type="email"
                    placeholder="scanner@demo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                    className="w-full bg-[#14211D] border border-[#2B4039] focus:border-[#FF5A36] text-white placeholder:text-[#48534E] rounded-xl pl-10 pr-4 py-3 text-sm outline-none transition-colors touch-target font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-mono uppercase text-[#8E9893] block mb-1.5 font-bold">
                  Mật khẩu
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E9893]">
                    <Key size={18} />
                  </span>
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                    className="w-full bg-[#14211D] border border-[#2B4039] focus:border-[#FF5A36] text-white placeholder:text-[#48534E] rounded-xl pl-10 pr-4 py-3 text-sm outline-none transition-colors touch-target font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogin}
                disabled={loading}
                className="w-full bg-[#FF5A36] hover:bg-[#E84824] text-white font-bold rounded-xl py-3.5 text-sm uppercase font-mono tracking-wider transition-all disabled:opacity-50 cursor-pointer shadow-md active:scale-[0.98] touch-target flex items-center justify-center gap-2"
              >
                {loading ? "Đang kết nối..." : "Bắt Đầu Ca Trực"}
                {!loading && <ArrowRight size={16} weight="bold" />}
              </button>
            </div>

            {/* Quick Demo Fill Button */}
            <div className="pt-3 border-t border-[#2B4039]">
              <button
                type="button"
                onClick={fillDemo}
                className="w-full py-2.5 px-3 rounded-lg border border-[#2B4039] bg-[#14211D] hover:bg-[#1E2E29] text-xs font-mono text-[#C7F36B] transition-colors cursor-pointer text-center"
              >
                ⚡ Điền tài khoản demo: <span className="underline">scanner@demo.com</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
