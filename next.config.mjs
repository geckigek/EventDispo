/** @type {import('next').NextConfig} */
const nextConfig = {
  // PDFKit: .afm-Dateien aus node_modules — Bundling bricht sonst mit ENOENT (Helvetica.afm).
  serverExternalPackages: ["pdfkit"],
};

export default nextConfig;
