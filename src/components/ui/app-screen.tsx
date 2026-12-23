import Image from "next/image";

/**
 * A real Android app screen in a plain rounded card (never a phone frame).
 * `crop` shows part of the 1233 x 2673 screenshot: the card's aspect ratio,
 * the image width as a % of the card and how far up it is shifted.
 */
export function AppScreen({
  src,
  alt,
  aspect,
  imageWidth = 100,
  offsetTop = 0,
  className = "",
  sizes = "(min-width: 768px) 340px, 236px",
  priority = false,
}: {
  src: string;
  alt: string;
  aspect: string;
  imageWidth?: number;
  offsetTop?: number;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <figure
      className={`relative m-0 shrink-0 overflow-hidden rounded-[22px] border border-[#e3e6e3] bg-white shadow-[0_18px_40px_rgba(15,15,15,0.12),0_2px_6px_rgba(15,15,15,0.06)] ${className}`}
      style={{ aspectRatio: aspect }}
    >
      <Image
        src={src}
        alt={alt}
        width={1233}
        height={2673}
        sizes={sizes}
        priority={priority}
        className="block h-auto max-w-none"
        style={{ width: `${imageWidth}%`, marginTop: `${offsetTop}%` }}
      />
    </figure>
  );
}
