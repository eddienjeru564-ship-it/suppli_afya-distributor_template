"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type ReactNode } from "react";

/**
 * A product photo that never shows as a broken image. A photo that fails to load (a dropped
 * connection on slow mobile data, usually) is tried once more after a short wait; if it fails
 * again, the drawn pack takes its place, so the stage is never empty.
 *
 * A photo can fail before the page's scripts arrive, when no error handler is attached yet, so
 * the ref also checks for one that has already finished without a picture.
 */
export function PackPhoto({
  src,
  sizes,
  eager,
  fallback,
}: {
  src: string;
  sizes: string;
  eager?: boolean;
  fallback: ReactNode;
}) {
  const [tries, setTries] = useState(0);
  const failed = tries >= 2;

  const fail = useCallback(() => setTries((t) => (t === 0 ? 1 : 2)), []);
  // The second try, after a short wait for the connection to come back.
  useEffect(() => {
    if (tries !== 1) return;
    const id = setTimeout(() => setTries(1.5), 2500);
    return () => clearTimeout(id);
  }, [tries]);
  const check = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && img.complete && img.naturalWidth === 0 && img.getAttribute("src")) fail();
    },
    [fail],
  );

  if (failed) return <>{fallback}</>;
  // 1: waiting before the second try (nothing rendered, so the white stage shows); 1.5: second try.
  if (tries === 1) return null;
  return (
    <Image
      key={tries}
      ref={check}
      src={src}
      alt=""
      fill
      {...(eager ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
      sizes={sizes}
      className="object-contain"
      onError={fail}
    />
  );
}
