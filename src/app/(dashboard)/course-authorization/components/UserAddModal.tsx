import React, { useEffect, useState } from 'react';

// 定义组件属性类型
interface UserAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (userData: any) => void;
}

// 定义搜索结果用户类型
interface SearchUser {
  user_id: string;
  user_name: string;
  phone: string;
  avatar_url?: string;
}

/**
 * 用户添加模态框组件
 * 支持模糊搜索现有用户和创建新用户
 */
export const UserAddModal: React.FC<UserAddModalProps> = ({ isOpen, onClose, onSubmit }) => {
  // 状态管理
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const keyword = searchKeyword.trim();
    if (!keyword) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/users/search?keyword=${encodeURIComponent(keyword)}`,
          {
            signal: controller.signal,
            cache: 'no-store',
          }
        );

        if (!response.ok) {
          setSearchResults([]);
          return;
        }

        const data = await response.json();
        setSearchResults(Array.isArray(data) ? data : []);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('搜索用户失败:', error);
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchKeyword]);

  // 如果模态框未打开，不渲染
  if (!isOpen) return null;

  // 处理搜索输入变化
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const keyword = e.target.value;
    setSearchKeyword(keyword);
  };

  // 处理搜索结果选择
  const handleSelectUser = (user: SearchUser) => {
    console.log('选择现有用户:', user);
    onSubmit(user);
  };



  // 处理模态框外部点击关闭
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={handleOverlayClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="bg-slate-800 text-white rounded-lg p-6 w-full max-w-md shadow-lg">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold text-white">添加用户</h3>
          <button 
            onClick={onClose} 
            className="text-slate-300 hover:text-white hover:bg-slate-700 transition-colors p-1.5 rounded-full"
            aria-label="关闭"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* 搜索区域 */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-300 mb-1">搜索用户</label>
          <div className="relative">
            <input 
              type="text" 
              placeholder="输入用户昵称或手机号搜索" 
              className="w-full px-3 py-2 border border-slate-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-white bg-slate-700 placeholder:text-slate-400"
              value={searchKeyword}
              onChange={handleSearchChange}
              autoFocus
            />
            <button 
              className="absolute right-2 top-2 text-slate-400 hover:text-white transition-colors"
              aria-label="搜索"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>
          
          {/* 搜索结果区域 */}
          {searchKeyword.trim().length > 0 && (
            <div className="mt-2 border border-slate-600 rounded-md max-h-40 overflow-y-auto bg-slate-700">
              {isSearching ? (
                <div className="px-3 py-4 text-center text-slate-300">
                  <div className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>搜索中...</span>
                  </div>
                </div>
              ) : searchResults.length > 0 ? (
                searchResults.map(user => (
                  <div 
                    key={user.user_id} 
                    className="px-3 py-2 hover:bg-slate-600 cursor-pointer transition-colors duration-200"
                    onClick={() => handleSelectUser(user)}
                  >
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-full bg-slate-600 flex items-center justify-center text-white text-xs mr-2">
                        {user.user_name.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-white">{user.user_name}</div>
                        <div className="text-xs text-slate-300">{user.phone}</div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-3 py-4 text-center text-slate-300">
                  <div className="text-sm">未找到匹配用户</div>
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* 底部操作按钮 */}
        <div className="flex justify-end">
          <button 
            className="px-4 py-2 border border-slate-600 rounded-md text-slate-300 hover:bg-slate-700 transition-colors"
            onClick={onClose}
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
};
