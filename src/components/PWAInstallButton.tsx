import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
    } else {
      await promptInstall();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#14532D]/30 bg-[#14532D]/5 text-[#14532D] hover:bg-[#14532D]/10 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        aria-label="Install app on your device"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3
                id="ios-install-title"
                className="font-serif text-lg font-semibold text-[#1C1917]"
              >
                Install on iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-[#57534E] hover:text-[#1C1917] p-1 cursor-pointer"
                aria-label="Close installation guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#57534E] leading-relaxed mb-4">
              Add this Donation &amp; Fund Accounting app to your Home Screen for quick mobile access:
            </p>
            <ol className="text-sm text-[#1C1917] space-y-2.5 list-decimal list-inside mb-5">
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-medium">
                  Share <Share className="w-3.5 h-3.5 inline" />
                </span>{' '}
                button in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and select <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> in the top-right corner.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#14532D]/90 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
