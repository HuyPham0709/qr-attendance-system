import React, { useState, useEffect } from 'react';
import { resolveMediaUrl, DEFAULT_EVENT_FALLBACK } from '../lib/media';

interface SafeImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string;
  alt: string;
}

export function SafeImage({
  src,
  fallbackSrc = DEFAULT_EVENT_FALLBACK,
  alt,
  className = '',
  ...rest
}: SafeImageProps) {
  const [currentSrc, setCurrentSrc] = useState<string>(() => resolveMediaUrl(src, fallbackSrc));
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setCurrentSrc(resolveMediaUrl(src, fallbackSrc));
    setHasError(false);
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (!hasError) {
      setHasError(true);
      setCurrentSrc(fallbackSrc);
    }
  };

  return (
    <img
      src={currentSrc}
      alt={alt}
      onError={handleError}
      className={`${className} ${hasError ? 'object-cover filter contrast-90' : ''}`}
      {...rest}
    />
  );
}
