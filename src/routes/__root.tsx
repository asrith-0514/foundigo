import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Layout } from "../components/foundigo/layout";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="page-shell not-found-shell">
      <span className="eyebrow">A SMALL DETOUR</span>
      <h1>404</h1>
      <h2>This page is having a lost moment.</h2>
      <p>
        The page you’re looking for doesn’t exist or has been moved. Let’s get you back somewhere
        useful.
      </p>
      <Link to="/" className="button primary">
        Back to FOUNDIGO
      </Link>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="page-shell not-found-shell">
      <span className="eyebrow">A LITTLE INTERFERENCE</span>
      <h1>This page didn’t load.</h1>
      <p>Something interrupted this part of the story. You can try again or head back home.</p>
      <div className="error-actions">
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="button primary"
        >
          Try again
        </button>
        <a href="/" className="button outlined">
          Go home
        </a>
      </div>
    </div>
  );
}

const themeScript = `try{if(localStorage.getItem('foundigo-theme')==='light'){document.documentElement.classList.remove('dark')}else{document.documentElement.classList.add('dark')}}catch(e){document.documentElement.classList.add('dark')}`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FOUNDIGO — Lost things. Found people." },
      {
        name: "description",
        content: "Your campus lost and found. A little kindness, a big comeback.",
      },
      { name: "theme-color", content: "#111019" },
      { property: "og:title", content: "FOUNDIGO — Lost things. Found people." },
      {
        property: "og:description",
        content: "Your campus lost and found. A little kindness, a big comeback.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap",
      },
    ],
    scripts: [{ children: themeScript }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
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

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <Layout>
        <Outlet />
      </Layout>
    </QueryClientProvider>
  );
}
