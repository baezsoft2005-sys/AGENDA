import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const ITEMS_PER_PAGE = 10;

/* =======================
   LISTADO
======================= */
export const index = async (req, res) => {
  try {
    const { page = 1, search = "", estado = "" } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir WHERE según el rol del usuario
    let baseWhere = {};
    
    if (req.user.rol === 'SUPERADMIN') {
      // SUPERADMIN ve todos los clientes
    } else if (req.user.rol === 'ADMIN') {
      // ADMIN solo ve clientes de su empresa
      baseWhere.empresa_id = BigInt(req.user.empresa_id);
    } else if (req.user.rol === 'PROFESIONAL') {
      // PROFESIONAL no puede ver el listado de clientes
      return res.status(403).render("error", { 
        error: "No tiene permisos para acceder a esta sección. Los profesionales solo pueden ver clientes a través de sus turnos." 
      });
    }

    const where = {
      AND: [
        baseWhere,
        estado ? { estado } : {},
        search ? {
          OR: [
            { nombre: { contains: search, mode: "insensitive" } },
            { apellido: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { telefono: { contains: search } },
          ],
        } : {},
      ].filter(Boolean),
    };

    const [clientes, total] = await Promise.all([
      prisma.clientes.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: { creado_en: "desc" },
        select: {
          cliente_id: true,
          nombre: true,
          apellido: true,
          telefono: true,
          email: true,
          estado: true,
          creado_en: true,
          empresas: {
            select: { nombre: true }
          }
        },
      }),
      prisma.clientes.count({ where }),
    ]);

    res.render("clientes/index", {
      clientes,
      currentPage: Number(page),
      totalPages: Math.ceil(total / ITEMS_PER_PAGE),
      search,
      estado,
      userRol: req.user.rol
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
    // Validar que solo ADMIN y SUPERADMIN puedan crear clientes
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para crear clientes" 
      });
    }

    // Si el usuario no es SUPERADMIN, se asigna automáticamente su empresa
    const clienteData = req.user.rol === 'SUPERADMIN' 
      ? null 
      : { empresa_id: req.user.empresa_id };

    res.render("clientes/form", { 
      cliente: clienteData, 
      errors: [],
      userRol: req.user.rol 
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   STORE
======================= */
export const store = async (req, res) => {
  try {
    // Validar que solo ADMIN y SUPERADMIN puedan crear clientes
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para crear clientes" 
      });
    }

    const { nombre, apellido, telefono, email, observaciones, estado } = req.body;
    const errors = [];

    // Validaciones básicas
    if (!nombre) errors.push("El nombre es obligatorio");
    if (!apellido) errors.push("El apellido es obligatorio");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.push("Email inválido");

    if (errors.length) {
      return res.render("clientes/form", { 
        cliente: req.body, 
        errors,
        userRol: req.user.rol 
      });
    }

    // Preparar datos del cliente
    const clienteData = {
      nombre,
      apellido,
      telefono: telefono || null,
      email: email || null,
      observaciones: observaciones || null,
      estado: estado || "ACTIVO",
      creado_en: new Date().toISOString(),
    };

    // Asignar empresa según rol
    if (req.user.rol === 'ADMIN') {
      clienteData.empresa_id = BigInt(req.user.empresa_id);
    } else if (req.user.rol === 'SUPERADMIN' && req.body.empresa_id) {
      clienteData.empresa_id = BigInt(req.body.empresa_id);
    }

    // Verificar si el cliente ya existe (mismo teléfono/email en la misma empresa)
    if (clienteData.empresa_id) {
      const existingCliente = await prisma.clientes.findFirst({
        where: {
          empresa_id: clienteData.empresa_id,
          OR: [
            { telefono: clienteData.telefono },
            { email: clienteData.email }
          ].filter(Boolean)
        }
      });

      if (existingCliente) {
        return res.render("clientes/form", {
          cliente: req.body,
          errors: ["Ya existe un cliente con este teléfono o email en esta empresa"],
          userRol: req.user.rol
        });
      }
    }

    await prisma.clientes.create({
      data: clienteData
    });

    res.redirect("/clientes?success=created");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   SHOW / DETALLE
======================= *//* =======================
   SHOW / DETALLE
======================= */
export const show = async (req, res) => {
  try {
    const cliente_id = BigInt(req.params.id);

    // Verificar permisos - solo ADMIN y SUPERADMIN pueden ver detalles
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para ver detalles de clientes" 
      });
    }

    const cliente = await prisma.clientes.findUnique({
      where: { cliente_id },
      include: { empresas: true }
    });

    if (!cliente) {
      return res.status(404).render("error", { error: "Cliente no encontrado" });
    }

    // Verificar que el ADMIN tenga acceso a este cliente
    if (req.user.rol === 'ADMIN') {
      if (cliente.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res.status(403).render("error", { 
          error: "No tiene permiso para ver este cliente" 
        });
      }
    }

    const turnos = await prisma.turnos.findMany({
      where: { cliente_id },
      orderBy: { fecha: "desc" },
      take: 10,
      include: {
        profesionales: {
          select: { nombre: true, apellido: true }
        },
        turno_servicio: {
          include: {
            servicios: {
              select: { nombre: true }
            }
          }
        }
      }
    });

    // Formatear los turnos para la vista
    const turnosFormateados = turnos.map(turno => ({
      turno_id: turno.turno_id,
      fecha: turno.fecha,
      hora_inicio: turno.hora_inicio,
      estado: turno.estado,
      profesional: turno.profesionales ? {
        nombre: turno.profesionales.nombre,
        apellido: turno.profesionales.apellido
      } : null,
      servicios: turno.turno_servicio?.map(ts => ts.servicios?.nombre).filter(Boolean) || []
    }));

    res.render("clientes/show", { 
      cliente, 
      turnos: turnosFormateados,
      userRol: req.user.rol 
    });
  } catch (error) {
    console.error("Error en show:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   FORM EDITAR
======================= */
export const editForm = async (req, res) => {
  try {
    // Validar que solo ADMIN y SUPERADMIN puedan editar
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para editar clientes" 
      });
    }

    const cliente_id = BigInt(req.params.id);
    const cliente = await prisma.clientes.findUnique({
      where: { cliente_id },
      include: { empresas: true }
    });

    if (!cliente) {
      return res.status(404).render("error", { error: "Cliente no encontrado" });
    }

    // Verificar permisos
    if (req.user.rol === 'ADMIN') {
      if (cliente.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res.status(403).render("error", { 
          error: "No tiene permiso para editar este cliente" 
        });
      }
    }

    // Obtener empresas para SUPERADMIN
    let empresas = [];
    if (req.user.rol === 'SUPERADMIN') {
      empresas = await prisma.empresas.findMany({
        where: { estado: "ACTIVO" },
        select: { empresa_id: true, nombre: true }
      });
    }

    res.render("clientes/form", { 
      cliente, 
      empresas,
      errors: [],
      userRol: req.user.rol 
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   UPDATE
======================= */
export const update = async (req, res) => {
  try {
    // Validar que solo ADMIN y SUPERADMIN puedan actualizar
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para editar clientes" 
      });
    }

    const cliente_id = BigInt(req.params.id);
    const { nombre, apellido, telefono, email, observaciones, estado, empresa_id } = req.body;

    // Verificar permisos primero
    const clienteExistente = await prisma.clientes.findUnique({
      where: { cliente_id },
      select: { empresa_id: true }
    });

    if (!clienteExistente) {
      return res.status(404).render("error", { error: "Cliente no encontrado" });
    }

    if (req.user.rol === 'ADMIN') {
      if (clienteExistente.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res.status(403).render("error", { 
          error: "No tiene permiso para editar este cliente" 
        });
      }
    }

    // Preparar datos de actualización
    const updateData = {
      nombre,
      apellido,
      telefono: telefono || null,
      email: email || null,
      observaciones: observaciones || null,
      estado: estado || "ACTIVO",
      actualizado_en: new Date().toISOString(),
    };

    // Solo SUPERADMIN puede cambiar la empresa
    if (req.user.rol === 'SUPERADMIN' && empresa_id) {
      updateData.empresa_id = BigInt(empresa_id);
    }

    await prisma.clientes.update({
      where: { cliente_id },
      data: updateData
    });

    res.redirect("/clientes?success=updated");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   SOFT DELETE
======================= */
export const destroy = async (req, res) => {
  try {
    // Validar que solo ADMIN y SUPERADMIN puedan eliminar
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para eliminar clientes" 
      });
    }

    const cliente_id = BigInt(req.params.id);

    // Verificar permisos
    const cliente = await prisma.clientes.findUnique({
      where: { cliente_id },
      select: { empresa_id: true, estado: true }
    });

    if (!cliente) {
      return res.status(404).render("error", { error: "Cliente no encontrado" });
    }

    if (req.user.rol === 'ADMIN') {
      if (cliente.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res.status(403).render("error", { 
          error: "No tiene permiso para eliminar este cliente" 
        });
      }
    }

    await prisma.clientes.update({
      where: { cliente_id },
      data: { 
        estado: "INACTIVO",
        actualizado_en: new Date().toISOString()
      },
    });

    res.redirect("/clientes?success=deleted");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   ACTIVAR CLIENTE
======================= */
export const activate = async (req, res) => {
  try {
    // Validar que solo ADMIN y SUPERADMIN puedan activar
    if (req.user.rol === 'PROFESIONAL') {
      return res.status(403).render("error", { 
        error: "No tiene permisos para activar clientes" 
      });
    }

    const cliente_id = BigInt(req.params.id);

    // Verificar permisos
    const cliente = await prisma.clientes.findUnique({
      where: { cliente_id },
      select: { empresa_id: true }
    });

    if (!cliente) {
      return res.status(404).render("error", { error: "Cliente no encontrado" });
    }

    if (req.user.rol === 'ADMIN') {
      if (cliente.empresa_id.toString() !== req.user.empresa_id.toString()) {
        return res.status(403).render("error", { 
          error: "No tiene permiso para activar este cliente" 
        });
      }
    }

    await prisma.clientes.update({
      where: { cliente_id },
      data: { 
        estado: "ACTIVO",
        actualizado_en: new Date().toISOString()
      },
    });

    res.redirect("/clientes?success=activated");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};