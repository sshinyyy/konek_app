const nextConfig = {
    async headers() {
        return [
            {
                source: "/(.*)",
                headers: [
                    { key: "X-Content-Type-Options", value: "nosniff" },
                    { key: "X-Frame-Options", value: "DENY" },
                    { key: "Referrer-Policy", value: "no-referrer" },
                    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
                    ...(process.env.NODE_ENV === "production"
                        ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
                        : []),
                ],
            },
            {
                source: "/api/:path*",
                headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
            },
        ];
    },
};
export default nextConfig;
