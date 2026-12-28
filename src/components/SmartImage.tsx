import { useEffect, useRef, useState } from "react";

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src?: string | null;
  alt: string;
  aspect?: string; // e.g. "1/1"
  fallback?: React.ReactNode;
}

// Lazy + progressive image: reserves aspect box, decodes async, fades in.
export default function SmartImage({ src, alt, aspect = "1/1", fallback, className = "", ...rest }: Props) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } });
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!src) return <div className={`bg-muted ${className}`} style={{ aspectRatio: aspect }}>{fallback}</div>;

  return (
    <div className={`relative overflow-hidden bg-muted ${className}`} style={{ aspectRatio: aspect }}>
      <img
        ref={ref}
        src={inView ? src : undefined}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        {...rest}
      />
    </div>
  );
}
