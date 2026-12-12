'use client';

import { getImageProps } from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';

interface LazyImageProps {
  src: string | null;
  alt?: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  placeholder?: ReactNode;
  errorPlaceholder?: ReactNode;
  preload?: boolean;
  priority?: boolean;
  onClick?: () => void;
  onLoad?: () => void;
  onError?: () => void;
  retryCount?: number;
}

// Only public, unmodified raster URLs belong in the shared Next image cache.
// Signed links, existing transforms, blob previews and unfamiliar hosts stay direct.
function canResize(src: string) {
  if (!/\.(?:jpe?g|png|webp|avif)$/i.test(src) || /[?#\\]/.test(src)) return false;
  if (src.startsWith('/images/')) return !src.includes('..') && !/%2e/i.test(src);
  if (!src.startsWith('https://')) return false;
  try {
    const url = new URL(src);
    return !url.username && !url.password && !url.port && (
      url.hostname === 'classroom-1312406422.cos.ap-guangzhou.myqcloud.com' ||
      url.hostname === '2.z.wiki' || url.hostname === process.env.NEXT_PUBLIC_COS_IMAGE_HOST
    );
  } catch {
    return false;
  }
}

const pending = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;

function watch(element: Element, show: () => void) {
  if (typeof IntersectionObserver !== 'function') {
    show();
    return;
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) pending.get(entry.target)?.();
    }
  }, { rootMargin: '160px' });
  pending.set(element, show);
  observer.observe(element);
  return () => {
    pending.delete(element);
    observer?.unobserve(element);
    if (!pending.size) {
      observer?.disconnect();
      observer = undefined;
    }
  };
}

// A source change also cancels outstanding observation and retry timers.
export function LazyImage(props: LazyImageProps) {
  return <ImageSlot key={props.src} {...props} />;
}

function ImageSlot({
  src, alt = '', width, height, sizes, className = '', placeholder,
  errorPlaceholder = '加载失败', preload, priority, onClick, onLoad, onError, retryCount = 0,
}: LazyImageProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [original, setOriginal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'loaded' | 'failed' | 'retry'>('loading');
  // A drag can move the priority row. Keep the decoded image when it moves.
  const active = near || preload || priority || state === 'loaded';
  const resized = !!src && !original && canResize(src);

  useEffect(() => {
    if (!active && src && ref.current) return watch(ref.current, () => setNear(true));
  }, [active, src]);

  useEffect(() => {
    if (state !== 'retry') return;
    const timer = setTimeout(() => {
      setAttempt(value => value + 1);
      setState('loading');
    }, 1000 * 2 ** attempt);
    return () => clearTimeout(timer);
  }, [state, attempt]);

  const fail = () => {
    if (resized) {
      setOriginal(true);
      setState('loading');
    } else if (attempt < Math.min(3, retryCount)) {
      setState('retry');
    } else {
      setState('failed');
      onError?.();
    }
  };

  const failed = !src || state === 'failed';
  const image = src && active && !failed && state !== 'retry' ? getImageProps({
    src, alt, width, height, sizes, unoptimized: !resized,
    loading: 'eager', fetchPriority: priority ? 'high' : 'auto',
  }).props : null;

  return (
    <span ref={ref} className={`relative block overflow-hidden ${className}`}
      role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? alt : undefined} onClick={onClick}
      onKeyDown={onClick ? event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      } : undefined}>
      {failed ? (
        <span className="absolute inset-0 flex items-center justify-center bg-white/10 text-center text-xs text-current">
          {errorPlaceholder}
        </span>
      ) : state !== 'loaded' && (
        <span aria-hidden className="absolute inset-0 bg-current/5">{placeholder}</span>
      )}
      {src && !active && (
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} width={width} height={height} loading="lazy"
            className="absolute inset-0 h-full w-full object-cover" />
        </noscript>
      )}
      {image && (
        // getImageProps supplies Next's selected sizes, srcSet and fallback src in one render.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${original}-${attempt}`} {...image} alt={alt} draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          onLoad={() => { setState('loaded'); onLoad?.(); }} onError={fail} />
      )}
    </span>
  );
}
