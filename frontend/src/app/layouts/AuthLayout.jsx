import { Outlet } from 'react-router-dom';
import { ThemeToggle } from '../../components/ui/ThemeToggle.jsx';
import { InstallAppButton } from '../../components/pwa/InstallAppButton.jsx';
import { IOSInstallBanner } from '../../components/pwa/IOSInstallBanner.jsx';

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#E6F4FF] via-[#F3F8FC] to-[#F8FCFF] dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 px-4 py-8 relative">
      <div className="fixed top-4 right-4 z-10">
        <ThemeToggle className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl" />
      </div>

      <div className="w-full max-w-md">
        <div className="w-full bg-white dark:bg-slate-900 rounded-2xl shadow-[0_8px_30px_-8px_rgba(0,149,255,0.14)] border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0095FF] to-[#0EA5E9] flex items-center justify-center text-white font-bold text-xl mx-auto mb-3 shadow-md shadow-[#0095FF]/25">
              LM
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Life Manager</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Quản lý tài chính & thời biểu cá nhân</p>
          </div>
          {children ?? <Outlet />}
        </div>

        <footer className="mt-4 text-center">
          <InstallAppButton
            variant="ghost"
            label="Tải ứng dụng về thiết bị"
            showHelp={false}
            forceGuide
            align="center"
            buttonClassName="text-xs"
          />
        </footer>
      </div>

      <IOSInstallBanner />
    </div>
  );
}
