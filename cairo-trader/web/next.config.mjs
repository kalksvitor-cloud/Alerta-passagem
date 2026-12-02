/** API Python atrás do mesmo domínio: o cookie de sessão fica restrito à origem do painel. */
const API = process.env.CAIRO_API_URL || "http://127.0.0.1:8000";

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/ws", destination: `${API}/ws` },
      // canal do executor (token Bearer próprio, sem cookie)
      { source: "/ingest/:path*", destination: `${API}/ingest/:path*` },
      { source: "/executor/:path*", destination: `${API}/executor/:path*` },
    ];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
