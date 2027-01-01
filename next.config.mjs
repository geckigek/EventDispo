/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // PDFKit: .afm-Dateien aus node_modules — Bundling bricht sonst mit ENOENT (Helvetica.afm).
    serverComponentsExternalPackages: ["pdfkit"],
  },
};

export default nextConfig;
