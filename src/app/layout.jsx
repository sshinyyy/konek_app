import "./globals.css";
export const metadata = {
    title: "Konek Barangay — Community Services",
    description: "Role-based resident, staff, and administrator services for Barangay Banonong.",
};
export default function RootLayout({ children }) {
    return (<html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>);
}
