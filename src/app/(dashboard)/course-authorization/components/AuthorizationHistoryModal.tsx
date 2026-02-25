import React from 'react';

// 定义组件属性类型
interface AuthorizationHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// 定义授权记录数据类型
interface AuthorizationRecord {
  id: string;
  course_id: string;
  course_title: string;
  start_date: string;
  end_date: string;
  status: 'active' | 'expired' | 'revoked';
  created_at: string;
}

/**
 * 授权记录查看模态框组件
 * 查看客户用户的授权记录，包括授权的课程、时间范围和状态
 */
export const AuthorizationHistoryModal: React.FC<AuthorizationHistoryModalProps> = ({ 
  isOpen, 
  onClose 
}) => {
  // 如果模态框未打开，不渲染
  if (!isOpen) return null;

  // 模拟授权记录数据
  const mockAuthorizationRecords: AuthorizationRecord[] = [
    {
      id: '1',
      course_id: '1',
      course_title: 'AI绘画基础课程',
      start_date: '2023-01-01',
      end_date: '2024-01-01',
      status: 'active',
      created_at: '2023-01-01T00:00:00Z'
    },
    {
      id: '2',
      course_id: '2',
      course_title: 'AI设计进阶课程',
      start_date: '2023-02-01',
      end_date: '2023-05-01',
      status: 'expired',
      created_at: '2023-02-01T00:00:00Z'
    },
    {
      id: '3',
      course_id: '3',
      course_title: 'AI摄影后期课程',
      start_date: '2023-03-01',
      end_date: '2024-03-01',
      status: 'revoked',
      created_at: '2023-03-01T00:00:00Z'
    }
  ];

  // 格式化日期
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  // 获取状态显示文本和样式
  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'active':
        return { text: '有效', className: 'bg-green-100 text-green-800' };
      case 'expired':
        return { text: '已过期', className: 'bg-yellow-100 text-yellow-800' };
      case 'revoked':
        return { text: '已撤销', className: 'bg-red-100 text-red-800' };
      default:
        return { text: '未知', className: 'bg-slate-100 text-slate-800' };
    }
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

  // 处理编辑授权记录
  const handleEditRecord = (record: AuthorizationRecord) => {
    console.log('编辑授权记录:', record);
    // 这里可以添加编辑授权记录的逻辑
  };

  // 处理删除授权记录
  const handleDeleteRecord = (record: AuthorizationRecord) => {
    console.log('删除授权记录:', record);
    // 这里可以添加删除授权记录的逻辑
  };

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={handleOverlayClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="bg-white rounded-lg p-6 w-full max-w-3xl shadow-lg max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-4">
          <h3 className="text-xl font-semibold text-slate-900">授权记录</h3>
          <button 
            onClick={onClose} 
            className="text-slate-500 hover:text-slate-700 transition-colors"
            aria-label="关闭"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* 记录表格 */}
        <div className="flex-1 overflow-y-auto">
          <div className="bg-gradient-to-r from-slate-50 to-slate-100 px-6 py-3 grid grid-cols-6 gap-4 text-left text-xs font-medium text-slate-600 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
            <div className="col-span-2">课程名称</div>
            <div className="col-span-1">开始日期</div>
            <div className="col-span-1">结束日期</div>
            <div className="col-span-1">状态</div>
            <div className="col-span-1">操作</div>
          </div>
          
          {/* 记录列表 */}
          <div className="bg-white">
            {mockAuthorizationRecords.map(record => {
              const statusInfo = getStatusInfo(record.status);
              return (
                <div 
                  key={record.id} 
                  className="px-6 py-4 grid grid-cols-6 gap-4 items-center hover:bg-slate-50 transition-all duration-200 border-b border-slate-100"
                >
                  {/* 课程名称 */}
                  <div className="col-span-2">
                    <div className="text-sm font-medium text-slate-800">{record.course_title}</div>
                    <div className="text-xs text-slate-500">
                      创建于 {formatDate(record.created_at)}
                    </div>
                  </div>
                  
                  {/* 开始日期 */}
                  <div className="col-span-1 text-sm text-slate-600">
                    {formatDate(record.start_date)}
                  </div>
                  
                  {/* 结束日期 */}
                  <div className="col-span-1 text-sm text-slate-600">
                    {formatDate(record.end_date)}
                  </div>
                  
                  {/* 状态 */}
                  <div className="col-span-1">
                    <span className={`px-2 py-1 text-xs rounded-full ${statusInfo.className}`}>
                      {statusInfo.text}
                    </span>
                  </div>
                  
                  {/* 操作 */}
                  <div className="col-span-1 flex space-x-2">
                    <button 
                      className="text-blue-600 hover:text-blue-800 text-sm transition-colors duration-200 hover:scale-105"
                      onClick={() => handleEditRecord(record)}
                      title="编辑授权记录"
                    >
                      编辑
                    </button>
                    <button 
                      className="text-red-600 hover:text-red-800 text-sm transition-colors duration-200 hover:scale-105"
                      onClick={() => handleDeleteRecord(record)}
                      title="删除授权记录"
                    >
                      删除
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          
          {/* 空状态 */}
          {mockAuthorizationRecords.length === 0 && (
            <div className="px-6 py-12 text-center text-slate-500">
              <div className="text-lg mb-2">暂无授权记录</div>
              <p className="text-sm">为用户配置授权后，这里将显示授权记录</p>
            </div>
          )}
        </div>
        
        {/* 底部操作栏 */}
        <div className="border-t border-slate-200 pt-4 mt-4">
          <div className="flex justify-between items-center">
            <div className="text-sm text-slate-500">
              共 {mockAuthorizationRecords.length} 条记录
            </div>
            <div className="flex space-x-2">
              <button 
                className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 transition-colors"
                onClick={onClose}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
