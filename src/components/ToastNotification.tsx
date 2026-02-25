'use client';

interface ToastNotificationProps {
  toast: { message: string; type: 'success' | 'error' } | null;
  onClose: () => void;
}

export const ToastNotification = ({ toast, onClose }: ToastNotificationProps) => {
  if (!toast) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 animate-fadeIn">
      <div 
        className={`px-4 py-3 rounded-lg shadow-lg flex items-center justify-between min-w-[300px] ${toast.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}`}
      >
        <span className="font-medium">{toast.message}</span>
        <button 
          onClick={onClose}
          className="ml-4 text-white hover:text-gray-200 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};