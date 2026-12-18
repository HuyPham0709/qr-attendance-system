import { useState, useId } from "react";
import { Checkbox } from "radix-ui";
import type {
  TicketCounts,
  AttendeeInfo,
  ApiTicketType,
  CheckoutResult,
  FailedRegistration,
} from "../types";
import { formatPrice } from "../data/event";
import { registerAttendee, requestRegistrationCode, ApiError } from "../lib/api";
import {
  Check,
  X,
  Ticket,
  WarningCircle,
  ShieldCheck,
  User,
  Envelope,
  Phone,
  ArrowRight,
  ArrowLeft,
  CircleNotch,
} from "@phosphor-icons/react";

interface Props {
  eventId: string;
  eventName: string;
  ticketTypes: ApiTicketType[];
  tickets: TicketCounts;
  onComplete: (result: CheckoutResult) => void;
  onClose: () => void;
}

interface PersonContact {
  fullName: string;
  email: string;
  phone: string;
}

const TSHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function CheckoutModal({
  eventId,
  eventName,
  ticketTypes,
  tickets,
  onComplete,
  onClose,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [processing, setProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState({ done: 0, total: 0 });
  const [agreed, setAgreed] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    tshirt: "M",
    org: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [challengeIds, setChallengeIds] = useState<string[]>([]);
  const [verificationCodes, setVerificationCodes] = useState<string[]>([]);

  const selectedLines = ticketTypes
    .filter((t) => (tickets[t._id] || 0) > 0)
    .map((t) => ({ ...t, qty: tickets[t._id] || 0 }));

  const subtotal = selectedLines.reduce((s, t) => s + t.price * t.qty, 0);

  const units = selectedLines.flatMap((t) =>
    Array.from({ length: t.qty }, () => ({ ticketTypeId: t._id, ticketName: t.name }))
  );
  const isGroup = units.length > 1;

  const [contacts, setContacts] = useState<PersonContact[]>(() =>
    units.map(() => ({ fullName: "", email: "", phone: "" }))
  );
  const peopleForVerification = isGroup
    ? contacts.map((contact) => ({ email: contact.email }))
    : [{ email: form.email }];

  if (contacts.length !== units.length) {
    setContacts(units.map((_, i) => contacts[i] || { fullName: "", email: "", phone: "" }));
  }

  const updateContact = (index: number, patch: Partial<PersonContact>) => {
    setContacts((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
    const key = `contact_${index}`;
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const hasDirtyData = () => {
    if (isGroup) {
      return contacts.some((c) => c.fullName.trim() || c.email.trim() || c.phone.trim());
    }
    return Boolean(form.name.trim() || form.email.trim() || form.phone.trim());
  };

  const handleSafeClose = () => {
    if (processing) return;
    if (step === 2 && hasDirtyData()) {
      const confirmed = window.confirm("Bạn đang có thông tin đăng ký chưa gửi. Bạn có chắc muốn đóng không?");
      if (!confirmed) return;
    }
    onClose();
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (isGroup) {
      contacts.forEach((c, i) => {
        if (!c.fullName.trim()) {
          e[`contact_${i}_name`] = "Vui lòng nhập họ tên";
        }
        if (!c.email.trim() || !EMAIL_RE.test(c.email)) {
          e[`contact_${i}_email`] = "Email không đúng định dạng";
        }
      });
      const emails = contacts.map((contact) => contact.email.trim().toLowerCase());
      emails.forEach((email, index) => {
        if (email && emails.indexOf(email) !== index) e[`contact_${index}_email`] = "Mỗi vé cần một email riêng";
      });
    } else {
      if (!form.name.trim()) e.name = "Vui lòng nhập họ và tên";
      if (!form.email.trim() || !EMAIL_RE.test(form.email)) e.email = "Email không đúng định dạng";
    }
    if (!agreed) {
      e.agreed = "Vui lòng đọc và xác nhận đồng ý với điều khoản sử dụng vé";
    }
    return e;
  };

  const handleConfirm = async () => {
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    setProcessing(true);
    setApiError(null);

    const people = isGroup
      ? contacts.map((c, i) => ({ ...units[i], ...c }))
      : [{ ...units[0], fullName: form.name, email: form.email, phone: form.phone }];

    setProcessingProgress({ done: 0, total: people.length });

    const issued: string[] = [];
    try {
      for (const person of people) {
        const result = await requestRegistrationCode({
          eventId, ticketTypeId: person.ticketTypeId,
          fullName: person.fullName, email: person.email,
          phone: person.phone || undefined,
          customFields: { tshirtSize: form.tshirt, organization: form.org || undefined },
        });
        issued.push(result.challengeId);
        setProcessingProgress((p) => ({ ...p, done: p.done + 1 }));
      }
      setChallengeIds(issued);
      setVerificationCodes(people.map(() => ""));
      setStep(3);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Không thể gửi mã xác minh. Vui lòng thử lại sau.");
    } finally {
      setProcessing(false);
    }
  };

  const handleVerify = async () => {
    if (verificationCodes.some((code) => !/^[0-9]{6}$/.test(code))) {
      setApiError("Nhập mã xác minh 6 chữ số đã gửi tới từng email.");
      return;
    }
    setStep(4);
    setProcessing(true);
    setApiError(null);
    const people = isGroup
      ? contacts.map((c, i) => ({ ...units[i], ...c }))
      : [{ ...units[0], fullName: form.name, email: form.email, phone: form.phone }];
    setProcessingProgress({ done: 0, total: people.length });
    const succeeded: AttendeeInfo[] = [];
    const failed: FailedRegistration[] = [];
    for (const [index, person] of people.entries()) {
      try {
        const result = await registerAttendee(challengeIds[index], verificationCodes[index]);
        succeeded.push({
          name: result.attendee.fullName,
          email: result.attendee.email,
          phone: result.attendee.phone || "",
          tshirt: form.tshirt,
          org: form.org,
          attendeeId: result.attendee.id,
          ticketCode: result.attendee.ticketCode || result.attendee.id,
          ticketTypeId: person.ticketTypeId,
          ticketName: person.ticketName,
          qty: 1,
          qrDataUrl: result.qrDataUrl,
        });
      } catch (err) {
        failed.push({
          fullName: person.fullName,
          email: person.email,
          ticketName: person.ticketName,
          message: err instanceof ApiError ? err.message : "Đăng ký thất bại, vui lòng thử lại.",
        });
      }
      setProcessingProgress((p) => ({ ...p, done: p.done + 1 }));
    }

    setProcessing(false);

    if (succeeded.length === 0) {
      setStep(3);
      setApiError(failed[0]?.message || "Đăng ký thất bại, vui lòng kiểm tra lại thông tin.");
      return;
    }

    onComplete({ succeeded, failed });
  };

  const stepLabels = [
    { num: 1, title: "Xác nhận vé" },
    { num: 2, title: "Thông tin cá nhân" },
    { num: 3, title: "Xác minh email" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#14211D]/75 backdrop-blur-xs transition-opacity"
        onClick={handleSafeClose}
      />

      {/* Main Container — Editorial Ticket / Paper Theme */}
      <div className="relative w-full sm:max-w-xl bg-[#FFFDF7] border border-[#E2DDD0] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden text-[#14211D] z-10">
        {/* Header with Event Context */}
        <div className="px-6 py-4 border-b border-[#E2DDD0] bg-[#FFFDF7] flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#FF5A36] bg-[#FF5A36]/10 px-2 py-0.5 rounded">
                PHIẾU ĐĂNG KÝ
              </span>
              <span className="text-xs text-[#8E9893] truncate">
                {units.length} vé được chọn
              </span>
            </div>
            <h2
              id="checkout-dialog-title"
              className="text-lg sm:text-xl font-black text-[#14211D] tracking-tight mt-1 truncate"
            >
              {eventName}
            </h2>
          </div>

          {step < 4 && (
            <button
              type="button"
              onClick={handleSafeClose}
              className="w-9 h-9 rounded-full bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#8E9893] hover:text-[#14211D] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Đóng phiếu đăng ký"
            >
              <X size={18} weight="bold" />
            </button>
          )}
        </div>

        {/* Stepper Navigation */}
        {step < 4 && (
          <div className="px-6 py-3 bg-[#F4F1E8]/70 border-b border-[#E2DDD0] shrink-0">
            <div className="flex items-center justify-between">
              {stepLabels.map((s, idx) => {
                const isActive = s.num === step;
                const isDone = s.num < step;
                return (
                  <div key={s.num} className="flex items-center flex-1 last:flex-none">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold transition-all ${
                          isDone
                            ? "bg-[#16845B] text-[#FFFDF7]"
                            : isActive
                              ? "bg-[#FF5A36] text-[#FFFDF7] ring-2 ring-[#FF5A36]/30 ring-offset-2 ring-offset-[#F4F1E8]"
                              : "bg-[#E2DDD0] text-[#8E9893]"
                        }`}
                      >
                        {isDone ? <Check size={14} weight="bold" /> : s.num}
                      </div>
                      <span
                        className={`text-xs font-bold whitespace-nowrap hidden xs:inline ${
                          isActive
                            ? "text-[#14211D]"
                            : isDone
                              ? "text-[#16845B]"
                              : "text-[#8E9893]"
                        }`}
                      >
                        {s.title}
                      </span>
                    </div>

                    {idx < stepLabels.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 mx-3 transition-colors ${
                          isDone ? "bg-[#16845B]" : "bg-[#E2DDD0]"
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* STEP 1: Xác nhận vé */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#14211D] uppercase tracking-wider font-mono">
                  Chi Tiết Vé Đăng Ký
                </h3>
                <span className="text-xs text-[#8E9893] font-mono">
                  {units.length} người tham dự
                </span>
              </div>

              {/* Tickets Table */}
              <div className="rounded-2xl bg-[#F4F1E8] border border-[#E2DDD0] divide-y divide-[#E2DDD0] overflow-hidden">
                {selectedLines.map((t) => (
                  <div
                    key={t._id}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <h4 className="font-bold text-base text-[#14211D]">{t.name}</h4>
                      <p className="text-xs text-[#6B8A7D] mt-0.5 font-mono">
                        Đơn giá: {t.price === 0 ? "Miễn phí" : formatPrice(t.price)} • Số lượng:{" "}
                        <strong className="text-[#14211D]">{t.qty} vé</strong>
                      </p>
                    </div>
                    <div className="text-right">
                      {t.price === 0 ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#16845B]/15 text-[#16845B] font-mono font-bold text-xs">
                          MIỄN PHÍ
                        </span>
                      ) : (
                        <span className="font-mono font-bold text-base text-[#14211D]">
                          {formatPrice(t.price * t.qty)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Cost & Policy Notice */}
              {subtotal === 0 ? (
                <div className="rounded-xl bg-[#16845B]/10 border border-[#16845B]/30 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-[#16845B]">
                    <ShieldCheck size={20} weight="bold" />
                    <span className="font-medium">Tổng chi phí sự kiện:</span>
                  </div>
                  <span className="font-mono font-black text-lg text-[#16845B]">
                    0 đ (MIỄN PHÍ)
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[#FFF9F2] border border-[#FF5A36]/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#14211D]">
                      Số tiền cần chuẩn bị:
                    </span>
                    <span className="font-mono font-black text-xl text-[#FF5A36]">
                      {formatPrice(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 text-xs text-[#8EA399] leading-relaxed border-t border-[#FF5A36]/15 pt-2.5">
                    <WarningCircle size={18} className="text-[#FF5A36] shrink-0 mt-0.5" weight="bold" />
                    <p className="text-[#14211D]/80">
                      <strong>Lưu ý quan trọng:</strong> Hệ thống hiện chỉ ghi nhận giữ chỗ và cấp mã QR danh tính,{" "}
                      <em>không thực hiện thu tiền trực tuyến</em>. Ban tổ chức sẽ hướng dẫn đối chiếu và thu phí tại quầy đón tiếp (nếu có).
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Form người tham dự */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h3 className="font-bold text-sm text-[#14211D] uppercase tracking-wider font-mono">
                  {isGroup
                    ? `Thông Tin ${units.length} Người Tham Dự`
                    : "Thông Tin Người Nhận Vé"}
                </h3>
                <p className="text-xs text-[#8E9893] mt-0.5">
                  Mỗi người tham dự sẽ nhận một mã vé QR riêng biệt theo địa chỉ email.
                </p>
              </div>

              {apiError && (
                <div className="rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-4 py-3 text-xs text-[#FF5A36] flex items-center gap-2">
                  <WarningCircle size={16} weight="bold" className="shrink-0" />
                  <span>{apiError}</span>
                </div>
              )}

              {isGroup ? (
                /* Group Section: List of individual attendees */
                <div className="space-y-4">
                  {units.map((u, i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-[#E2DDD0] bg-[#F4F1E8]/60 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-[#E2DDD0] pb-2">
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#FF5A36]">
                          Người tham dự #{i + 1}
                        </span>
                        <span className="text-xs font-mono text-[#6B8A7D]">
                          Vé: <strong className="text-[#14211D]">{u.ticketName}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor={`contact_name_${i}`}
                            className="block text-xs font-bold text-[#14211D] mb-1"
                          >
                            Họ và tên <span className="text-[#FF5A36]">*</span>
                          </label>
                          <input
                            id={`contact_name_${i}`}
                            type="text"
                            autoComplete="name"
                            placeholder="Nguyễn Văn A"
                            value={contacts[i]?.fullName || ""}
                            onChange={(e) => updateContact(i, { fullName: e.target.value })}
                            className={`w-full bg-[#FFFDF7] border rounded-lg px-3 py-2 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors ${
                              errors[`contact_${i}_name`]
                                ? "border-[#FF5A36]"
                                : "border-[#E2DDD0]"
                            }`}
                          />
                          {errors[`contact_${i}_name`] && (
                            <p className="text-[11px] text-[#FF5A36] mt-1 font-mono">
                              {errors[`contact_${i}_name`]}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor={`contact_email_${i}`}
                            className="block text-xs font-bold text-[#14211D] mb-1"
                          >
                            Email nhận vé riêng <span className="text-[#FF5A36]">*</span>
                          </label>
                          <input
                            id={`contact_email_${i}`}
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="email@domain.com"
                            value={contacts[i]?.email || ""}
                            onChange={(e) => updateContact(i, { email: e.target.value })}
                            className={`w-full bg-[#FFFDF7] border rounded-lg px-3 py-2 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors ${
                              errors[`contact_${i}_email`]
                                ? "border-[#FF5A36]"
                                : "border-[#E2DDD0]"
                            }`}
                          />
                          {errors[`contact_${i}_email`] && (
                            <p className="text-[11px] text-[#FF5A36] mt-1 font-mono">
                              {errors[`contact_${i}_email`]}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`contact_phone_${i}`}
                          className="block text-xs font-medium text-[#6B8A7D] mb-1"
                        >
                          Số điện thoại (tùy chọn)
                        </label>
                        <input
                          id={`contact_phone_${i}`}
                          type="tel"
                          autoComplete="tel"
                          inputMode="tel"
                          placeholder="0912 345 678"
                          value={contacts[i]?.phone || ""}
                          onChange={(e) => updateContact(i, { phone: e.target.value })}
                          className="w-full bg-[#FFFDF7] border border-[#E2DDD0] rounded-lg px-3 py-2 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors"
                        />
                      </div>
                    </div>
                  ))}
                  <p className="text-xs text-[#8E9893] font-mono">
                    * Lưu ý: Mỗi người tham gia cần email riêng biệt vì máy chủ chỉ phát hành 1 vé duy nhất cho mỗi địa chỉ email trong sự kiện này.
                  </p>
                </div>
              ) : (
                /* Single Attendee Form */
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="single-name"
                      className="block text-xs font-bold text-[#14211D] mb-1"
                    >
                      Họ và tên <span className="text-[#FF5A36]">*</span>
                    </label>
                    <input
                      id="single-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Nguyễn Văn An"
                      value={form.name}
                      onChange={(e) => {
                        setForm({ ...form, name: e.target.value });
                        if (errors.name) setErrors({ ...errors, name: "" });
                      }}
                      className={`w-full bg-[#F4F1E8] border rounded-xl px-3.5 py-2.5 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors ${
                        errors.name ? "border-[#FF5A36]" : "border-[#E2DDD0]"
                      }`}
                    />
                    {errors.name && (
                      <p className="text-[11px] text-[#FF5A36] mt-1 font-mono">{errors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="single-email"
                      className="block text-xs font-bold text-[#14211D] mb-1"
                    >
                      Email nhận mã vé QR <span className="text-[#FF5A36]">*</span>
                    </label>
                    <input
                      id="single-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder="nguyenvanan@example.com"
                      value={form.email}
                      onChange={(e) => {
                        setForm({ ...form, email: e.target.value });
                        if (errors.email) setErrors({ ...errors, email: "" });
                      }}
                      className={`w-full bg-[#F4F1E8] border rounded-xl px-3.5 py-2.5 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors ${
                        errors.email ? "border-[#FF5A36]" : "border-[#E2DDD0]"
                      }`}
                    />
                    {errors.email && (
                      <p className="text-[11px] text-[#FF5A36] mt-1 font-mono">{errors.email}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="single-phone"
                      className="block text-xs font-medium text-[#6B8A7D] mb-1"
                    >
                      Số điện thoại <span className="text-[#8E9893]">(tùy chọn)</span>
                    </label>
                    <input
                      id="single-phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="0912 345 678"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full bg-[#F4F1E8] border border-[#E2DDD0] rounded-xl px-3.5 py-2.5 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Organization & T-shirt Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label
                    htmlFor="select-tshirt"
                    className="block text-xs font-bold text-[#14211D] mb-1"
                  >
                    Size áo sự kiện
                  </label>
                  <select
                    id="select-tshirt"
                    value={form.tshirt}
                    onChange={(e) => setForm({ ...form, tshirt: e.target.value })}
                    className="w-full bg-[#F4F1E8] border border-[#E2DDD0] rounded-xl px-3.5 py-2.5 text-sm text-[#14211D] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors cursor-pointer"
                  >
                    {TSHIRT_SIZES.map((s) => (
                      <option key={s} value={s}>
                        Size {s}
                      </option>
                    ))}
                  </select>
                  {isGroup && (
                    <span className="text-[11px] text-[#8E9893] mt-0.5 block">
                      Áp dụng chung cho cả nhóm
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="input-org"
                    className="block text-xs font-bold text-[#14211D] mb-1"
                  >
                    Tổ chức / Trường học
                  </label>
                  <input
                    id="input-org"
                    type="text"
                    placeholder="Đại học Công nghệ..."
                    value={form.org}
                    onChange={(e) => setForm({ ...form, org: e.target.value })}
                    className="w-full bg-[#F4F1E8] border border-[#E2DDD0] rounded-xl px-3.5 py-2.5 text-sm text-[#14211D] placeholder-[#8E9893]/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors"
                  />
                </div>
              </div>

              {/* Accessible Agreement with Radix Checkbox */}
              <div
                className={`rounded-xl border p-4 transition-colors ${
                  agreed
                    ? "border-[#16845B]/40 bg-[#16845B]/10"
                    : errors.agreed
                      ? "border-[#FF5A36]/50 bg-[#FF5A36]/10"
                      : "border-[#E2DDD0] bg-[#F4F1E8]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <Checkbox.Root
                    id="checkout-agreement"
                    checked={agreed}
                    onCheckedChange={(checked) => {
                      setAgreed(checked === true);
                      if (errors.agreed) setErrors((prev) => ({ ...prev, agreed: "" }));
                    }}
                    className="w-5 h-5 rounded-md border-2 border-[#8E9893] data-[state=checked]:bg-[#FF5A36] data-[state=checked]:border-[#FF5A36] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 cursor-pointer shrink-0 mt-0.5"
                  >
                    <Checkbox.Indicator className="text-[#FFFDF7]">
                      <Check size={14} weight="bold" />
                    </Checkbox.Indicator>
                  </Checkbox.Root>

                  <label
                    htmlFor="checkout-agreement"
                    className="text-xs text-[#14211D] leading-relaxed cursor-pointer select-none"
                  >
                    Tôi xác nhận thông tin đăng ký là chính xác và hiểu rằng{" "}
                    <strong className="text-[#FF5A36]">mỗi mã vé QR chỉ có giá trị 01 lần quét</strong>{" "}
                    khi qua cổng soát vé. Nghiêm cấm chia sẻ, chuyển nhượng hoặc làm giả vé dưới mọi hình thức.
                  </label>
                </div>
                {errors.agreed && (
                  <p className="text-[11px] text-[#FF5A36] mt-2 font-mono pl-8">
                    {errors.agreed}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="font-bold text-[#14211D]">Xác minh email trước khi cấp vé</h3>
              <p className="text-sm text-[#6B8A7D]">Mã gồm 6 chữ số, có hiệu lực 10 phút. Mỗi người nhập mã từ email của mình.</p>
              {apiError && <p role="alert" className="text-sm text-[#B93820]">{apiError}</p>}
              {peopleForVerification.map((person, index) => (
                <div key={index}>
                  <label htmlFor={`verify-code-${index}`} className="block text-sm font-medium text-[#14211D] mb-1">Mã gửi tới {person.email}</label>
                  <input id={`verify-code-${index}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                    value={verificationCodes[index] || ""}
                    onChange={(event) => setVerificationCodes((previous) => previous.map((value, i) => i === index ? event.target.value.replace(/\D/g, "") : value))}
                    className="w-full rounded-xl border border-[#E2DDD0] bg-[#FFFDF7] px-4 py-3 text-[#14211D] tracking-[0.35em] font-mono focus-visible:outline-2 focus-visible:outline-[#FF5A36]" />
                </div>
              ))}
            </div>
          )}

          {/* STEP 4: Processing */}
          {step === 4 && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-5">
              <div className="relative w-20 h-20 flex items-center justify-center">
                <CircleNotch size={64} className="animate-spin text-[#FF5A36]" weight="bold" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Ticket size={24} className="text-[#16845B]" weight="duotone" />
                </div>
              </div>

              <div>
                <h4 className="text-xl font-black text-[#14211D] tracking-tight">
                  Đang Tạo Mã Vé QR An Toàn
                </h4>
                <p className="text-sm text-[#8E9893] mt-1 font-mono">
                  {processingProgress.total > 1
                    ? `Đang ký số & xuất vé: ${processingProgress.done}/${processingProgress.total} người...`
                    : "Đang mã hóa chữ ký số HMAC-SHA256..."}
                </p>
              </div>

              <div className="flex gap-1.5 pt-2">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-2.5 h-2.5 rounded-full bg-[#C7F36B] border border-[#16845B]"
                    style={{
                      animation: "pulse 1.2s ease-in-out infinite",
                      animationDelay: `${i * 0.2}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {step < 4 && (
          <div className="px-6 py-4 border-t border-[#E2DDD0] bg-[#FFFDF7] flex items-center gap-3 shrink-0">
            {step === 1 ? (
              <>
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="flex-1 py-3 px-4 rounded-xl border border-[#E2DDD0] text-[#14211D] font-bold text-sm hover:bg-[#F4F1E8] transition-colors cursor-pointer min-h-[48px]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex-[2] py-3 px-4 rounded-xl bg-[#FF5A36] hover:bg-[#e04a28] text-[#FFFDF7] font-bold text-sm transition-all active:scale-[0.98] shadow-md shadow-[#FF5A36]/20 flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
                >
                  <span>Tiếp Tục Điền Thông Tin</span>
                  <ArrowRight size={16} weight="bold" />
                </button>
              </>
            ) : step === 2 ? (
              <>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={processing}
                  className="flex-1 py-3 px-4 rounded-xl border border-[#E2DDD0] text-[#14211D] font-bold text-sm hover:bg-[#F4F1E8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[48px]"
                >
                  <ArrowLeft size={16} weight="bold" />
                  <span>Quay lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={processing}
                  className="flex-[2] py-3 px-4 rounded-xl bg-[#FF5A36] hover:bg-[#e04a28] text-[#FFFDF7] font-bold text-sm transition-all active:scale-[0.98] shadow-md shadow-[#FF5A36]/20 flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
                >
                  <Check size={18} weight="bold" />
                  <span>{processing ? 'Đang gửi mã xác minh...' : 'Gửi mã xác minh email'}</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={handleSafeClose} className="flex-1 py-3 rounded-xl border border-[#E2DDD0] text-[#14211D] min-h-[48px]">Đóng</button>
                <button type="button" onClick={handleVerify} disabled={processing} className="flex-[2] py-3 rounded-xl bg-[#FF5A36] text-[#FFFDF7] font-bold min-h-[48px] disabled:opacity-50">Xác minh và nhận vé</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
