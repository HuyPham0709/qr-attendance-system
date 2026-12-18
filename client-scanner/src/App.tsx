import { useState, useEffect } from "react";
import type { StaffUser } from "./models/types";
import { logout, setActiveEventContext } from "./models/api";
import { useEventSelection } from "./controllers/useEventSelection";
import { useScanner } from "./controllers/useScanner";
import { useSyncQueue } from "./controllers/useSyncQueue";
import { useManualCheckIn } from "./controllers/useManualCheckIn";
import BottomNav from "./views/components/BottomNav";
import Sidebar from "./views/components/Sidebar";
import ScanScreen from "./views/screens/ScanScreen";
import EventPickerScreen from "./views/screens/EventPickerScreen";
import StatsScreen from "./views/screens/StatsScreen";
import SettingsScreen from "./views/screens/SettingsScreen";
import SyncDetailScreen from "./views/screens/SyncDetailScreen";
import LoginScreen from "./views/screens/LoginScreen";
import ScanResultOverlay from "./views/components/ScanResultOverlay";
import ManualCheckInModal from "./views/components/ManualCheckInModal";
import { applyTheme, initialTheme } from "./models/theme";
import { Moon, Sun } from "@phosphor-icons/react";

// Login giờ đã nối API thật (POST /api/auth/login, tài khoản scanner_staff
// không cần 2FA) — không còn lý do để bỏ qua màn đăng nhập nữa: getEvents()
// trong models/api.ts đọc assignedEvents từ user vừa đăng nhập thật, nếu
// bỏ qua đăng nhập thì danh sách sự kiện sẽ luôn rỗng.
const DEV_SKIP_LOGIN = false;

type Screen = "login" | "event-picker" | "scan" | "stats" | "settings" | "sync-detail";
type Tab = "scan" | "stats" | "settings";

