/// <reference types="vite/client" />
// Only the regular application includes wallet connection and signing.
export const demoBuild =
  import.meta.env.MODE === 'demo' ||
  import.meta.env.MODE === 'demo-v10' ||
  import.meta.env.MODE === 'demo-v11'
