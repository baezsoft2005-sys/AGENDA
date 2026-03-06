// index.js
import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import expressLayouts from "express-ejs-layouts";

// Rutas
import authRoutes from "./routes/auth.routes.js";
import clientesRoutes from "./routes/clientesRoutes.js";
import profesionalesRoutes from "./routes/profesionales.routes.js";
import serviciosRoutes from "./routes/servicios.routes.js";
import profesional_serviciosRoutes from "./routes/profesional_servicios.routes.js";
import profesional_bloqueoRoutes from "./routes/profesional_bloqueo.routes.js";
import profesional_horariosRoutes from "./routes/profesional_horario.routes.js";
import agenda_slotRoutes from "./routes/agenda_slot.routes.js";
import turnosRoutes from "./routes/turnosRoutes.js";
import reservasRoutes from "./routes/reservas.routes.js";

import { verifyToken } from "./utils/jwt.js"; // tu helper JWT

dotenv.config();
const app = express();

// Body parser y cookies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// EJS y layouts
app.set("view engine", "ejs");
app.use(expressLayouts);
app.set("layout", "layout");

// -------------------
// VARIABLES GLOBALES PARA VISTAS
// -------------------
app.use((req, res, next) => {
  res.locals.query = req.query || {};
  res.locals.errors = [];
  res.locals.formData = {};

  // leer token JWT desde cookie
  const token = req.cookies.token;
  if (token) {
    const user = verifyToken(token);
    res.locals.user = user || null;
  } else {
    res.locals.user = null;
  }
  next();
});

// -------------------
// MIDDLEWARE DE AUTENTICACIÓN
// -------------------
const isAuthenticated = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) {
    if (req.method === "GET") return res.redirect("/auth/login");
    return res.status(401).json({ message: "No autorizado" });
  }

  const user = verifyToken(token);
  if (!user) {
    if (req.method === "GET") return res.redirect("/auth/login");
    return res.status(401).json({ message: "Token inválido o expirado" });
  }

  req.user = user; // ahora puedes usar req.user en tus rutas
  next();
};
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      if (req.method === "GET") return res.redirect("/auth/login");
      return res.status(401).json({ message: "No autorizado" });
    }

    if (!roles.includes(req.user.rol)) {
      if (req.method === "GET") return res.status(403).send("Acceso denegado");
      return res.status(403).json({ message: "Acceso denegado" });
    }

    next();
  };
};
// -------------------
// RESERVAS PÚBLICAS (sin JWT y sin layout)
// -------------------
app.use("/reservas", (req, res, next) => {
  const originalRender = res.render;

  res.render = function (view, options = {}, callback) {
    options.layout = false;
    return originalRender.call(this, view, options, callback);
  };

  next();
});
app.use("/auth/login", (req, res, next) => {
  const originalRender = res.render;

  res.render = function (view, options = {}, callback) {
    options.layout = false;
    return originalRender.call(this, view, options, callback);
  };

  next();
});
app.use("/reservas", reservasRoutes);


// -------------------
// RUTAS PÚBLICAS
// -------------------
app.use("/auth", authRoutes); // login y registro (solo admin necesita JWT)

// -------------------
// RUTAS PROTEGIDAS (requieren JWT)
// -------------------
app.use(
  [
    "/clientes",
    "/profesionales",
    "/servicios",
    "/agenda_slot",
    "/profesionales",
    "/profesional_horario",
    "/profesional_bloqueo"
  ],
  isAuthenticated,
  authorizeRoles("ADMIN", "SUPERADMIN")
);
app.use(
  "/turnos",
  isAuthenticated,
  authorizeRoles("ADMIN", "PROFESIONAL", "SUPERADMIN")
);

app.use("/clientes", clientesRoutes);
app.use("/profesionales", profesionalesRoutes);
app.use("/servicios", serviciosRoutes);
app.use("/profesionales", profesional_serviciosRoutes);
app.use("/agenda_slot", agenda_slotRoutes);
app.use("/profesional_horario", profesional_horariosRoutes);
app.use("/profesional_bloqueo", profesional_bloqueoRoutes);
app.use("/turnos", turnosRoutes);

// -------------------
// LOGOUT
// -------------------
app.get("/auth/logout", (req, res) => {
  // borrar cookie JWT
  res.clearCookie("token");
  res.redirect("/auth/login");
});

// -------------------
// RUTA PRINCIPAL
// -------------------
// Importar rutas

app.get("/", (req, res) => {
  res.redirect("/turnos");
});

//manerjar pagina no encontrada
app.use((req, res) => {
  res.status(404).render("error", {
    message: "Página no encontrada",
    error: {}
  });
});




// -------------------
// PUERTO
// -------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log("Servidor corriendo en puerto 3000");
});
