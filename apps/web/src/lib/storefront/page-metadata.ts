import type { Metadata } from "next";
import { headers } from "next/headers";
import type { PublicStorefrontHeaderDto } from "@/components/storefront/types";

/** What people see in the browser tab and when someone shares the link in a chat. */
export async function buildStorefrontMetadata(
  storefront: PublicStorefrontHeaderDto,
  { title, description }: { title: string; description: string },
): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  const image = storefront.coverUrl ?? storefront.logoUrl;

  return {
    title: { absolute: title },
    description,
    ...(host ? { metadataBase: new URL(`${protocol.split(",")[0]}://${host}`) } : {}),
    ...(storefront.logoUrl
      ? { icons: { icon: storefront.logoUrl, apple: storefront.logoUrl } }
      : {}),
    openGraph: {
      title,
      description,
      siteName: storefront.organizationName,
      locale: "es_MX",
      type: "website",
      ...(image ? { images: [image] } : {}),
    },
  };
}
