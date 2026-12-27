export const parseAuthLink = (search) => {
  const params = new URLSearchParams(search);
  const rawMode = params.get("mode");
  const mode =
    rawMode === "reset-password" || rawMode === "reset"
      ? "reset"
      : rawMode === "verify-email"
      ? "verify-email"
      : "login";

  return { mode, token: params.get("token") || "" };
};

export const isAuthLinkMode = (mode) => mode === "reset" || mode === "verify-email";
