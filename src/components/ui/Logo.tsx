/* The client's Sabrina logo, rendered white for dark backgrounds. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/sabrina-symbol-white.png" alt="" className={`object-contain ${className}`} />;
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-9 w-auto" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/sabrina-wordmark-white.png" alt="Sabrina" className="h-5 w-auto" />
    </span>
  );
}
