import { prisma } from "@dolphin/db";
import { uploadedImageId, uploadedImagePath } from "@/lib/uploaded-image";

/** Logos, covers and dish photos. Anyone with the page can see them; a new photo gets a new address. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uploadedImageId(uploadedImagePath((await params).id));
  const image = id
    ? await prisma.uploadedImage.findUnique({
        where: { id },
        select: { bytes: true, contentType: true },
      })
    : null;
  if (!image) return new Response("No encontrada", { status: 404 });

  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
