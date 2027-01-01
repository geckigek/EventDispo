import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts"] },
  ...coreWebVitals,
  ...typescript,
  // Daten werden beim Öffnen einer Seite per Effekt geladen; die neue Regel aus React 19 meldet jede dieser Stellen.
  { rules: { "react-hooks/set-state-in-effect": "off" } },
];

export default config;
