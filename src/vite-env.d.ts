/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __THEME_STAGES__: Record<string, string>;
declare const __THEME_FRAMES__: Record<string, string>;

declare module '*.module.css' {
  const classes: { readonly [key: string]: string };
  export default classes;
}
