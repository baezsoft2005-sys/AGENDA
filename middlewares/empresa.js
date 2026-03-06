export const requireEmpresa = (req, res, next) => {
  // SUPERADMIN puede acceder a todo
  if (req.user.rol === "SUPERADMIN") return next();

  if (!req.user.empresa_id) {
    return res.status(403).send("No se encontró empresa asignada para este usuario");
  }

  next();
};
// middleware/empresa.js
export const filterByEmpresa = (where = {}, req) => {
  const { rol, empresa_id } = req.user;
  
  // SUPERADMIN ve todo (sin filtro de empresa)
  if (rol === "SUPERADMIN") {
    return where;
  }
  
  // PROFESIONAL no debería acceder aquí, pero por si acaso
  if (rol === "PROFESIONAL") {
    throw new Error("Acceso no autorizado para profesionales");
  }
  
  // ADMIN y STAFF ven solo su empresa
  if (empresa_id) {
    return {
      ...where,
      empresa_id: BigInt(empresa_id)
    };
  }
  
  return where;
};

// Middleware de autorización para rutas
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).render("error", { 
        error: "Acceso denegado. No tienes permisos suficientes." 
      });
    }
    next();
  };
};