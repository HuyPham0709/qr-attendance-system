import { useState } from "react";
import { Dialog } from "radix-ui";
import type { ManualCheckInState, ManualCheckInActions } from "../../controllers/useManualCheckIn";
import type { Attendee } from "../../models/types";
import {
  MagnifyingGlass,
  X,
  User,
  CheckCircle,
  WarningCircle,
  IdentificationCard,
  DeviceMobile,
  Info,
  ArrowsClockwise,
} from "@phosphor-icons/react";

interface Props {
  state: ManualCheckInState;
  actions: ManualCheckInActions;
  gate: string;
  eventId: string;
  onSuccess: () => void;
}

const PRESET_REASONS = [
  "Quên mang vé QR",
  "Điện thoại hết pin / hỏng màn hình",
  "Đối chiếu CCCD / Thẻ sinh viên",
  "Mã QR lỗi không quét được",
];

function AttendeeRow({
  attendee,
  selected,
  onSelect,
}: {
  attendee: Attendee;
  selected: boolean;
  onSelect: (a: Attendee) => void;
}) {
  const isCheckedIn = attendee.status === "checked_in";

  return (
    <button
      type="button"
      onClick={() => !isCheckedIn && onSelect(attendee)}
      disabled={isCheckedIn}
      className={`w-full text-left rounded-xl p-3.5 border transition-all duration-150 flex items-start gap-3.5 min-h-[56px] ${
        isCheckedIn
          ? "border-[#233A31] bg-[#14211D]/40 opacity-50 cursor-not-allowed"
          : selected
            ? "border-[#FF5A36] bg-[#FF5A36]/15 shadow-sm"
            : "border-[#233A31] bg-[#0B1310]/70 hover:border-[#2D4D41] hover:bg-[#192C25] cursor-pointer"
      }`}
    >
      <div className="w-10 h-10 rounded-full bg-[#233A31] border border-[#2D4D41] text-[#C7F36B] flex items-center justify-center font-bold text-sm font-mono shrink-0 mt-0.5">
        {attendee.fullName.charAt(0).toUpperCase()}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-base text-[#FFFDF7] truncate">
            {attendee.fullName}
          </span>
          {isCheckedIn ? (
            <span className="shrink-0 text-[11px] font-mono font-bold bg-[#233A31] text-[#8EA399] rounded-md px-2 py-0.5">
              ĐÃ VÀO
            </span>
          ) : selected ? (
            <span className="shrink-0 text-[11px] font-mono font-bold bg-[#FF5A36] text-[#FFFDF7] rounded-md px-2 py-0.5">
              ĐÃ CHỌN
            </span>
          ) : (
            <span className="shrink-0 text-[11px] font-mono font-bold bg-[#16845B]/20 text-[#C7F36B] border border-[#16845B]/40 rounded-md px-2 py-0.5">
              CHƯA VÀO
            </span>
          )}
        </div>

        <div className="text-xs font-mono text-[#8EA399] mt-0.5 truncate">
          {attendee.ticketTypeName}
        </div>

        <div className="text-xs text-[#8EA399]/80 mt-1 flex items-center gap-3 flex-wrap">
          <span className="truncate">{attendee.email}</span>
          {attendee.phone && (
            <span className="font-mono text-[11px] text-[#8EA399]">• {attendee.phone}</span>
          )}
        </div>
      </div>
    </button>
  );
}

export default function ManualCheckInModal({
  state,
  actions,
  gate,
  eventId,
  onSuccess,
}: Props) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const canSubmit =
    state.selectedAttendee &&
    state.selectedAttendee.status !== "checked_in" &&
    state.reason.trim().length > 0;

  const handleSubmit = async () => {
    if (!state.selectedAttendee) {
      setValidationError("Vui lòng chọn một người tham dự trong danh sách.");
      return;
    }
    if (!state.reason.trim()) {
      setValidationError("Vui lòng nhập lý do soát vé thủ công (bắt buộc).");
      return;
    }
    setValidationError(null);
    const result = await actions.submitManualCheckIn(gate, eventId);
    if (result?.result === "success") {
      onSuccess();
    }
  };

  const handleReasonChange = (val: string) => {
    actions.setReason(val);
    if (validationError) setValidationError(null);
  };

  return (
    <Dialog.Root
      open={state.isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setValidationError(null);
          actions.closeModal();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby="manual-checkin-desc"
          className="fixed inset-x-4 top-[5vh] sm:inset-x-0 sm:mx-auto sm:w-[520px] z-50 max-h-[88vh] bg-[#14211D] rounded-2xl border border-[#233A31] shadow-2xl shadow-black/80 flex flex-col overflow-hidden text-[#FFFDF7] outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#233A31] shrink-0 bg-[#14211D]">
            <div>
              <Dialog.Title className="text-lg sm:text-xl font-black text-[#FFFDF7] tracking-tight">
                Kiểm Tra & Đối Soát Thủ Công
              </Dialog.Title>
              <p id="manual-checkin-desc" className="text-xs text-[#8EA399] mt-0.5">
                Tra cứu người tham dự và ghi nhận vào cổng có lưu nhật ký vận hành
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#233A31] text-[#8EA399] hover:bg-[#2D4D41] hover:text-[#FFFDF7] transition-colors cursor-pointer"
                aria-label="Đóng hộp thoại"
              >
                <X size={18} weight="bold" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Content Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {!state.selectedAttendee ? (
              /* State 1: Search attendee */
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="manual-search-input"
                    className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8EA399] mb-1.5"
                  >
                    Tìm kiếm người tham dự
                  </label>
                  <div className="relative">
                    <MagnifyingGlass
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA399] pointer-events-none"
                    />
                    <input
                      id="manual-search-input"
                      autoFocus
                      type="text"
                      placeholder="Nhập họ tên, email hoặc số điện thoại..."
                      value={state.searchQuery}
                      onChange={(e) => actions.setSearchQuery(e.target.value)}
                      className="w-full bg-[#0B1310] text-[#FFFDF7] placeholder-[#8EA399]/70 rounded-xl pl-10 pr-4 py-3 text-sm sm:text-base border border-[#233A31] focus:border-[#2D4D41] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors min-h-[48px]"
                    />
                  </div>
                </div>

                {/* Initial Guidance Onboarding Card */}
                {state.searchQuery.trim().length < 2 && !state.isSearching && (
                  <div className="rounded-xl border border-[#233A31] bg-[#0B1310]/50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FFFDF7]">
                      <Info size={18} className="text-[#C7F36B]" weight="bold" />
                      <span>Hướng dẫn tra cứu nhanh</span>
                    </div>
                    <ul className="text-xs text-[#8EA399] space-y-2 leading-relaxed">
                      <li className="flex items-start gap-2">
                        <span className="text-[#C7F36B] font-mono">•</span>
                        <span>Nhập tối thiểu <strong>2 ký tự</strong> để hệ thống bắt đầu truy vấn cơ sở dữ liệu sự kiện.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[#C7F36B] font-mono">•</span>
                        <span>Có thể tìm bằng <strong>Họ tên</strong> (tiếng Việt có dấu hoặc không dấu), <strong>Địa chỉ email</strong> hoặc <strong>Số điện thoại</strong>.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[#C7F36B] font-mono">•</span>
                        <span>Áp dụng khi khách <em>quên vé QR</em>, <em>hết pin điện thoại</em> hoặc <em>sự cố mã quét</em> tại cổng.</span>
                      </li>
                    </ul>
                  </div>
                )}

                {/* Searching Indicator */}
                {state.isSearching && (
                  <div className="flex items-center justify-center gap-2.5 text-[#8EA399] text-sm py-8 font-mono">
                    <ArrowsClockwise size={18} className="animate-spin text-[#FF5A36]" />
                    <span>Đang đối soát danh sách người tham dự...</span>
                  </div>
                )}

                {/* Empty Search Result */}
                {!state.isSearching &&
                  state.searchQuery.trim().length >= 2 &&
                  state.searchResults.length === 0 && (
                    <div className="rounded-xl border border-[#233A31] bg-[#0B1310]/40 p-6 text-center space-y-2">
                      <WarningCircle size={28} className="text-[#FF5A36] mx-auto" weight="duotone" />
                      <div className="font-bold text-sm text-[#FFFDF7]">
                        Không tìm thấy người tham dự
                      </div>
                      <p className="text-xs text-[#8EA399] max-w-xs mx-auto">
                        Không có dữ liệu khớp với từ khóa "{state.searchQuery}". Vui lòng kiểm tra lại chính tả hoặc thử tìm bằng số điện thoại.
                      </p>
                    </div>
                  )}

                {/* Search Results List */}
                {!state.isSearching && state.searchResults.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-mono text-[#8EA399] px-1">
                      Tìm thấy {state.searchResults.length} người tham dự:
                    </div>
                    <div className="space-y-2 max-h-[36vh] overflow-y-auto pr-1">
                      {state.searchResults.map((attendee) => (
                        <AttendeeRow
                          key={attendee.id}
                          attendee={attendee}
                          selected={state.selectedAttendee?.id === attendee.id}
                          onSelect={actions.selectAttendee}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* State 2: Selected Attendee & Reason Input */
              <div className="space-y-4">
                {/* Selected Person Card */}
                <div className="rounded-xl border border-[#FF5A36]/60 bg-[#FF5A36]/10 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#FF5A36] text-[#FFFDF7] flex items-center justify-center font-bold text-base font-mono shrink-0">
                      {state.selectedAttendee.fullName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-base text-[#FFFDF7] truncate">
                        {state.selectedAttendee.fullName}
                      </div>
                      <div className="text-xs font-mono text-[#C7F36B] truncate">
                        {state.selectedAttendee.ticketTypeName}
                      </div>
                      <div className="text-xs text-[#8EA399] truncate">
                        {state.selectedAttendee.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={actions.clearAttendeeSelection}
                    className="text-xs font-mono font-bold text-[#FF5A36] hover:text-[#FFFDF7] px-2.5 py-1.5 rounded-lg border border-[#FF5A36]/40 hover:bg-[#FF5A36]/20 transition-colors shrink-0 cursor-pointer min-h-[44px]"
                  >
                    Chọn lại
                  </button>
                </div>

                {/* Preset Reason Quick Select */}
                <div>
                  <span className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8EA399] mb-2">
                    Lý do soát vé thủ công <span className="text-[#FF5A36]">*</span>
                  </span>
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {PRESET_REASONS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleReasonChange(preset)}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                          state.reason === preset
                            ? "bg-[#C7F36B] text-[#14211D] font-bold border-[#C7F36B]"
                            : "bg-[#0B1310] text-[#8EA399] border-[#233A31] hover:border-[#2D4D41] hover:text-[#FFFDF7]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Reason Textarea */}
                  <textarea
                    id="manual-reason"
                    rows={3}
                    placeholder="Nhập hoặc chỉnh sửa lý do chi tiết..."
                    value={state.reason}
                    onChange={(e) => handleReasonChange(e.target.value)}
                    aria-describedby={validationError ? "manual-error-desc" : undefined}
                    className="w-full bg-[#0B1310] text-[#FFFDF7] placeholder-[#8EA399]/70 rounded-xl p-3 text-sm border border-[#233A31] focus:border-[#2D4D41] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#FF5A36] focus-visible:outline-offset-2 transition-colors resize-none"
                  />
                  {validationError && (
                    <p id="manual-error-desc" className="text-xs text-[#FF5A36] mt-1.5 flex items-center gap-1">
                      <WarningCircle size={14} weight="bold" />
                      <span>{validationError}</span>
                    </p>
                  )}
                  <p className="text-[11px] font-mono text-[#8EA399] mt-1.5">
                    Hệ thống tự động ghi nhật ký danh tính người quét và lý do để đối soát hậu kiểm.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          {state.selectedAttendee && (
            <div className="px-5 py-4 border-t border-[#233A31] bg-[#14211D] shrink-0">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit || state.isSubmitting}
                className={`w-full rounded-xl py-3.5 px-4 text-base font-bold transition-all min-h-[50px] flex items-center justify-center gap-2 cursor-pointer ${
                  canSubmit && !state.isSubmitting
                    ? "bg-[#FF5A36] hover:bg-[#e04a28] active:scale-[0.98] text-[#FFFDF7] shadow-lg shadow-[#FF5A36]/20"
                    : "bg-[#233A31] text-[#8EA399] cursor-not-allowed opacity-60"
                }`}
              >
                {state.isSubmitting ? (
                  <>
                    <ArrowsClockwise size={20} className="animate-spin text-[#FFFDF7]" />
                    <span>Đang xác thực vào cổng...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} weight="bold" />
                    <span>Xác Nhận Vào Cổng</span>
                  </>
                )}
              </button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
