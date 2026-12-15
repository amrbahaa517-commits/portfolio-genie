import { useEffect, useState } from 'react';
import { Code2 } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

function normalizeImageSrc(raw?: string): string | undefined {
  if (!raw) return raw;
  if (raw.includes('googleusercontent.com') && /=s\d+-c$/.test(raw)) {
    return raw.replace(/=s\d+-c$/, '=s512-c');
  }
  return raw;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = normalizeImageSrc(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Code2 className="w-7 h-7 mb-2 opacity-70" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-2 max-w-[200px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

