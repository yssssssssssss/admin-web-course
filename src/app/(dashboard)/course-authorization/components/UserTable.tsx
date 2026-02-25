import React from 'react';

// 定义授权信息类型
interface AuthorizationInfo {
  status: 'active' | 'expired' | 'revoked';
  start_date: string | null;
  end_date: string | null;
}

// 定义用户数据类型
interface User {
  user_id: string;
  user_name: string;
  phone?: string;
  avatar_url?: string;
  create_time: string;
  authorized_courses_count?: number;
  hasPermission?: boolean; // 是否拥有当前课程的权限
  authorizationInfo?: AuthorizationInfo; // 授权详细信息
}

// 定义组件属性类型
interface UserTableProps {
  users: User[];
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
  onAuthorize: (user: User) => void;
  onRemovePermission: (user: User) => void;
  selectedCourseId: string;
}

/**
 * 用户表格组件
 * 展示客户用户列表，支持编辑、删除、授权和权限管理操作
 */
export const UserTable: React.FC<UserTableProps> = ({ 
  users, 
  onEdit, 
  onDelete, 
  onAuthorize, 
  onRemovePermission,
  selectedCourseId
}) => {
  // 格式化日期
  const formatDate = (dateString: string | null, isEndDate: boolean = false) => {
    if (dateString === null) {
      return isEndDate ? '永久有效' : '-';
    }
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  // 处理移除权限
  const handleRemovePermission = (user: User) => {
    if (window.confirm(`确定要移除用户 ${user.user_name} 对当前课程的权限吗？`)) {
      onRemovePermission(user);
    }
  };

  // 获取状态显示文本和样式
  const getStatusInfo = (status?: string) => {
    switch (status) {
      case 'active':
        return { text: '有效', className: 'bg-green-100 text-green-800' };
      case 'expired':
        return { text: '已过期', className: 'bg-yellow-100 text-yellow-800' };
      case 'revoked':
        return { text: '已撤销', className: 'bg-red-100 text-red-800' };
      default:
        return { text: '未授权', className: 'bg-gray-100 text-gray-800' };
    }
  };

  return (
    <div className="overflow-x-auto">
      {/* 表格头部 */}
      <div className="bg-white/5 px-6 py-3 grid grid-cols-7 gap-4 text-left text-xs font-medium text-white uppercase tracking-wider border-b border-white/5 sticky top-0 z-10">
        <div className="col-span-1">用户名称</div>
        <div className="col-span-1">手机号</div>
        <div className="col-span-1">创建时间</div>
        <div className="col-span-1">授权状态</div>
        <div className="col-span-1">开始时间</div>
        <div className="col-span-1">结束时间</div>
        <div className="col-span-1">操作</div>
      </div>
      
      {/* 表格内容 */}
      <div className="bg-transparent">
        {users.map(user => {
          const statusInfo = getStatusInfo(user.authorizationInfo?.status);
          // 更新状态样式为深色主题
          const getDarkStatusInfo = (status?: string) => {
            switch (status) {
              case 'active':
                return { text: '有效', className: 'bg-green-500/20 text-green-300' };
              case 'expired':
                return { text: '已过期', className: 'bg-yellow-500/20 text-yellow-300' };
              case 'revoked':
                return { text: '已撤销', className: 'bg-red-500/20 text-red-300' };
              default:
                return { text: '未授权', className: 'bg-gray-500/20 text-gray-300' };
            }
          };
          const darkStatusInfo = getDarkStatusInfo(user.authorizationInfo?.status);
          
          return (
            <div 
              key={user.user_id} 
              className={`px-6 py-4 grid grid-cols-7 gap-4 items-center hover:bg-white/5 transition-all duration-200 border-b border-white/5 ${user.hasPermission ? 'bg-primary/5' : ''}`}
            >
              {/* 用户名称和头像 */}
              <div className="col-span-1">
                <div className="flex items-center">
                  {user.avatar_url ? (
                    <img 
                      src={user.avatar_url} 
                      alt={user.user_name} 
                      className="w-8 h-8 rounded-full object-cover mr-2" 
                      onError={(e) => {
                        // 图片加载失败时显示占位符
                        const target = e.target as HTMLImageElement;
                        target.style.display = 'none';
                        const placeholder = document.createElement('div');
                        placeholder.className = 'w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/60 text-xs mr-2';
                        placeholder.textContent = user.user_name.charAt(0);
                        target.parentNode?.appendChild(placeholder);
                      }}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/60 text-xs mr-2">
                      {user.user_name.charAt(0)}
                    </div>
                  )}
                  <span className="text-sm text-white">{user.user_name}</span>
                </div>
              </div>
              
              {/* 手机号 */}
              <div className="col-span-1 text-sm text-white/80">{user.phone || '-'}</div>
              
              {/* 创建时间 */}
              <div className="col-span-1 text-xs text-white/60">{formatDate(user.create_time)}</div>
              
              {/* 授权状态 */}
              <div className="col-span-1">
                <span className={`px-2 py-1 text-xs rounded-full ${darkStatusInfo.className}`}>
                  {darkStatusInfo.text}
                </span>
              </div>
              
              {/* 开始时间 */}
              <div className="col-span-1 text-sm text-white/80">
                {user.hasPermission ? formatDate(user.authorizationInfo?.start_date ?? null) : '-'} 
              </div>
              
              {/* 结束时间 */}
              <div className="col-span-1 text-sm text-white/80">
                {user.hasPermission ? formatDate(user.authorizationInfo?.end_date ?? null, true) : '-'} 
              </div>
              
              {/* 操作按钮 */}
              <div className="col-span-1 flex space-x-2">
                {user.hasPermission ? (
                  <button 
                    className="text-red-400 hover:text-red-300 text-sm transition-colors duration-200 hover:scale-105"
                    onClick={() => handleRemovePermission(user)}
                    title="移除课程权限"
                  >
                    移除权限
                  </button>
                ) : (
                  <button 
                    className="text-primary hover:text-primary/80 text-sm transition-colors duration-200 hover:scale-105"
                    onClick={() => onAuthorize(user)}
                    title="授予课程权限"
                  >
                    授予权限
                  </button>
                )}
                {user.hasPermission && (
                  <button 
                    className="text-red-400 hover:text-red-300 text-sm transition-colors duration-200 hover:scale-105"
                    onClick={() => {
                      if (window.confirm(`确定要删除用户 ${user.user_name} 对当前课程的授权记录吗？`)) {
                        onDelete(user);
                      }
                    }}
                    title="删除授权记录"
                  >
                    删除
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      
      {/* 空状态 */}
      {users.length === 0 && (
        <div className="px-6 py-12 text-center text-white/60">
          <div className="text-lg mb-2">暂无用户数据</div>
          <p className="text-sm">点击“添加用户”按钮开始管理用户</p>
        </div>
      )}
    </div>
  );
};
