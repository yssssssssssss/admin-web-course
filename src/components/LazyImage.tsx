import React, { useState, useEffect, useRef } from 'react';

interface LazyImageProps {
  src: string | null;
  alt?: string;
  className?: string;
  placeholder?: React.ReactNode;
  errorPlaceholder?: React.ReactNode;
  preload?: boolean;
  priority?: boolean;
  onClick?: () => void;
  onLoad?: () => void;
  onError?: () => void;
  retryCount?: number;
}

/**
 * 图片懒加载组件
 * @description 使用Intersection Observer API实现图片懒加载，支持预加载、优先级设置和失败重试
 * @param {string | null} src - 图片URL
 * @param {string} [alt] - 图片替代文本
 * @param {string} [className] - 图片CSS类名
 * @param {React.ReactNode} [placeholder] - 加载占位符
 * @param {React.ReactNode} [errorPlaceholder] - 加载失败占位符
 * @param {boolean} [preload] - 是否预加载图片
 * @param {boolean} [priority] - 是否设置为高优先级加载
 * @param {function} [onLoad] - 图片加载成功回调
 * @param {function} [onError] - 图片加载失败回调
 * @param {number} [retryCount] - 加载失败重试次数，默认3次
 * @returns {React.ReactElement} 懒加载图片组件
 */
export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  alt = '',
  className = '',
  placeholder = (
    <div className="bg-gray-200 animate-pulse w-full h-full flex items-center justify-center">
      <span className="text-gray-500">加载中...</span>
    </div>
  ),
  errorPlaceholder = (
    <div className="bg-gray-200 w-full h-full flex items-center justify-center">
      <span className="text-red-500">加载失败</span>
    </div>
  ),
  preload = false,
  priority = false,
  onClick,
  onLoad,
  onError,
  retryCount = 3
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retry, setRetry] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  // 加载图片
  const loadImage = () => {
    if (!src) {
      setHasError(true);
      return;
    }

    const img = new Image();
    
    // 设置图片优先级
    if (priority) {
      img.fetchPriority = 'high';
    }

    img.onload = () => {
      setIsLoaded(true);
      if (onLoad) onLoad();
    };

    img.onerror = () => {
      if (retry < retryCount) {
        // 重试加载
        setTimeout(() => {
          setRetry(prev => prev + 1);
        }, 1000 * Math.pow(2, retry)); // 指数退避
      } else {
        setHasError(true);
        if (onError) onError();
      }
    };

    img.src = src;
  };

  // 初始化Intersection Observer
  useEffect(() => {
    // 如果已经加载或有错误，不再处理
    if (isLoaded || hasError) return;

    // 如果是预加载或优先级高，立即加载
    if (preload || priority) {
      loadImage();
      return;
    }

    // 检查Intersection Observer是否可用
    if ('IntersectionObserver' in window) {
      observerRef.current = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              loadImage();
              // 加载后停止观察
              if (observerRef.current) {
                observerRef.current.unobserve(entry.target);
                observerRef.current.disconnect();
              }
            }
          });
        },
        {
          rootMargin: '200px 0px', // 提前200px开始加载
          threshold: 0.1 // 10%可见时开始加载
        }
      );

      if (imgRef.current) {
        observerRef.current.observe(imgRef.current);
      }
    } else {
      // 降级处理：直接加载图片
      loadImage();
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [src, preload, priority, isLoaded, hasError, retry]);

  // 当重试计数变化时重新加载
  useEffect(() => {
    if (retry > 0) {
      loadImage();
    }
  }, [retry]);

  return (
    <div 
      className={`lazy-image-container ${className}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      {!isLoaded && !hasError && placeholder}
      {hasError && errorPlaceholder}
      <img
        ref={imgRef}
        src={src || ''}
        alt={alt}
        className={`lazy-image ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-300`}
        style={{
          display: hasError ? 'none' : 'block',
          width: '100%',
          height: 'auto'
        }}
        // 阻止默认加载
        loading={priority ? 'eager' : 'lazy'}
      />
    </div>
  );
};
