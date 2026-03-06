import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

/* =======================
   LISTADO
======================= */
export const index = async (req, res) => {
  try {
    const { page = 1, search = "", estado = "", empresa_id = "" } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir WHERE según el rol del usuario
    let where = {};

    // SUPERADMIN puede ver todos los servicios
    if (req.user.rol === "SUPERADMIN") {
      where = {
        AND: [
          search ? { nombre: { contains: search, mode: "insensitive" } } : {},
          estado ? { estado } : {},
          empresa_id ? { empresa_id: BigInt(empresa_id) } : {},
        ].filter(Boolean),
      };
    }
    // ADMIN/STAFF solo ve servicios de su empresa
    else if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      where = {
        AND: [
          { empresa_id: BigInt(req.user.empresa_id) }, // Convertir a BigInt
          search ? { nombre: { contains: search, mode: "insensitive" } } : {},
          estado ? { estado } : {},
        ].filter(Boolean),
      };
    }
    // PROFESIONAL ve servicios de su empresa que él ofrece
    else if (req.user.rol === "PROFESIONAL") {
      where = {
        AND: [
          { empresa_id: BigInt(req.user.empresa_id) }, // Convertir a BigInt
          {
            profesional_servicio: {
              some: { profesional_id: req.user.profesional_id },
            },
          },
          search ? { nombre: { contains: search, mode: "insensitive" } } : {},
          estado ? { estado } : {},
        ].filter(Boolean),
      };
    } else {
      return res.status(403).render("error", { error: "No tiene permisos" });
    }

    const [servicios, total, empresas] = await Promise.all([
      prisma.servicios.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: { nombre: "asc" },
        include: { empresas: true },
      }),
      prisma.servicios.count({ where }),
      // Solo SUPERADMIN necesita ver todas las empresas para filtrar
      req.user.rol === "SUPERADMIN"
        ? prisma.empresas.findMany({
            select: { empresa_id: true, nombre: true },
            where: { estado: "ACTIVO" },
          })
        : [],
    ]);

    res.render("servicios/index", {
      servicios,
      empresas,
      currentPage: Number(page),
      totalPages: Math.ceil(total / ITEMS_PER_PAGE),
      search,
      estado,
      empresa_id,
      userRol: req.user.rol,
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   FORM NUEVO
======================= */
export const createForm = async (req, res) => {
  try {
    // Determinar empresa según rol
    if (req.user.rol === "SUPERADMIN") {
      const empresas = await prisma.empresas.findMany({
        where: { estado: "ACTIVO" },
        select: { empresa_id: true, nombre: true },
      });
      return res.render("servicios/form", {
        servicio: null,
        errors: [],
        empresas,
        userRol: req.user.rol,
      });
    } else if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      const empresaData = await prisma.empresas.findUnique({
        where: { empresa_id: BigInt(req.user.empresa_id) }, // Convertir a BigInt
      });

      if (!empresaData) {
        return res
          .status(404)
          .render("error", { error: "Empresa no encontrada" });
      }

      return res.render("servicios/form", {
        servicio: { empresa_id: req.user.empresa_id },
        errors: [],
        empresa: empresaData,
        userRol: req.user.rol,
      });
    } else {
      return res
        .status(403)
        .render("error", { error: "No tiene permisos para crear servicios" });
    }
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   STORE
======================= */
export const store = async (req, res) => {
  try {
    const {
      nombre,
      descripcion,
      duracion_minutos,
      precio,
      estado,
      empresa_id,
    } = req.body;
    const errors = [];

    // Validar permisos y datos
    if (!nombre) errors.push("El nombre es obligatorio");
    if (!duracion_minutos || duracion_minutos <= 0)
      errors.push("La duración debe ser mayor a 0");
    if (precio == null || precio < 0)
      errors.push("El precio debe ser mayor o igual a 0");

    // Determinar empresa_id según rol
    let empresaId;
    if (req.user.rol === "SUPERADMIN") {
      if (!empresa_id) errors.push("Debe seleccionar una empresa");
      empresaId = BigInt(empresa_id);
    } else if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      empresaId = BigInt(req.user.empresa_id); // Convertir a BigInt
    } else {
      return res.status(403).render("error", { error: "No tiene permisos" });
    }

    // Verificar que la empresa exista y esté activa
    if (empresaId) {
      const empresa = await prisma.empresas.findUnique({
        where: { empresa_id: empresaId },
      });
      if (!empresa || empresa.estado !== "ACTIVO") {
        errors.push("Empresa no válida o inactiva");
      }
    }

    if (errors.length) {
      const data = { servicio: req.body, errors };
      if (req.user.rol === "SUPERADMIN") {
        data.empresas = await prisma.empresas.findMany({
          where: { estado: "ACTIVO" },
          select: { empresa_id: true, nombre: true },
        });
      }
      data.userRol = req.user.rol;
      return res.render("servicios/form", data);
    }

    await prisma.servicios.create({
      data: {
        nombre,
        descripcion,
        duracion_minutos: Number(duracion_minutos),
        precio: Number(precio),
        estado: estado || "ACTIVO",
        empresa_id: empresaId,
        creado_en: new Date().toISOString(),
      },
    });

    res.redirect("/servicios?success=created");
  } catch (error) {
    console.error("Error en store:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   FORM EDITAR
======================= */
export const editForm = async (req, res) => {
  try {
    const servicio_id = BigInt(req.params.id);
    const servicio = await prisma.servicios.findUnique({
      where: { servicio_id },
      include: { empresas: true },
    });

    if (!servicio) {
      return res
        .status(404)
        .render("error", { error: "Servicio no encontrado" });
    }

    // Verificar permisos - usar toString() para comparar BigInt
    if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      if (servicio.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res
          .status(403)
          .render("error", {
            error: "No puede editar servicios de otra empresa",
          });
      }
    } else if (req.user.rol === "PROFESIONAL") {
      // Verificar si el profesional ofrece este servicio
      const ofreceServicio = await prisma.profesional_servicio.findUnique({
        where: {
          profesional_id_servicio_id: {
            profesional_id: req.user.profesional_id,
            servicio_id: servicio_id,
          },
        },
      });
      if (!ofreceServicio) {
        return res
          .status(403)
          .render("error", { error: "No tiene acceso a este servicio" });
      }
    }
    // SUPERADMIN puede editar cualquier servicio

    let empresas = [];
    if (req.user.rol === "SUPERADMIN") {
      empresas = await prisma.empresas.findMany({
        where: { estado: "ACTIVO" },
        select: { empresa_id: true, nombre: true },
      });
    }

    res.render("servicios/form", {
      servicio,
      errors: [],
      empresas,
      userRol: req.user.rol,
      canEditEmpresa: req.user.rol === "SUPERADMIN",
    });
  } catch (error) {
    console.error("Error en editForm:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   UPDATE
======================= */
export const update = async (req, res) => {
  try {
    const servicio_id = BigInt(req.params.id);
    const {
      nombre,
      descripcion,
      duracion_minutos,
      precio,
      estado,
      empresa_id,
    } = req.body;
    const errors = [];

    // Obtener servicio actual para verificar permisos
    const servicioActual = await prisma.servicios.findUnique({
      where: { servicio_id },
      include: { empresas: true },
    });

    if (!servicioActual) {
      return res
        .status(404)
        .render("error", { error: "Servicio no encontrado" });
    }

    // Verificar permisos - usar toString() para comparar BigInt
    if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      if (
        servicioActual.empresa_id.toString() !== req.user.empresa_id.toString()
      ) {
        return res
          .status(403)
          .render("error", {
            error: "No puede editar servicios de otra empresa",
          });
      }
    } else if (req.user.rol === "PROFESIONAL") {
      return res
        .status(403)
        .render("error", { error: "No tiene permisos para editar servicios" });
    }

    // Validaciones
    if (!nombre) errors.push("El nombre es obligatorio");
    if (!duracion_minutos || duracion_minutos <= 0)
      errors.push("La duración debe ser mayor a 0");
    if (precio == null || precio < 0)
      errors.push("El precio debe ser mayor o igual a 0");

    // Determinar empresa_id según rol
    let empresaId = servicioActual.empresa_id;
    if (req.user.rol === "SUPERADMIN" && empresa_id) {
      empresaId = BigInt(empresa_id);
    }

    // Verificar turnos futuros afectados si la duración cambia
    // Verificar turnos futuros afectados si la duración cambia
    let advertencia = "";
    if (Number(duracion_minutos) !== Number(servicioActual.duracion_minutos)) {
      const turnosFuturosCount = await prisma.turno_servicio.count({
        where: {
          servicio_id,
          turnos: {
            // Cambiado de "turno" a "turnos"
            fecha: {
              gte: new Date().toISOString().split("T")[0],
            },
          },
        },
      });
      if (turnosFuturosCount > 0) {
        advertencia = `Advertencia: ${turnosFuturosCount} turnos futuros podrían verse afectados por el cambio de duración`;
      }
    }

    if (errors.length) {
      const data = { servicio: { ...req.body, servicio_id }, errors };
      if (advertencia) data.errors.push(advertencia);

      if (req.user.rol === "SUPERADMIN") {
        data.empresas = await prisma.empresas.findMany({
          where: { estado: "ACTIVO" },
          select: { empresa_id: true, nombre: true },
        });
        data.canEditEmpresa = true;
      }
      data.userRol = req.user.rol;
      return res.render("servicios/form", data);
    }

    await prisma.servicios.update({
      where: { servicio_id },
      data: {
        nombre,
        descripcion,
        duracion_minutos: Number(duracion_minutos),
        precio: Number(precio),
        estado: estado || "ACTIVO",
        empresa_id: empresaId,
      },
    });

    // Recargar datos actualizados
    const servicioActualizado = await prisma.servicios.findUnique({
      where: { servicio_id },
      include: { empresas: true },
    });

    let empresas = [];
    if (req.user.rol === "SUPERADMIN") {
      empresas = await prisma.empresas.findMany({
        where: { estado: "ACTIVO" },
        select: { empresa_id: true, nombre: true },
      });
    }

    res.render("servicios/form", {
      servicio: servicioActualizado,
      errors: advertencia ? [advertencia] : [],
      empresas,
      userRol: req.user.rol,
      canEditEmpresa: req.user.rol === "SUPERADMIN",
      success: true,
    });
  } catch (error) {
    console.error("Error en update:", error);
    res.status(500).render("error", { error });
  }
};
/* =======================
  SOFT DELETE
======================= */
export const destroy = async (req, res) => {
  try {
    const servicio_id = BigInt(req.params.id);

    // Verificar permisos - usar toString() para comparar BigInt
    if (req.user.rol === "ADMIN" || req.user.rol === "STAFF") {
      const servicio = await prisma.servicios.findUnique({
        where: { servicio_id },
        select: { empresa_id: true },
      });

      if (!servicio) {
        return res
          .status(404)
          .render("error", { error: "Servicio no encontrado" });
      }

      if (servicio.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res
          .status(403)
          .render("error", {
            error: "No puede eliminar servicios de otra empresa",
          });
      }
    } else if (req.user.rol === "PROFESIONAL") {
      return res
        .status(403)
        .render("error", {
          error: "No tiene permisos para eliminar servicios",
        });
    }

    // Verificar si hay turnos futuros asociados
    const turnosFuturos = await prisma.turno_servicio.count({
      where: {
        servicio_id,
        turnos: {
          // Cambiado de "turno" a "turnos"
          fecha: {
            gte: new Date().toISOString().split("T")[0],
          },
        },
      },
    });

    if (turnosFuturos > 0) {
      return res.status(400).render("error", {
        error: `No se puede desactivar el servicio porque tiene ${turnosFuturos} turnos futuros programados`,
      });
    }

    await prisma.servicios.update({
      where: { servicio_id },
      data: { estado: "INACTIVO" },
    });

    res.redirect("/servicios?success=deleted");
  } catch (error) {
    console.error("Error en destroy:", error);
    res.status(500).render("error", { error });
  }
};
