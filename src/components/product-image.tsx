"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { canonicalImageUrl, getDisplayImageSrc, IMAGE_PLACEHOLDER_DATA_URI } from "@/lib/image-proxy";

function ImageFallback({ alt, className }: { alt: string; className?: string }) {
  return (
    <div
      className={cn("flex items-center justify-center bg-[#eef0ff]", className)}
      role="img"
      aria-label={alt}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={IMAGE_PLACEHOLDER_DATA_URI}
        alt=""
        aria-hidden="true"
        className="h-full w-full object-contain p-[8%]"
      />
    </div>
  );
}

function ProductImageInner({
  src,
  alt,
  className,
  fallbackClassName = "bg-[#eef0ff]",
  fit = "cover",
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fit?: "cover" | "contain";
}) {
  const [failed, setFailed] = useState(false);

  const trimmed = src?.trim() ?? "";
  const isLocal = trimmed.startsWith("data:") || trimmed.startsWith("/");
  const remote = !isLocal && trimmed ? canonicalImageUrl(trimmed) : "";
  const isRemote = remote.startsWith("https://");

  let displaySrc: string | undefined;
  if (trimmed && !failed) {
    if (isLocal) displaySrc = trimmed;
    else if (isRemote) displaySrc = getDisplayImageSrc(remote);
  }

  const isScreenshot = trimmed.startsWith("data:");
  const objectFit = isScreenshot ? "contain" : fit;

  if (!displaySrc) {
    return <ImageFallback alt={alt} className={cn(fallbackClassName, className)} />;
  }

  return (
    <div
      className={cn(
        "overflow-hidden",
        objectFit === "contain" && "flex items-center justify-center bg-[#eef0ff]",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={displaySrc}
        alt={alt}
        className={cn(
          "h-full w-full",
          objectFit === "contain" ? "object-contain object-center" : "object-cover object-center"
        )}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function ProductImage({
  src,
  alt,
  className,
  fallbackClassName,
  fit = "cover",
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fit?: "cover" | "contain";
}) {
  return (
    <ProductImageInner
      key={src ?? ""}
      src={src}
      alt={alt}
      className={className}
      fallbackClassName={fallbackClassName}
      fit={fit}
    />
  );
}

export { getAnalysisHeroImage } from "@/lib/product-images";
