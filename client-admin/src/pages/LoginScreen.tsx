import React, { useState } from 'react'
import { Input } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { loginApi, verify2FAApi, setup2FAApi, confirmSetup2FAApi, AuthUser } from '../services/authService'
import {
  QrCode,
  ShieldCheck,
  Broadcast,
  CheckCircle,
  Eye,
  EyeSlash,
  ArrowRight,
  IdentificationCard,
  LockKey,
  UsersThree
} from '@phosphor-icons/react'

interface LoginScreenProps {
  onLogin: (user: AuthUser) => void
}

type Step = 'credentials' | '2fa-verify' | '2fa-setup'

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [step, setStep] = useState<Step>('credentials')
  const [pendingToken, setPendingToken] = useState('')
  const [code, setCode] = useState('')
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('')
  const [manualSecret, setManualSecret] = useState('')

  function handleAuthUser(user: AuthUser) {
    if (user.role === 'scanner_staff') {
      setError('Tài khoản Nhân viên Soát vé vui lòng dùng app Scanner (cổng 5174) dành riêng cho thiết bị kiểm soát.')
      setStep('credentials')
      setCode('')
      return
    }
    onLogin(user)
  }

  async function handleLogin() {
    setError('')
    if (!email || !password) {
      setError('Vui lòng nhập đầy đủ Email và Mật khẩu.')
      return
    }

    setLoading(true)
    try {
      const result = await loginApi(email, password)

      if (result.kind === 'session') {
        handleAuthUser(result.user)
        return
      }

      if (result.kind === 'requires2FA') {
        setPendingToken(result.pendingToken)
        setStep('2fa-verify')
        return
      }

      setPendingToken(result.pendingToken)
      const setupData = await setup2FAApi(result.pendingToken)
      setQrCodeDataUrl(setupData.qrCodeDataUrl)
      setManualSecret(setupData.secret)
      setStep('2fa-setup')
    } catch (err: any) {
      setError(err.message || 'Không thể kết nối đến máy chủ.')
    } finally {
      setLoading(false)
    }
  }

  async function handleVerify2FA() {
    setError('')
    if (code.length !== 6) {
      setError('Nhập đủ 6 chữ số từ ứng dụng xác thực.')
      return
    }
    setLoading(true)
    try {
      const { user } = await verify2FAApi(pendingToken, code)
      handleAuthUser(user)
    } catch (err: any) {
      setError(err.message || 'Mã xác thực không chính xác hoặc đã hết hạn.')
      setCode('')
    } finally {
      setLoading(false)
    }
  }

  async function handleConfirm2FASetup() {
    setError('')
    if (code.length !== 6) {
      setError('Nhập đủ 6 chữ số từ ứng dụng xác thực.')
      return
    }
    setLoading(true)
    try {
      const { user } = await confirmSetup2FAApi(pendingToken, code)
      handleAuthUser(user)
    } catch (err: any) {
      setError(err.message || 'Mã xác thực không đúng.')
      setCode('')
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword('123456')
    setError('')
  }

  return (
    <div className="min-h-screen flex bg-[#F4F1E8] text-[#14211D]">
      {/* Left Operations Venue Board */}
      <div className="hidden lg:flex w-5/12 bg-[#14211D] text-[#FFFDF7] flex-col justify-between p-12 relative overflow-hidden border-r border-[#20332D]">
        {/* Subtle venue grid background */}
        <div
          className="absolute inset-0 opacity-4"
          style={{
            backgroundImage: 'linear-gradient(#C7F36B 1px, transparent 1px), linear-gradient(to right, #C7F36B 1px, transparent 1px)',
            backgroundSize: '32px 32px'
          }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center shadow-md">
              <QrCode size={24} weight="bold" />
            </div>
            <div>
              <div className="text-white font-bold text-lg tracking-tight flex items-center gap-2">
                VENUE DESK
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C7F36B] text-[#14211D] font-extrabold uppercase">
                  v2.0
                </span>
              </div>
              <div className="text-[#8E9893] text-xs font-mono">Event Control Room System</div>
            </div>
          </div>

          {/* Operational Shift & Gate Board */}
          <div className="space-y-4 mb-8">
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#8E9893] flex items-center gap-2">
              <Broadcast size={14} className="text-[#C7F36B]" />
              Bảng Giám Sát Vận Hành Thực Địa
            </div>

            <div className="bg-[#1E2E29] border border-[#2B4039] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#2B4039]">
                <div>
                  <div className="text-xs text-[#8E9893] uppercase font-mono">Trạng thái mã hóa QR</div>
                  <div className="text-sm font-semibold text-[#FFFDF7]">AES-256-GCM + HMAC-SHA256</div>
                </div>
                <span className="px-2 py-1 rounded text-[11px] font-mono bg-[#EAF6F0]/15 text-[#C7F36B] border border-[#C7F36B]/30 flex items-center gap-1">
                  <CheckCircle size={13} weight="fill" /> Active
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-[#2B4039]/60">
                  <span className="text-[#8E9893] font-mono">Cổng 01 (Gate A - VIP)</span>
                  <span className="text-[#FFFDF7] font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" /> Sẵn sàng soát vé
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#2B4039]/60">
                  <span className="text-[#8E9893] font-mono">Cổng 02 (Gate B - Khán giả)</span>
                  <span className="text-[#FFFDF7] font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" /> Sẵn sàng soát vé
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#8E9893] font-mono">Hàng đợi Ngoại tuyến (Offline Queue)</span>
                  <span className="text-[#C7F36B] font-mono">IndexedDB v2 · Auto Sync</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#1E2E29]/60 border border-[#2B4039] rounded-lg p-3">
                <div className="text-[10px] font-mono uppercase text-[#8E9893]">Phân quyền truy cập</div>
                <div className="text-xs font-semibold text-[#FFFDF7] mt-0.5">Super Admin &amp; Organizer</div>
              </div>
              <div className="bg-[#1E2E29]/60 border border-[#2B4039] rounded-lg p-3">
                <div className="text-[10px] font-mono uppercase text-[#8E9893]">Bảo mật phiên</div>
                <div className="text-xs font-semibold text-[#C7F36B] mt-0.5">HttpOnly Cookie + JWT</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[#8E9893] text-xs font-mono border-t border-[#20332D] pt-4 flex items-center justify-between">
          <span>Venue Signal Protocol</span>
          <span>Security Hardened · 2026</span>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-[#FFFDF7] border border-[#E2DDD0] rounded-2xl p-8 shadow-sm">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F4F1E8] text-[#48534E] text-xs font-mono font-medium mb-3 border border-[#E2DDD0]">
              <LockKey size={14} className="text-[#FF5A36]" />
              BÀN ĐIỀU HÀNH HỆ THỐNG
            </div>
            <h1 className="text-2xl font-black text-[#14211D] tracking-tight">Đăng nhập Quản trị</h1>
            <p className="text-sm text-[#48534E] mt-1">
              Truy cập trung tâm giám sát soát vé và điều phối người tham dự.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-[#FCEEEE] border border-[#C63D3D]/30 rounded-lg text-xs text-[#C63D3D] font-medium flex items-start gap-2 leading-relaxed">
              <span className="font-bold shrink-0 mt-0.5">✕</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={e => { e.preventDefault(); handleLogin() }} className="space-y-4">
            <Input
              label="Địa chỉ Email"
              type="email"
              placeholder="admin@demo.com"
              value={email}
              onChange={setEmail}
            />

            <Input
              label="Mật khẩu"
              type={showPw ? 'text' : 'password'}
              placeholder="••••••••"
              value={password}
              onChange={setPassword}
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPw(p => !p)}
                  aria-label="Hiện mật khẩu"
                  className="hover:text-[#14211D] transition-colors cursor-pointer"
                >
                  {showPw ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              }
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={loading}
              className="w-full mt-2 font-bold"
            >
              {loading ? 'Đang xác thực...' : 'Đăng Nhập Vào Bàn Điều Hành'}
            </Button>
          </form>

          {/* Quick Demo Fill Buttons */}
          <div className="mt-6 pt-5 border-t border-[#E2DDD0]">
            <div className="text-[11px] font-mono uppercase text-[#8E9893] mb-2.5">
              Tài khoản thử nghiệm nhanh (Mật khẩu: 123456):
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@demo.com')}
                className="px-2.5 py-1.5 text-xs text-left rounded-md border border-[#E2DDD0] bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#14211D] font-medium transition-colors cursor-pointer"
              >
                <span className="font-bold block">Super Admin</span>
                <span className="text-[10px] text-[#8E9893] font-mono">admin@demo.com</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('organizer@demo.com')}
                className="px-2.5 py-1.5 text-xs text-left rounded-md border border-[#E2DDD0] bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#14211D] font-medium transition-colors cursor-pointer"
              >
                <span className="font-bold block">Ban Tổ Chức</span>
                <span className="text-[10px] text-[#8E9893] font-mono">organizer@demo.com</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2FA Verification Modal */}
      <Modal
        open={step === '2fa-verify'}
        onClose={() => setStep('credentials')}
        title="Xác thực 2 Bước (2FA)"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#48534E]">
            Nhập mã 6 chữ số từ ứng dụng xác thực (Google Authenticator / Authy):
          </p>
          <input
            type="text"
            maxLength={6}
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="w-full text-center text-2xl tracking-[0.5em] font-mono py-3 border border-[#E2DDD0] rounded-lg bg-[#FFFDF7] outline-none focus:border-[#FF5A36]"
          />
          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => setStep('credentials')} className="flex-1">
              Quay lại
            </Button>
            <Button variant="primary" onClick={handleVerify2FA} disabled={loading || code.length !== 6} className="flex-1">
              {loading ? 'Đang kiểm tra...' : 'Xác Nhận'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* 2FA Setup Modal */}
      <Modal
        open={step === '2fa-setup'}
        onClose={() => setStep('credentials')}
        title="Thiết Lập Xác Thực 2 Bước (2FA)"
      >
        <div className="space-y-4 text-center">
          <p className="text-sm text-[#48534E]">
            Tài khoản quản trị yêu cầu bật 2FA. Vui lòng quét mã QR dưới đây bằng Google Authenticator:
          </p>
          {qrCodeDataUrl && (
            <div className="flex justify-center p-3 bg-white border border-[#E2DDD0] rounded-lg inline-block mx-auto">
              <img src={qrCodeDataUrl} alt="2FA QR Code" className="w-44 h-44" />
            </div>
          )}
          {manualSecret && (
            <div className="text-xs font-mono p-2 bg-[#F4F1E8] rounded border border-[#E2DDD0] text-[#14211D]">
              Khóa dự phòng: {manualSecret}
            </div>
          )}
          <input
            type="text"
            maxLength={6}
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="Nhập mã 6 số từ app"
            className="w-full text-center text-xl tracking-widest font-mono py-2.5 border border-[#E2DDD0] rounded-lg bg-[#FFFDF7] outline-none focus:border-[#FF5A36]"
          />
          <Button variant="primary" onClick={handleConfirm2FASetup} disabled={loading || code.length !== 6} className="w-full font-bold">
            Hoàn Tất Kích Hoạt 2FA
          </Button>
        </div>
      </Modal>
    </div>
  )
}
