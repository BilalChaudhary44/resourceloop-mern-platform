const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

let gisLoadPromise = null;

export const getGoogleClientId = () =>
  String(import.meta.env?.VITE_GOOGLE_CLIENT_ID || "").trim();

export const loadGoogleIdentityServices = () => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Google Sign-In requires a browser"));
  }

  if (window.google?.accounts?.id) {
    gisLoadPromise = null;
    return Promise.resolve(window.google.accounts.id);
  }

  if (!gisLoadPromise) {
    gisLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
      const script = existing || document.createElement("script");

      const cleanup = () => {
        script.removeEventListener("load", onLoad);
        script.removeEventListener("error", onError);
      };

      const onLoad = () => {
        cleanup();
        if (window.google?.accounts?.id) {
          gisLoadPromise = null;
          resolve(window.google.accounts.id);
        } else {
          gisLoadPromise = null;
          reject(new Error("Google Sign-In could not be loaded"));
        }
      };

      const onError = () => {
        cleanup();
        gisLoadPromise = null;
        reject(new Error("Google Sign-In could not be loaded"));
      };

      script.addEventListener("load", onLoad);
      script.addEventListener("error", onError);

      if (!existing) {
        script.src = GIS_SCRIPT_URL;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
    });
  }

  return gisLoadPromise;
};
