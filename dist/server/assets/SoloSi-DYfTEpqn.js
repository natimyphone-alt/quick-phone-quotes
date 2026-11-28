import { jsx, jsxs, Fragment } from "react/jsx-runtime";
import { Link } from "@tanstack/react-router";
import { u as useAuth } from "./use-auth-DLEZ3udt.js";
import { p as puedeVer } from "./permisos-CbuG5PnZ.js";
function SoloSi({ seccion, children }) {
  const { loading, user, rol } = useAuth();
  if (loading || user && rol === null) return /* @__PURE__ */ jsx("p", { className: "text-muted-foreground", children: "Cargando..." });
  if (!puedeVer(rol, seccion)) {
    return /* @__PURE__ */ jsxs("div", { className: "py-10 text-center space-y-2", children: [
      /* @__PURE__ */ jsx("p", { className: "text-muted-foreground", children: "Esta sección no está disponible para tu usuario." }),
      /* @__PURE__ */ jsx(Link, { to: "/app", className: "underline", children: "Volver al inicio" })
    ] });
  }
  return /* @__PURE__ */ jsx(Fragment, { children });
}
export {
  SoloSi as S
};
