import { cn } from '@/components/ui';

/** ST Fleet Solutions brand assets (public/brand/, source: stfleetsolutions.rs). */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return <img src="/brand/stfleetsolutions-icon.svg" width={size} height={size} alt="ST Fleet Solutions" className={cn('shrink-0', className)} />;
}

/** Full wordmark; `onDark` forces the light-text variant (e.g. on navy backgrounds). */
export function Logo({ collapsed, onDark, height = 26, className }: { collapsed?: boolean; onDark?: boolean; height?: number; className?: string }) {
  if (collapsed) return <LogoMark size={height} className={className} />;
  const width = Math.round((height * 137) / 27);
  return (
    <span className={cn('inline-flex shrink-0', className)} style={{ height }}>
      {onDark ? (
        <img src="/brand/stfleetsolutions-dark.svg" alt="ST Fleet Solutions" width={width} height={height} />
      ) : (
        <>
          <img src="/brand/stfleetsolutions.svg" alt="ST Fleet Solutions" width={width} height={height} className="dark:hidden" />
          <img src="/brand/stfleetsolutions-dark.svg" alt="ST Fleet Solutions" width={width} height={height} className="hidden dark:block" />
        </>
      )}
    </span>
  );
}
