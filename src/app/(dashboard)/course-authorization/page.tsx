"use client";
import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { CourseSidebar } from './components/CourseSidebar';
import { UserTable } from './components/UserTable';
import { UserAddModal } from './components/UserAddModal';
import { CourseAuthorizationModal } from './components/CourseAuthorizationModal';

// 定义授权记录数据类型
interface AuthorizationRecord {
  id: string;
  user_id: string;
  course_id: string;
  start_date: string | null;
  end_date: string | null;
  status: 'active' | 'expired' | 'revoked';
  created_at: string;
}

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

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description?: string;
  cover_image?: string | null;
  created_at: string;
  owner_id: string;
  onshow?: boolean;
}

// 定义通知消息类型
interface Notification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

/**
 * 用户课程授权管理页面
 * 主要功能：管理客户用户和课程授权关系
 */
export default function CourseAuthorizationPage() {
  // 状态管理
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string>('');
  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [authorizationRecords, setAuthorizationRecords] = useState<AuthorizationRecord[]>([]);
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [isAuthorizationModalOpen, setIsAuthorizationModalOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userId, setUserId] = useState('');
  const [userInfo, setUserInfo] = useState({ nickname: '', avatarUrl: '' });
  
  // 显示通知
  const showNotification = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now().toString();
    const newNotification: Notification = { id, message, type };
    setNotifications(prev => [...prev, newNotification]);
    
    // 3秒后自动移除通知
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 3000);
  };

  // 从API获取课程数据的函数
  const fetchCourses = async (userId: string) => {
    try {
      const response = await fetch('/api/courses', { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        // 过滤出当前用户的课程
        const filteredCourses = data.filter((course: Course) => course.owner_id === userId);
        console.log('获取课程列表成功:', filteredCourses.length, '条课程');
        return filteredCourses;
      } else {
        // 处理API错误响应
        const contentType = response.headers.get('content-type');
        let errorMessage = '获取课程列表失败，请稍后重试';
        
        if (contentType && contentType.includes('application/json')) {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
            if (errorData.details) {
              errorMessage += `: ${errorData.details}`;
            }
            console.error('获取课程列表失败:', errorData);
          } catch (e) {
            console.error('解析错误响应失败:', e);
          }
        } else {
          // 对于非JSON响应，获取文本内容
          try {
            const text = await response.text();
            errorMessage = text || errorMessage;
            console.error('获取课程列表失败:', text);
          } catch (e) {
            console.error('获取错误响应文本失败:', e);
          }
        }
        
        // 显示错误通知
        showNotification(errorMessage, 'error');
        return [];
      }
    } catch (error) {
      console.error('获取课程列表失败:', error);
      // 显示网络错误或其他异常
      showNotification('网络错误或服务器异常，请检查网络连接后重试', 'error');
      return [];
    }
  };

  // 从API获取用户数据的函数
  const fetchUsers = async (courseId: string) => {
    try {
      console.log('获取课程用户列表 - 课程ID:', courseId);
      const response = await fetch(`/api/courses/${courseId}/users`, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        console.log('获取课程用户列表成功:', data.length, '条用户');
        return data;
      } else {
        // 处理API错误响应
        const contentType = response.headers.get('content-type');
        let errorMessage = '获取用户列表失败，请稍后重试';
        
        if (contentType && contentType.includes('application/json')) {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
            if (errorData.details) {
              errorMessage += `: ${errorData.details}`;
            }
            console.error('获取用户列表失败:', errorData);
          } catch (e) {
            console.error('解析错误响应失败:', e);
          }
        } else {
          // 对于非JSON响应，获取文本内容
          try {
            const text = await response.text();
            errorMessage = text || errorMessage;
            console.error('获取用户列表失败:', text);
          } catch (e) {
            console.error('获取错误响应文本失败:', e);
          }
        }
        
        // 显示错误通知
        showNotification(errorMessage, 'error');
        return [];
      }
    } catch (error) {
      console.error('获取用户列表失败:', error);
      // 显示网络错误或其他异常
      showNotification('网络错误或服务器异常，请检查网络连接后重试', 'error');
      return [];
    }
  };

  // 从API获取授权记录数据的函数
  const fetchAuthorizationRecords = async (courseId: string, userId: string) => {
    try {
      console.log('获取授权记录 - 课程ID:', courseId, '用户ID:', userId);
      const response = await fetch(`/api/courses/${courseId}/users/${userId}/authorizations`, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        console.log('获取授权记录成功:', data.length, '条记录');
        return data;
      } else {
        // 处理API错误响应
        const contentType = response.headers.get('content-type');
        let errorMessage = '获取授权记录失败，请稍后重试';
        
        if (contentType && contentType.includes('application/json')) {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
            if (errorData.details) {
              errorMessage += `: ${errorData.details}`;
            }
            console.error('获取授权记录失败:', errorData);
          } catch (e) {
            console.error('解析错误响应失败:', e);
          }
        } else {
          // 对于非JSON响应，获取文本内容
          try {
            const text = await response.text();
            errorMessage = text || errorMessage;
            console.error('获取授权记录失败:', text);
          } catch (e) {
            console.error('获取错误响应文本失败:', e);
          }
        }
        
        // 显示错误通知
        showNotification(errorMessage, 'error');
        return [];
      }
    } catch (error) {
      console.error('获取授权记录失败:', error);
      // 显示网络错误或其他异常
      showNotification('网络错误或服务器异常，请检查网络连接后重试', 'error');
      return [];
    }
  };
  
  // 检查用户登录状态
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (response.ok) {
          const userData = await response.json();
          if (userData && userData.userId) {
            setUserId(userData.userId);
            setIsAuthenticated(true);
            setUserInfo({ 
              nickname: userData.nickname || userData.username, 
              avatarUrl: userData.avatarUrl || userData.avatar_url 
            });
          } else {
            // 用户未登录，跳转到登录页
            router.push('/login');
          }
        } else {
          // 请求失败，用户未登录
          router.push('/login');
        }
      } catch (error) {
        console.error('检查登录状态失败:', error);
        // 发生错误，跳转到登录页
        router.push('/login');
      }
    };
    
    checkAuth();
  }, [router]);

  // 获取用户课程列表
  useEffect(() => {
    if (userId) {
      const loadCourses = async () => {
        const userCourses = await fetchCourses(userId);
        setCourses(userCourses);
        // 如果有课程，默认选中第一个
        if (userCourses.length > 0) {
          setActiveTab(userCourses[0].course_id);
        }
      };
      loadCourses();
    }
  }, [userId]);

  // 获取课程下的用户和授权记录
  useEffect(() => {
    if (activeTab) {
      const loadUsersAndAuthorizations = async () => {
        // 获取课程下的用户数据
        const courseUsers = await fetchUsers(activeTab);
        setUsers(courseUsers);
        
        // 获取授权记录
        // 在实际项目中，这里应该获取所有用户的授权记录
        // 为了简化，我们假设API返回的用户数据已经包含了授权信息
      };
      loadUsersAndAuthorizations();
    }
  }, [activeTab]);
  
  // 页面重新获得焦点时再次检查登录状态
  useEffect(() => {
    const handleFocus = async () => {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (response.ok) {
          const userData = await response.json();
          if (userData && userData.userId) {
            setUserId(userData.userId);
            setIsAuthenticated(true);
          } else {
            // 用户未登录，跳转到登录页
            router.push('/login');
          }
        } else {
          // 请求失败，用户未登录
          router.push('/login');
        }
      } catch (error) {
        console.error('重新检查登录状态失败:', error);
        // 发生错误，跳转到登录页
        router.push('/login');
      }
    };
    
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [router]);
  
  // 处理退出登录
  const handleLogout = async () => {
    if (window.confirm('确定要退出登录吗？')) {
      try {
        // 调用退出登录API，不使用await，让浏览器处理重定向
        window.location.href = '/api/auth/logout';
      } catch (error) {
        console.error('退出登录失败:', error);
      }
    }
  };

  // 处理课程切换
  const handleTabChange = (courseId: string) => {
    setActiveTab(courseId);
  };

  const displayedUsers = useMemo(() => {
    const usersWithPermission = users.map(user => {
      if (!activeTab) {
        return {
          ...user,
          hasPermission: false,
          authorizationInfo: undefined
        };
      }

      const authorizationRecord = authorizationRecords.find(record => 
        record.user_id === user.user_id && 
        record.course_id === activeTab
      );

      const hasPermission = user.hasPermission || (!!authorizationRecord && authorizationRecord.status === 'active');

      const authorizationInfo = user.authorizationInfo || (authorizationRecord ? {
        status: authorizationRecord.status,
        start_date: authorizationRecord.start_date,
        end_date: authorizationRecord.end_date
      } : undefined);

      return {
        ...user,
        hasPermission,
        authorizationInfo
      };
    });

    const keyword = searchKeyword.trim();
    if (!keyword) {
      return usersWithPermission;
    }

    return usersWithPermission.filter(user => 
      user.user_name.includes(keyword) ||
      user.phone?.includes(keyword)
    );
  }, [activeTab, authorizationRecords, searchKeyword, users]);

  // 处理添加用户
  const handleAddUser = () => {
    setIsAddUserModalOpen(true);
  };

  // 处理用户搜索
  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const keyword = e.target.value;
    setSearchKeyword(keyword);
  };

  // 处理编辑用户
  const handleEditUser = (user: User) => {
    console.log('编辑用户:', user);
    // 这里可以添加编辑用户逻辑
  };

  // 处理删除授权记录
  const handleDeleteUser = async (user: User) => {
    try {
        // 调用API删除授权记录
        const response = await fetch(`/api/courses/${activeTab}/users/${user.user_id}/authorizations`, {
          method: 'DELETE'
        });
        
        if (response.ok) {
          // 更新授权记录
          const updatedAuthorizations = authorizationRecords.filter(record => 
            !(record.course_id === activeTab && record.user_id === user.user_id)
          );
          
          // 更新授权记录状态
          setAuthorizationRecords(updatedAuthorizations);
          
          // 显示成功通知
          showNotification('授权记录已成功删除', 'success');
          
          // 从用户列表中移除该用户
          setUsers(prevUsers => {
            // 同时更新selectedUser状态
            if (selectedUser && selectedUser.user_id === user.user_id) {
              setSelectedUser(null);
            }
            
            // 从用户列表中移除该用户
            return prevUsers.filter(u => u.user_id !== user.user_id);
          });
        } else {
          // 检查响应是否为空或非JSON
          const contentType = response.headers.get('content-type');
          let errorMessage = '删除授权记录失败，请稍后重试';
          
          if (contentType && contentType.includes('application/json')) {
            try {
              const errorData = await response.json();
              errorMessage = errorData.error || errorMessage;
            } catch (e) {
              console.error('解析错误响应失败:', e);
            }
          } else {
            // 对于非JSON响应，获取文本内容
            try {
              const text = await response.text();
              errorMessage = text || errorMessage;
            } catch (e) {
              console.error('获取错误响应文本失败:', e);
            }
          }
          
          showNotification(errorMessage, 'error');
        }
      } catch (error) {
        console.error('删除授权记录失败:', error);
        showNotification('删除授权记录失败，请稍后重试', 'error');
      }
  };

  // 处理授权配置
  const handleAuthorize = (user: User) => {
    setSelectedUser(user);
    setIsAuthorizationModalOpen(true);
  };



  // 处理添加用户提交
  const handleAddUserSubmit = async (userData: any) => {
    if (!activeTab) {
      showNotification('请先选择一个课程', 'error');
      return;
    }

    try {
      // 调用API将用户添加到课程中
      const response = await fetch(`/api/courses/${activeTab}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(userData)
      });

      if (response.ok) {
        const newUser = await response.json();
        // 更新用户列表
        setUsers(prevUsers => [...prevUsers, newUser]);
        // 关闭模态框
        setIsAddUserModalOpen(false);
        // 显示成功通知
        showNotification('用户添加成功', 'success');
      } else {
        const errorData = await response.json();
        showNotification(errorData.error || '添加用户失败', 'error');
      }
    } catch (error) {
      console.error('添加用户失败:', error);
      showNotification('添加用户失败，请稍后重试', 'error');
    }
  };

  // 处理授权配置提交
  const handleAuthorizationSubmit = async (authorizationData: any) => {
    console.log('授权配置:', authorizationData);
    setIsAuthorizationModalOpen(false);
    
    try {
      // 对于每个授权的课程，调用API更新授权状态
      for (const courseId of authorizationData.courses) {
        // 调用API更新授权状态
        const response = await fetch(`/api/courses/${courseId}/users/${authorizationData.user_id}/authorizations`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            status: 'active',
            start_date: authorizationData.start_date,
            end_date: authorizationData.end_date
          })
        });
        
        if (!response.ok) {
          // 检查响应是否为空或非JSON
          const contentType = response.headers.get('content-type');
          let errorMessage = '授权失败，请稍后重试';
          
          if (contentType && contentType.includes('application/json')) {
            try {
              const errorData = await response.json();
              errorMessage = errorData.error || errorMessage;
            } catch (e) {
              console.error('解析错误响应失败:', e);
            }
          } else {
            // 对于非JSON响应，获取文本内容
            try {
              const text = await response.text();
              errorMessage = text || errorMessage;
            } catch (e) {
              console.error('获取错误响应文本失败:', e);
            }
          }
          
          showNotification(errorMessage, 'error');
          return;
        }
      }
      
      // 所有课程授权成功
      showNotification('课程授权成功', 'success');
      
      // 更新授权记录
      const newAuthorizationRecords = [...authorizationRecords];
      
      // 为每个授权的课程添加授权记录
      authorizationData.courses.forEach((courseId: string) => {
        // 检查是否已经存在该用户对该课程的授权记录
        const existingRecordIndex = newAuthorizationRecords.findIndex(
          record => record.user_id === authorizationData.user_id && record.course_id === courseId
        );
        
        if (existingRecordIndex >= 0) {
          // 如果存在，更新状态为active
          newAuthorizationRecords[existingRecordIndex] = {
            ...newAuthorizationRecords[existingRecordIndex],
            status: 'active' as const,
            start_date: authorizationData.start_date,
            end_date: authorizationData.end_date
          };
        } else {
          // 如果不存在，添加新的授权记录
          newAuthorizationRecords.push({
            id: Date.now().toString(),
            user_id: authorizationData.user_id,
            course_id: courseId,
            start_date: authorizationData.start_date,
            end_date: authorizationData.end_date,
            status: 'active' as const,
            created_at: new Date().toISOString()
          });
        }
      });
      
      // 更新授权记录状态
      setAuthorizationRecords(newAuthorizationRecords);
      
      // 更新用户权限状态
      setUsers(prevUsers => {
        return prevUsers.map(user => {
          if (user.user_id === authorizationData.user_id) {
            // 计算用户授权的课程数量
            const userAuthorizedCourses = newAuthorizationRecords.filter(
              record => record.user_id === user.user_id && record.status === 'active'
            );
            
            const updatedUser = {
              ...user,
              authorized_courses_count: userAuthorizedCourses.length,
              // 直接更新当前课程的权限状态
              hasPermission: true,
              authorizationInfo: {
                status: 'active' as const,
                start_date: authorizationData.start_date,
                end_date: authorizationData.end_date
              }
            };
            
            // 同时更新selectedUser状态
            if (selectedUser && selectedUser.user_id === user.user_id) {
              setSelectedUser(updatedUser);
            }
            
            return updatedUser;
          }
          return user;
        });
      });
    } catch (error) {
      console.error('授权失败:', error);
      showNotification('授权失败，请稍后重试', 'error');
    }
  };

  // 处理移除权限
  const handleRemovePermission = async (user: User) => {
    if (window.confirm(`确定要移除用户 ${user.user_name} 对当前课程的权限吗？`)) {
      console.log('移除权限:', user);
      
      try {
        // 调用API移除权限
        const response = await fetch(`/api/courses/${activeTab}/users/${user.user_id}/authorizations`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ status: 'revoked' })
        });
        
        if (response.ok) {
          // 更新授权记录
          const updatedAuthorizations = authorizationRecords.map(record => 
            record.course_id === activeTab && record.user_id === user.user_id
              ? { ...record, status: 'revoked' as const }
              : record
          );
          
          // 更新授权记录状态
          setAuthorizationRecords(updatedAuthorizations);
          
          // 显示成功通知
          showNotification('权限移除成功', 'success');
          
          // 更新用户权限状态
          setUsers(prevUsers => {
            return prevUsers.map(u => {
              if (u.user_id === user.user_id) {
                // 计算用户授权的课程数量
                const userAuthorizedCourses = updatedAuthorizations.filter(
                  record => record.user_id === user.user_id && record.status === 'active'
                );
                
                const updatedUser = {
                  ...u,
                  authorized_courses_count: userAuthorizedCourses.length,
                  // 更新当前课程的权限状态
                  hasPermission: false,
                  authorizationInfo: {
                    status: 'revoked' as const,
                    start_date: u.authorizationInfo?.start_date || null,
                    end_date: u.authorizationInfo?.end_date || null
                  }
                };
                
                // 同时更新selectedUser状态
                if (selectedUser && selectedUser.user_id === u.user_id) {
                  setSelectedUser(updatedUser);
                }
                
                return updatedUser;
              }
              return u;
            });
          });
        } else {
          // 检查响应是否为空或非JSON
          const contentType = response.headers.get('content-type');
          let errorMessage = '移除权限失败，请稍后重试';
          
          if (contentType && contentType.includes('application/json')) {
            try {
              const errorData = await response.json();
              errorMessage = errorData.error || errorMessage;
            } catch (e) {
              console.error('解析错误响应失败:', e);
            }
          } else {
            // 对于非JSON响应，获取文本内容
            try {
              const text = await response.text();
              errorMessage = text || errorMessage;
            } catch (e) {
              console.error('获取错误响应文本失败:', e);
            }
          }
          
          showNotification(errorMessage, 'error');
        }
      } catch (error) {
        console.error('移除权限失败:', error);
        showNotification('移除权限失败，请稍后重试', 'error');
      }
    }
  };

  return (
    <div className="min-h-screen">


      {/* 主内容区 */}
      <div className="container mx-auto space-y-6">
        {/* 两栏布局 */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          {/* 左侧课程列表 - 应用glass-panel样式 */}
          <div className="col-span-3 h-full">
            <CourseSidebar 
              courses={courses}
              activeTab={activeTab}
              onTabChange={handleTabChange}
            />
          </div>

          {/* 右侧内容区域 */}
          <div className="col-span-9 space-y-6">
            {/* 课程信息项 - 变窄右置 */}
            <section className="glass-panel shadow-border p-6 col-span-6 ml-auto">
              {(() => {
                const activeCourse = courses.find(course => course.course_id === activeTab);
                return (
              <div className="flex items-center space-x-6">
                {/* 课程封面 */}
                {activeCourse?.cover_image ? (
                  <img 
                    src={activeCourse.cover_image} 
                    alt={`${activeCourse.title} 封面`} 
                    className="w-40 h-24 object-cover rounded-md"
                  />
                ) : (
                  <div className="w-40 h-24 bg-white/10 rounded-md flex items-center justify-center">
                    <span className="text-white/60 text-sm">暂无封面</span>
                  </div>
                )}
                
                {/* 课程标题和介绍 */}
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h3 className="text-lg font-semibold text-white">{activeCourse?.title || '未选择课程'}</h3>
                  </div>
                  {activeCourse?.description && (
                    <p className="mt-1 text-sm text-white/80 line-clamp-2">{activeCourse.description}</p>
                  )}

                </div>
              </div>
                );
              })()}
            </section>

            {/* 右侧用户管理区 - 应用glass-panel样式 */}
            <div className="glass-panel shadow-border rounded-lg overflow-hidden">
              {/* 操作栏 - 搜索框和添加用户按钮 */}
              <div className="flex justify-between items-center bg-white/5 px-6 py-3 border-b border-white/5">
                <input 
                  type="text" 
                  placeholder="搜索用户..." 
                  className="px-3 py-2 border border-white/10 rounded-md bg-white/5 text-white focus:outline-none focus:ring-2 focus:ring-primary"
                  value={searchKeyword}
                  onChange={handleSearch}
                />
                <button 
                  className="px-4 py-2 bg-blue-600/80 hover:bg-blue-600 text-white font-medium rounded-lg shadow hover:bg-blue-600/90 transition-colors text-sm"
                  onClick={handleAddUser}
                >
                  + 添加用户
                </button>
              </div>

              {/* 用户表格 */}
              <UserTable 
                users={displayedUsers}
                onEdit={handleEditUser} 
                onDelete={handleDeleteUser} 
                onAuthorize={handleAuthorize}
                onRemovePermission={handleRemovePermission}
                selectedCourseId={activeTab}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 添加用户模态框 */}
      <UserAddModal 
        isOpen={isAddUserModalOpen}
        onClose={() => setIsAddUserModalOpen(false)}
        onSubmit={handleAddUserSubmit}
      />

      {/* 授权配置模态框 */}
      <CourseAuthorizationModal 
        isOpen={isAuthorizationModalOpen}
        onClose={() => setIsAuthorizationModalOpen(false)}
        onSubmit={handleAuthorizationSubmit}
        user={selectedUser || { user_id: '', user_name: '' }} // 传递选中的用户数据
        courses={courses} // 传递当前用户的所有课程
        selectedCourseId={activeTab} // 传递当前选中的课程ID
      />



      {/* 通知消息 */}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {notifications.map(notification => (
          <div 
            key={notification.id}
            className={`px-4 py-3 rounded-md shadow-lg flex items-center justify-between transition-all duration-300 transform translate-x-0 opacity-100 ${notification.type === 'success' ? 'bg-green-100 text-green-800' : notification.type === 'error' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}
          >
            <span>{notification.message}</span>
            <button 
              className="ml-4 text-sm font-medium hover:underline"
              onClick={() => setNotifications(prev => prev.filter(n => n.id !== notification.id))}
            >
              关闭
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