const BOTTOM_NAV_SCREENS: Screen[] = ["scan", "stats", "settings"];

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>(
    DEV_SKIP_LOGIN ? "event-picker" : "login"
  );
  const [loggedInStaff, setLoggedInStaff] = useState<StaffUser | null>(null);
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => { applyTheme(theme); }, [theme]);

  const eventSelection = useEventSelection();
  const scanner = useScanner();
  const syncQueue = useSyncQueue();
  const manualCheckIn = useManualCheckIn();

  const { selectedEvent, selectedGate } = eventSelection.state;

  // Báo cho models/api.ts biết đang thao tác trên sự kiện/cổng nào — vài
  // hàm (searchAttendees, getScanHistory, syncPendingScans) cần biết
  // eventId hiện tại nhưng không nhận nó qua tham số (giữ nguyên chữ ký
  // theo mockData.ts cũ), nên dùng 1 "context" nhỏ được cập nhật ở đây.
  useEffect(() => {
    setActiveEventContext(selectedEvent?.id ?? null, selectedGate?.code ?? null);
  }, [selectedEvent, selectedGate]);

  // Load recent scans on mount
  useEffect(() => {
    scanner.actions.loadRecentScans();
  }, []);

  const handleLogin = (user: StaffUser) => {
    setLoggedInStaff(user);
    setCurrentScreen("event-picker");
    // Nếu thiết bị có lượt quét từ phiên offline trước, đồng bộ ngay sau
    // khi cookie đăng nhập đã được thiết lập; không cần chờ chọn lại event.
    if (navigator.onLine) void syncQueue.actions.triggerSync();
  };

  const handleProceedToScan = () => {
    setCurrentScreen("scan");
    scanner.actions.loadRecentScans();
  };

  const handleSwitchGate = () => {
    setCurrentScreen("event-picker");
  };

  const handleTabChange = (tab: Tab) => {
    setCurrentScreen(tab);
    if (tab === "stats") {
      eventSelection.actions.refreshEventStats();
    }
  };

  const handleLogout = () => {
    // Gọi API logout thật (xoá cookie accessToken/refreshToken phía
    // server) — trước đây chỉ xoá state phía client, khiến cookie thật vẫn
    // còn hiệu lực dù UI đã hiện màn đăng nhập.
    logout();
    setLoggedInStaff(null);
    eventSelection.actions.clearSelection();
    setCurrentScreen("login");
  };

  const handleManualSuccess = () => {
    // Sau khi kiểm tra thủ công thành công: nạp lại danh sách quét gần
    // đây, đồng bộ hàng đợi, và cập nhật số liệu sự kiện.
    scanner.actions.loadRecentScans();
    syncQueue.actions.refreshQueue();
    eventSelection.actions.refreshEventStats();
  };

  const showNav =
    BOTTOM_NAV_SCREENS.includes(currentScreen) &&
    selectedEvent !== null &&
    selectedGate !== null;

  const activeTab: Tab =
    currentScreen === "stats"
      ? "stats"
      : currentScreen === "settings"
        ? "settings"
        : "scan";

  return (
    <div className="relative">
      {(currentScreen === "login" || currentScreen === "event-picker") && (
        <button type="button" className="theme-toggle fixed right-3 top-3 z-50" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'} title="Đổi giao diện">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
      )}
      {/* Desktop left rail — chỉ hiện khi đã chọn xong sự kiện + cổng, cùng
          điều kiện với BottomNav trên mobile (ẩn/hiện qua CSS, không mount
          kép logic). */}
      {showNav && (
        <Sidebar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          staff={loggedInStaff}
          event={selectedEvent}
          gate={selectedGate}
          isOnline={syncQueue.state.isOnline}
          onSwitchGate={handleSwitchGate}
          onLogout={handleLogout}
        />
      )}

      {/* Screens — mỗi màn được bọc trong key={currentScreen} + fade-in
          riêng để chuyển màn có cảm giác mượt, không bật/tắt đột ngột. */}
      <div className={showNav ? "lg:pl-[var(--rail-width)]" : undefined}>
      {currentScreen === "login" && (
        <div key="login" className="animate-fade-in">
          <LoginScreen onLogin={handleLogin} />
        </div>
      )}

      {currentScreen === "event-picker" && (
        <div key="event-picker" className="animate-fade-in">
          <EventPickerScreen
            state={eventSelection.state}
            actions={eventSelection.actions}
            onProceed={handleProceedToScan}
          />
        </div>
      )}

      {currentScreen === "scan" && selectedEvent && selectedGate && (
        <div key="scan" className="animate-fade-in">
          <ScanScreen
            event={selectedEvent}
            gate={selectedGate}
            scannerState={scanner.state}
            scannerActions={scanner.actions}
            syncState={syncQueue.state}
            syncActions={syncQueue.actions}
            manualActions={manualCheckIn.actions}
            onSwitchGate={handleSwitchGate}
            onOpenSyncDetail={() => setCurrentScreen("sync-detail")}
          />
        </div>
      )}

      {currentScreen === "stats" && selectedEvent && selectedGate && (
        <div key="stats" className="animate-fade-in">
          <StatsScreen
            event={selectedEvent}
            gate={selectedGate}
            onRefresh={eventSelection.actions.refreshEventStats}
          />
        </div>
      )}

      {currentScreen === "settings" &&
        selectedEvent &&
        selectedGate &&
        loggedInStaff && (
          <div key="settings" className="animate-fade-in">
            <SettingsScreen
              staff={loggedInStaff}
              event={selectedEvent}
              gate={selectedGate}
              onSwitchGate={handleSwitchGate}
              onLogout={handleLogout}
              onOpenSyncQueue={() => setCurrentScreen("sync-detail")}
              theme={theme}
              onToggleTheme={() => setTheme(value => value === 'dark' ? 'light' : 'dark')}
            />
          </div>
        )}

      {currentScreen === "sync-detail" && (
        <div key="sync-detail" className="animate-fade-in">
          <SyncDetailScreen
            syncState={syncQueue.state}
            syncActions={syncQueue.actions}
            onBack={() => setCurrentScreen("scan")}
          />
        </div>
      )}
      </div>

      {/* Bottom navigation — chỉ mobile/tablet, thay bằng Sidebar ở lg+ */}
      {showNav && (
        <div className="lg:hidden">
          <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />
        </div>
      )}

      {/* Popup kết quả quét & popup "Kiểm tra thủ công" — cố ý đặt ở
          NGOÀI CÙNG, là con trực tiếp của root, KHÔNG lồng bên trong các
          div "animate-fade-in" phía trên. Lý do: 1 phần tử có CSS
          `animation` chạy trên opacity/transform sẽ tự tạo 1 "stacking
          context" mới theo chuẩn CSS — mọi z-index bên trong div đó chỉ
          được so sánh VỚI NHAU, không so được với các anh em ở ngoài (ví
          dụ BottomNav). Trước đây 2 popup này được ScanScreen render bên
          trong div "animate-fade-in" của màn Soát Vé, nên dù popup có
          z-index rất cao, nó vẫn bị "nhốt" ở dưới BottomNav (đứng ngoài
          context đó) — đúng lỗi bị đè trong ảnh chụp màn hình. Giờ 2
          popup này sống ở cấp App, đứng sau cả Sidebar/BottomNav trong
          DOM và không nằm trong bất kỳ wrapper animation nào, nên luôn
          hiện đè lên trên tất cả, dù ở giữa màn hình hay trượt lên từ
          dưới, trên mọi kích thước màn hình. */}
      <ScanResultOverlay
        scanState={scanner.state.scanState}
        response={scanner.state.lastScanResponse}
        onReset={scanner.actions.resetScan}
        onSwitchEvent={() => {
          scanner.actions.resetScan();
          eventSelection.actions.clearSelection();
          setCurrentScreen("event-picker");
        }}
      />

      {selectedEvent && selectedGate && (
        <ManualCheckInModal
          state={manualCheckIn.state}
          actions={manualCheckIn.actions}
          gate={selectedGate.code}
          eventId={selectedEvent.id}
          onSuccess={handleManualSuccess}
        />
      )}
    </div>
  );
}
