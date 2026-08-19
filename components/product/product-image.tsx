import Image from "next/image";

export function ProductImage({ imageId, alt, className }: { imageId: string; alt: string; className?: string }) {
  return <Image src={`/product-images/${imageId}`} alt={alt} width={640} height={640} unoptimized className={className} />;
}
