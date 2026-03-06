import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

/* =======================
   MIDDLEWARE DE FILTRADO POR EMPRESA
======================= */
const filterByEmpresa = (req) => {
  const { rol, empresa_id } = req.user;
  
  console.log("filterByEmpresa - User Role:", rol);
  console.log("filterByEmpresa - User Empresa ID:", empresa_id);
  // SUPERADMIN ve todo (sin filtro de empresa)
  if (rol === "SUPERADMIN") {
    return {};
  }
  
  // PROFESIONAL no debería acceder aquí
  if (rol === "PROFESIONAL") {
    throw new Error("Acceso no autorizado para profesionales");
  }
  
  // ADMIN y STAFF ven solo su empresa
  if (empresa_id) {
    return { empresa_id: BigInt(empresa_id) };
  }
  
  return {};
};

/* =======================
   LISTADO
======================= */
export const index = async (req, res) => {
  try {
    const { page = 1, search = "", especialidad = "", estado = "" } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir el filtro base según el rol
    let where = filterByEmpresa(req);

    // Aplicar filtros adicionales
    const filters = [];
    
    if (search) {
      filters.push({
        OR: [
          { nombre: { contains: search, mode: "insensitive" } },
          { apellido: { contains: search, mode: "insensitive" } },
        ],
      });
    }
    
    if (especialidad) {
      filters.push({ especialidad: { contains: especialidad, mode: "insensitive" } });
    }
    
    if (estado) {
      filters.push({ estado });
    }
    
    // Si hay filtros adicionales, agregarlos con AND
    if (filters.length > 0) {
      where = {
        ...where,
        AND: filters
      };
    }

    const [profesionales, total] = await Promise.all([
      prisma.profesionales.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: { creado_en: "desc" },
        include: {
          empresas: { 
            select: { 
              nombre: true,
              empresa_id: true 
            } 
          },
          _count: { select: { profesional_servicio: true } }
        },
      }),
      prisma.profesionales.count({ where }),
    ]);

    // Obtener nombre de empresa para ADMIN si no es SUPERADMIN
    let empresaNombre = '';
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      const empresa = await prisma.empresas.findUnique({
        where: { empresa_id: BigInt(req.user.empresa_id) },
        select: { nombre: true }
      });
      empresaNombre = empresa?.nombre || '';
    }

    // Calcular páginas
    const totalPages = Math.ceil(total / ITEMS_PER_PAGE);
    const currentPage = Math.min(Math.max(Number(page), 1), totalPages || 1);

    res.render("profesionales/index", {
      profesionales: profesionales.map(p => ({
        ...p,
        servicios_count: p._count.profesional_servicio,
        // Asegurar que empresa_id sea string para comparaciones en la vista
        empresa_id: p.empresa_id.toString()
      })),
      currentPage,
      totalPages,
      total, // ¡IMPORTANTE: Agregar esta línea!
      search,
      especialidad,
      estado,
      user: {
        ...req.user,
        // Convertir empresa_id a string si existe
        empresa_id: req.user.empresa_id ? req.user.empresa_id.toString() : null,
        empresa_nombre: empresaNombre
      },
      success: req.query.success
    });
  } catch (error) {
    console.error("Error en index profesionales:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   FORM NUEVO
======================= */
export const createForm = async (req, res) => {
  try {
    // SUPERADMIN puede elegir empresa, ADMIN usa la suya
    let serviciosWhere = {};
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      serviciosWhere.empresa_id = BigInt(req.user.empresa_id);
    }
    
    const servicios = await prisma.servicios.findMany({
      where: serviciosWhere,
      select: { servicio_id: true, nombre: true, precio: true }
    });

    // Para SUPERADMIN: mostrar empresas disponibles
    const empresas = req.user.rol === "SUPERADMIN" 
      ? await prisma.empresas.findMany({ 
          where: { estado: "ACTIVO" },
          select: { empresa_id: true, nombre: true }
        })
      : [];

    res.render("profesionales/form", { 
      profesional: null, 
      servicios, 
      empresas,
      selectedServicios: [], 
      errors: [],
      user: req.user 
    });
  } catch (error) {
    console.error("Error en createForm profesionales:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   STORE
======================= */
export const store = async (req, res) => {
  try {
    const { nombre, apellido, especialidad, estado, servicios: selectedServicios } = req.body;
    const errors = [];
    
    if (!nombre) errors.push("El nombre es obligatorio");
    if (!apellido) errors.push("El apellido es obligatorio");

    if (errors.length > 0) {
      let serviciosWhere = {};
      if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
        serviciosWhere.empresa_id = BigInt(req.user.empresa_id);
      }
      
      const servicios = await prisma.servicios.findMany({
        where: serviciosWhere,
        select: { servicio_id: true, nombre: true }
      });
      
      const empresas = req.user.rol === "SUPERADMIN" 
        ? await prisma.empresas.findMany({ 
            where: { estado: "ACTIVO" },
            select: { empresa_id: true, nombre: true }
          })
        : [];

      return res.render("profesionales/form", { 
        profesional: req.body, 
        servicios, 
        empresas,
        selectedServicios: selectedServicios || [], 
        errors,
        user: req.user
      });
    }

    // Determinar empresa asignada
    let empresa_id;
    if (req.user.rol === "SUPERADMIN") {
      if (!req.body.empresa_id) {
        errors.push("Debe seleccionar una empresa");
        const servicios = await prisma.servicios.findMany({
          select: { servicio_id: true, nombre: true }
        });
        const empresas = await prisma.empresas.findMany({ 
          where: { estado: "ACTIVO" },
          select: { empresa_id: true, nombre: true }
        });
        return res.render("profesionales/form", { 
          profesional: req.body, 
          servicios, 
          empresas,
          selectedServicios: selectedServicios || [], 
          errors,
          user: req.user
        });
      }
      empresa_id = BigInt(req.body.empresa_id);
    } else {
      if (!req.user.empresa_id) {
        throw new Error("Usuario ADMIN no tiene empresa asignada");
      }
      empresa_id = BigInt(req.user.empresa_id);
    }

    // Verificar que los servicios pertenezcan a la empresa
    if (selectedServicios?.length > 0) {
      const serviciosValidos = await prisma.servicios.findMany({
        where: {
          servicio_id: { in: selectedServicios.map(id => BigInt(id)) },
          empresa_id: empresa_id
        },
        select: { servicio_id: true }
      });
      
      if (serviciosValidos.length !== selectedServicios.length) {
        errors.push("Algunos servicios no pertenecen a la empresa seleccionada");
        const servicios = await prisma.servicios.findMany({
          where: { empresa_id },
          select: { servicio_id: true, nombre: true }
        });
        const empresas = req.user.rol === "SUPERADMIN" 
          ? await prisma.empresas.findMany({ 
              where: { estado: "ACTIVO" },
              select: { empresa_id: true, nombre: true }
            })
          : [];
        return res.render("profesionales/form", { 
          profesional: req.body, 
          servicios, 
          empresas,
          selectedServicios: selectedServicios || [], 
          errors,
          user: req.user
        });
      }
    }

    // Crear profesional
    const profesional = await prisma.profesionales.create({
      data: { 
        nombre, 
        apellido, 
        especialidad: especialidad || null, 
        estado: estado || "ACTIVO", 
        empresa_id,
        creado_en: new Date().toISOString()
      },
    });

    // Asignar servicios
    if (selectedServicios?.length > 0) {
      const serviciosData = selectedServicios.map(sid => ({
        profesional_id: profesional.profesional_id,
        servicio_id: BigInt(sid)
      }));
      
      await prisma.profesional_servicio.createMany({
        data: serviciosData,
        skipDuplicates: true
      });
    }

    res.redirect("/profesionales?success=created");
  } catch (error) {
    console.error("Error en store profesionales:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   SHOW / DETALLE
======================= */
export const show = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);
    
    // Construir where según rol
    let where = { profesional_id };
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      where.empresa_id = BigInt(req.user.empresa_id);
    }

    const profesional = await prisma.profesionales.findFirst({
      where,
      include: {
        empresas: { select: { nombre: true, empresa_id: true } }
      }
    });

    if (!profesional) {
      return res.status(404).render("error", { 
        error: "Profesional no encontrado o no tiene permisos para verlo" 
      });
    }

    // Verificar permisos de empresa (solo para admin/staff)
    if (req.user.rol !== "SUPERADMIN" && 
        req.user.empresa_id && 
        profesional.empresa_id !== BigInt(req.user.empresa_id)) {
      return res.status(403).render("error", { 
        error: "No tienes permisos para ver este profesional" 
      });
    }

    const [
      horarios,
      bloqueos,
      agendaSlots,
      turnosRecientes,
      servicios
    ] = await Promise.all([
      prisma.profesional_horario.findMany({ 
        where: { profesional_id },
        orderBy: [{ dia_semana: 'asc' }, { hora_inicio: 'asc' }]
      }),
      prisma.profesional_bloqueo.findMany({ 
        where: { profesional_id },
        orderBy: [{ fecha: 'desc' }, { hora_inicio: 'asc' }]
      }),
      prisma.agenda_slot.findMany({ 
        where: { profesional_id },
        take: 10,
        orderBy: [{ fecha: 'desc' }, { hora_inicio: 'asc' }]
      }),
      prisma.turnos.findMany({ 
        where: { profesional_id },
        take: 5,
        orderBy: { creado_en: 'desc' },
        include: {
          clientes: { select: { nombre: true, apellido: true } }
        }
      }),
      prisma.profesional_servicio.findMany({
        where: { profesional_id },
        include: {
          servicios: { select: { nombre: true, precio: true, duracion_minutos: true } }
        }
      })
    ]);

    res.render("profesionales/show", {
      profesional: {
        ...profesional,
        // Convertir a string para comparaciones en la vista
        empresa_id: profesional.empresa_id.toString()
      },
      horarios,
      bloqueos,
      agendaSlots,
      turnosRecientes,
      servicios: servicios.map(s => s.servicios),
      user: req.user
    });
  } catch (error) {
    console.error("Error en show profesional:", error);
    res.status(404).render("error", { error: error.message });
  }
};

/* =======================
   FORM EDITAR
======================= */
export const editForm = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);
    
    // Construir where según rol
    let where = { profesional_id };
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      where.empresa_id = BigInt(req.user.empresa_id);
    }

    const profesional = await prisma.profesionales.findFirst({
      where,
      include: {
        empresas: { select: { nombre: true, empresa_id: true } }
      }
    });

    if (!profesional) {
      return res.status(404).render("error", { 
        error: "Profesional no encontrado o no tiene permisos para editarlo" 
      });
    }

    // Verificar permisos de empresa
    if (req.user.rol !== "SUPERADMIN" && 
        req.user.empresa_id && 
        profesional.empresa_id !== BigInt(req.user.empresa_id)) {
      return res.status(403).render("error", { 
        error: "No tienes permisos para editar este profesional" 
      });
    }

    // Servicios disponibles (solo de la empresa del profesional)
    const servicios = await prisma.servicios.findMany({
      where: { empresa_id: profesional.empresa_id },
      select: { servicio_id: true, nombre: true }
    });

    const selectedServicios = await prisma.profesional_servicio.findMany({
      where: { profesional_id },
      select: { servicio_id: true }
    }).then(servs => servs.map(s => s.servicio_id.toString()));

    // Para SUPERADMIN: mostrar empresas disponibles
    const empresas = req.user.rol === "SUPERADMIN" 
      ? await prisma.empresas.findMany({ 
          where: { estado: "ACTIVO" },
          select: { empresa_id: true, nombre: true }
        })
      : [];

    res.render("profesionales/form", { 
      profesional: {
        ...profesional,
        // Convertir a string para el formulario
        empresa_id: profesional.empresa_id.toString()
      }, 
      servicios, 
      empresas,
      selectedServicios, 
      errors: [],
      user: req.user
    });
  } catch (error) {
    console.error("Error en editForm profesional:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   UPDATE
======================= */
export const update = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);
    const { nombre, apellido, especialidad, estado, servicios: selectedServicios } = req.body;
    const errors = [];
    
    if (!nombre) errors.push("El nombre es obligatorio");
    if (!apellido) errors.push("El apellido es obligatorio");

    // Buscar profesional primero para verificar permisos
    let profesionalWhere = { profesional_id };
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      profesionalWhere.empresa_id = BigInt(req.user.empresa_id);
    }
    
    const profesional = await prisma.profesionales.findFirst({ 
      where: profesionalWhere 
    });
    
    if (!profesional) {
      return res.status(404).render("error", { 
        error: "Profesional no encontrado" 
      });
    }

    if (errors.length > 0) {
      const servicios = await prisma.servicios.findMany({
        where: { empresa_id: profesional.empresa_id },
        select: { servicio_id: true, nombre: true }
      });
      
      const empresas = req.user.rol === "SUPERADMIN" 
        ? await prisma.empresas.findMany({ 
            where: { estado: "ACTIVO" },
            select: { empresa_id: true, nombre: true }
          })
        : [];

      return res.render("profesionales/form", { 
        profesional: { ...req.body, profesional_id }, 
        servicios, 
        empresas,
        selectedServicios: selectedServicios || [], 
        errors,
        user: req.user
      });
    }

    // Determinar empresa (solo SUPERADMIN puede cambiar)
    let empresa_id = profesional.empresa_id;
    if (req.user.rol === "SUPERADMIN" && req.body.empresa_id) {
      empresa_id = BigInt(req.body.empresa_id);
    }

    // Verificar que los servicios pertenezcan a la nueva empresa
    if (selectedServicios?.length > 0) {
      const serviciosValidos = await prisma.servicios.findMany({
        where: {
          servicio_id: { in: selectedServicios.map(id => BigInt(id)) },
          empresa_id: empresa_id
        },
        select: { servicio_id: true }
      });
      
      if (serviciosValidos.length !== selectedServicios.length) {
        errors.push("Algunos servicios no pertenecen a la empresa seleccionada");
        const servicios = await prisma.servicios.findMany({
          where: { empresa_id },
          select: { servicio_id: true, nombre: true }
        });
        const empresas = req.user.rol === "SUPERADMIN" 
          ? await prisma.empresas.findMany({ 
              where: { estado: "ACTIVO" },
              select: { empresa_id: true, nombre: true }
            })
          : [];
        return res.render("profesionales/form", { 
          profesional: { ...req.body, profesional_id }, 
          servicios, 
          empresas,
          selectedServicios: selectedServicios || [], 
          errors,
          user: req.user
        });
      }
    }

    // Actualizar en transacción
    await prisma.$transaction(async (tx) => {
      // Actualizar profesional
      await tx.profesionales.update({
        where: { profesional_id },
        data: { 
          nombre, 
          apellido, 
          especialidad: especialidad || null, 
          estado: estado || "ACTIVO", 
          empresa_id 
        },
      });

      // Actualizar servicios
      await tx.profesional_servicio.deleteMany({ where: { profesional_id } });
      
      if (selectedServicios?.length > 0) {
        const serviciosData = selectedServicios.map(sid => ({
          profesional_id,
          servicio_id: BigInt(sid)
        }));
        
        await tx.profesional_servicio.createMany({
          data: serviciosData,
          skipDuplicates: true
        });
      }
    });

    res.redirect("/profesionales?success=updated");
  } catch (error) {
    console.error("Error en update profesional:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   SOFT DELETE
======================= */
export const destroy = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);
    
    // Construir where según rol
    let where = { profesional_id };
    if (req.user.rol !== "SUPERADMIN" && req.user.empresa_id) {
      where.empresa_id = BigInt(req.user.empresa_id);
    }

    const profesional = await prisma.profesionales.findFirst({ where });
    if (!profesional) {
      return res.status(404).render("error", { 
        error: "Profesional no encontrado" 
      });
    }

    await prisma.profesionales.update({
      where: { profesional_id },
      data: { estado: "INACTIVO" },
    });

    res.redirect("/profesionales?success=deleted");
  } catch (error) {
    console.error("Error en destroy profesional:", error);
    res.status(500).render("error", { error: error.message });
  }
};

/* =======================
   MIDDLEWARE DE AUTORIZACIÓN
======================= */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).redirect('/login');
    }
    
    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).render("error", { 
        error: "Acceso denegado. No tienes permisos suficientes." 
      });
    }
    
    next();
  };
};