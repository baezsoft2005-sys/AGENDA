import { PrismaClient } from "@prisma/client";
import { hashPassword, comparePassword } from "../utils/password.js";
import { generateToken } from "../utils/jwt.js";

const prisma = new PrismaClient();

// =======================
// LOGIN
// =======================
export const loginPage = (req, res) => {
  res.render("auth/login",{
    currentPage: "login"
  });
};

export const loginPost = async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await prisma.usuarios.findUnique({ 
      where: { username } 
    });

    if (!user || user.estado !== "ACTIVO") {
      return res.render("auth/login", { 
        error: "Usuario o contraseña incorrectos" 
      });
    }

    const valid = await comparePassword(password, user.password_hash);
    if (!valid) {
      return res.render("auth/login", { 
        error: "Usuario o contraseña incorrectos" 
      });
    }

    const token = generateToken({
      usuario_id: user.usuario_id.toString(),
      username: user.username,
      rol: user.rol,
      empresa_id: user.rol === "SUPERADMIN" ? null : user.empresa_id.toString(),
      profesional_id: user.profesional_id ? user.profesional_id.toString() : null,
    });

    res.cookie("token", token, { httpOnly: true, maxAge: 3600000 });
    res.redirect("/turnos");

  } catch (err) {
    res.render("auth/login", { error: "Error interno" });
  }
};

// =======================
// REGISTER
// =======================
export const registerPage = async (req, res) => {
  try {
    // Solo ADMIN y SUPERADMIN pueden crear usuarios
    if (!["ADMIN", "SUPERADMIN"].includes(req.user.rol)) {
      return res.status(403).render("error", { 
        error: "No tienes permisos para crear usuarios" 
      });
    }

    let empresas = [];
    let profesionales = [];

    if (req.user.rol === "SUPERADMIN") {
      empresas = await prisma.empresas.findMany({
        where: { estado: "ACTIVO" },
        select: { empresa_id: true, nombre: true }
      });
    }

    if (req.user.rol === "ADMIN") {
      profesionales = await prisma.profesionales.findMany({
        where: { 
          empresa_id: req.user.empresa_id,
          estado: "ACTIVO" 
        },
        select: { profesional_id: true, nombre: true, apellido: true }
      });
    } else if (req.user.rol === "SUPERADMIN") {
      profesionales = await prisma.profesionales.findMany({
        where: { estado: "ACTIVO" },
        select: { 
          profesional_id: true, 
          nombre: true, 
          apellido: true,
          empresas: {
            select: { nombre: true }
          }
        }
      });
    }

    res.render("auth/register", { empresas, profesionales });

  } catch (err) {
    res.status(500).render("error", { error: "Error interno" });
  }
};

export const registerPost = async (req, res) => {
  try {
    // Solo ADMIN y SUPERADMIN pueden crear usuarios
    if (!["ADMIN", "SUPERADMIN"].includes(req.user.rol)) {
      return res.render("auth/register", { 
        error: "No tienes permisos para crear usuarios" 
      });
    }

    const { username, password, rol, profesional_id, empresa_id } = req.body;

    // Validaciones básicas
    if (!username || !password || !rol) {
      return res.render("auth/register", { 
        error: "Todos los campos son obligatorios" 
      });
    }

    // Validar username único
    const exists = await prisma.usuarios.findUnique({ 
      where: { username } 
    });
    
    if (exists) {
      return res.render("auth/register", { 
        error: "El usuario ya existe" 
      });
    }

    // Determinar empresa_id
    let assignedEmpresaId;
    if (req.user.rol === "SUPERADMIN") {
      if (!empresa_id) {
        return res.render("auth/register", { 
          error: "Debes seleccionar una empresa" 
        });
      }
      assignedEmpresaId = BigInt(empresa_id);
    } else {
      // ADMIN normal solo puede crear usuarios en su empresa
      assignedEmpresaId = req.user.empresa_id;
    }

    // Validar y asignar profesional_id
    let assignedProfesionalId = null;
    if (profesional_id) {
      const profesional = await prisma.profesionales.findFirst({
        where: {
          profesional_id: BigInt(profesional_id),
          empresa_id: assignedEmpresaId,
        },
      });
      
      if (!profesional) {
        return res.render("auth/register", { 
          error: "Profesional inválido para esta empresa" 
        });
      }
      assignedProfesionalId = BigInt(profesional_id);
    }

    // Validar que el rol sea válido según el usuario que crea
    if (req.user.rol === "ADMIN" && rol === "SUPERADMIN") {
      return res.render("auth/register", { 
        error: "No puedes crear usuarios SUPERADMIN" 
      });
    }

    // Crear usuario
    const password_hash = await hashPassword(password);
    
    await prisma.usuarios.create({
      data: {
        username,
        password_hash,
        rol,
        estado: "ACTIVO",
        empresa_id: assignedEmpresaId,
        profesional_id: assignedProfesionalId,
        creado_en: new Date().toISOString(),
      },
    });

    res.redirect("/usuarios");

  } catch (err) {
    res.render("auth/register", { error: "Error interno" });
  }
};

// =======================
// LOGOUT
// =======================
export const logout = (req, res) => {
  res.clearCookie("token");
  res.redirect("/login");
};

// =======================
// MIDDLEWARE DE AUTENTICACIÓN
// =======================
export const requireAuth = async (req, res, next) => {
  const token = req.cookies.token;
  
  if (!token) {
    return res.redirect("/login");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.redirect("/login");
  }
};

// =======================
// MIDDLEWARE DE PERMISOS
// =======================
export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      return res.status(403).render("error", { 
        error: "No tienes permisos para acceder a esta página" 
      });
    }
    next();
  };
};

// =======================
// VERIFICAR EMPRESA (para ADMIN/STAFF)
// =======================
export const verifyEmpresa = async (req, res, next) => {
  if (req.user.rol === "SUPERADMIN") {
    return next(); // SUPERADMIN no necesita verificación
  }

  // Si el usuario no es SUPERADMIN, debe tener empresa_id
  if (!req.user.empresa_id) {
    return res.status(403).render("error", { 
      error: "Usuario no tiene empresa asignada" 
    });
  }

  next();
};