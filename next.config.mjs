/** @type {import('next').NextConfig} */
const nextConfig = {
  // PDFKit: .afm-Dateien aus node_modules — Bundling bricht sonst mit ENOENT (Helvetica.afm).
  serverExternalPackages: ["pdfkit"],
  // Kein automatisch erzeugtes AGENTS.md beim Start von "next dev".
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
