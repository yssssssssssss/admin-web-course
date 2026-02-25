"use client";

import React, { useMemo, useState, useRef, useEffect } from 'react';

interface Option {
  value: string;
  label: string;
}

interface CustomSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

const CustomSelect: React.FC<CustomSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = '请选择',
  className = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(() => options.find(opt => opt.value === value) || null, [options, value]);

  // 点击外部关闭下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleOptionClick = (option: Option) => {
    onChange(option.value);
    setIsOpen(false);
  };

  return (
    <div className={`relative ${className}`} ref={selectRef}>
      {/* 选择器触发按钮 */}
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full rounded-lg border px-2 sm:px-3 py-1.5 sm:py-2 text-left transition-all duration-200 flex items-center justify-between text-sm sm:text-xs ${disabled
          ? 'border-slate-700 bg-slate-800 text-slate-500 cursor-not-allowed'
          : `border-slate-600 bg-slate-800 text-white hover:border-primary/30 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none shadow-sm`
        }`}
      >
        <span>{selectedOption?.label || placeholder}</span>
        <svg
          className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* 下拉选项列表 */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 rounded-lg border border-slate-600 bg-slate-800 shadow-xl z-50 max-h-60 overflow-y-auto">
          {options.length > 0 ? (
            <ul className="py-1">
              {options.map((option) => (
                <li key={option.value}>
                  <button
                    type="button"
                    onClick={() => handleOptionClick(option)}
                    className={`w-full px-2 sm:px-3 py-1.5 sm:py-2 text-left text-sm transition-colors ${option.value === value
                      ? 'bg-primary/10 text-primary border-l-2 border-primary'
                      : 'text-white hover:bg-slate-700'
                    }`}
                  >
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-3 text-sm text-slate-400">暂无选项</div>
          )}
        </div>
      )}
    </div>
  );
};

export default CustomSelect;
