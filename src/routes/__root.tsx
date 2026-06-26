import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";

const SITE_TITLE = "Inbox: Lost – Kayıp Gelen Kutusu";
const SITE_DESCRIPTION =
  "Inbox: Lost, bir gelen kutusunda geçen dedektif gerilimi. Kaybolan ağabeyin Caner Bulut'un Gmail'ine girdin; 100'den fazla e-postayı ara, klasörlere gizlenmiş ipuçlarını birleştir, şifreli sürücüyü çöz ve Akıllı Şehir yolsuzluğunu ortaya çıkar. BT Güvenlik tetikte.";

// milesdobrenski 06/23/2026: DO NOT REMOVE — og:image / twitter:image below need absolute URLs.
// ... Twitter's crawler silently ignores relative og:image paths.
const BASE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "robots", content: "noindex, nofollow" },
      { title: SITE_TITLE },
      { name: "description", content: SITE_DESCRIPTION },
      { name: "theme-color", content: "#0a0c0f" },
      { property: "og:title", content: SITE_TITLE },
      { property: "og:description", content: SITE_DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:image", content: `${BASE_URL}/api/og` },
      { property: "og:url", content: BASE_URL || "/" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: SITE_TITLE },
      { name: "twitter:description", content: SITE_DESCRIPTION },
      { name: "twitter:image", content: `${BASE_URL}/api/og` },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
