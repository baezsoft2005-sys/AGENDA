import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

/* =======================
   INDEX / LISTADO
======================= */
export const index = async (req, res) => {
  try {
    const { page = 1, profesional_id, fecha_inicio, fecha_fin, disponible } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir filtros base según rol
    let baseWhere = {};
    
    if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      baseWhere = {
        profesionales: {
          empresa_id: BigInt(req.user.empresa_id)
        }
      };
    } else if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id) {
        return res.status(400).render("error", { error: "Profesional no asignado" });
      }
      baseWhere = { profesional_id: BigInt(req.user.profesional_id) };
    }

    // Añadir filtros adicionales
    const where = {
      AND: [
        baseWhere,
        profesional_id ? { profesional_id: BigInt(profesional_id) } : undefined,
        fecha_inicio && fecha_fin ? { fecha: { gte: fecha_inicio, lte: fecha_fin } } : undefined,
        disponible !== undefined ? { disponible: disponible === "true" } : undefined,
      ].filter(Boolean),
    };

    const [slots, total, profesionales] = await Promise.all([
      prisma.agenda_slot.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: [{ fecha: "asc" }, { hora_inicio: "asc" }],
        select: {
          slot_id: true,
          profesional_id: true,
          fecha: true,
          hora_inicio: true,
          hora_fin: true,
          disponible: true,
          profesionales: {
            select: { nombre: true, apellido: true, empresas: { select: { nombre: true } } },
          },
        },
      }),
      prisma.agenda_slot.count({ where }),
      // Obtener profesionales según permisos
      (async () => {
        if (req.user.rol === 'SUPERADMIN') {
          return prisma.profesionales.findMany({
            select: { 
              profesional_id: true, 
              nombre: true, 
              apellido: true,
              empresas: { select: { nombre: true } }
            },
            orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
          });
        } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
          return prisma.profesionales.findMany({
            where: { empresa_id: BigInt(req.user.empresa_id) },
            select: { profesional_id: true, nombre: true, apellido: true },
            orderBy: { apellido: 'asc' }
          });
        } else if (req.user.rol === 'PROFESIONAL') {
          return prisma.profesionales.findMany({
            where: { profesional_id: BigInt(req.user.profesional_id) },
            select: { profesional_id: true, nombre: true, apellido: true }
          });
        }
        return [];
      })()
    ]);

    res.render("agenda_slot/index", {
      slots,
      profesionales,
      currentPage: Number(page),
      totalPages: Math.ceil(total / ITEMS_PER_PAGE),
      filters: { profesional_id, fecha_inicio, fecha_fin, disponible },
      userRol: req.user.rol,
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   CREATE FORM
======================= */
export const createForm = async (req, res) => {
  let profesionales = [];
  
  if (req.user.rol === 'SUPERADMIN') {
    profesionales = await prisma.profesionales.findMany({
      select: { 
        profesional_id: true, 
        nombre: true, 
        apellido: true,
        empresas: { select: { nombre: true } }
      },
      orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
    });
  } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
    profesionales = await prisma.profesionales.findMany({
      where: { empresa_id: BigInt(req.user.empresa_id) },
      select: { profesional_id: true, nombre: true, apellido: true },
      orderBy: { apellido: 'asc' }
    });
  } else if (req.user.rol === 'PROFESIONAL') {
    profesionales = await prisma.profesionales.findMany({
      where: { profesional_id: BigInt(req.user.profesional_id) },
      select: { profesional_id: true, nombre: true, apellido: true }
    });
  } else {
    return res.status(403).render("error", { error: "Sin permisos" });
  }

  res.render("agenda_slot/form", { 
    slot: null, 
    profesionales, 
    errors: [],
    isProfesional: req.user.rol === 'PROFESIONAL'
  });
};

/* =======================
   STORE
======================= */
export const store = async (req, res) => {
  try {
    const { profesional_id, fecha, hora_inicio, hora_fin } = req.body;
    const errors = [];

    // Validar permisos
    if (req.user.rol === 'PROFESIONAL' && BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
      errors.push("Solo puede crear slots para sí mismo");
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      const profesional = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true }
      });
      if (!profesional || BigInt(profesional.empresa_id) !== BigInt(req.user.empresa_id)) {
        errors.push("Profesional no pertenece a su empresa");
      }
    }

    if (!profesional_id) errors.push("Seleccione un profesional");
    if (!fecha || !hora_inicio || !hora_fin) errors.push("Fecha y horas obligatorias");
    if (hora_inicio >= hora_fin) errors.push("Hora inicio debe ser menor a hora fin");

    if (errors.length === 0) {
      const overlapping = await prisma.agenda_slot.findFirst({
        where: {
          profesional_id: BigInt(profesional_id),
          fecha,
          AND: [
            { hora_inicio: { lt: hora_fin } },
            { hora_fin: { gt: hora_inicio } },
          ],
        },
      });

      if (overlapping) errors.push("Slot se solapa con otro existente");
    }

    if (errors.length > 0) {
      const profesionales = await prisma.profesionales.findMany({
        select: { profesional_id: true, nombre: true, apellido: true },
      });

      return res.render("agenda_slot/form", {
        slot: req.body,
        profesionales,
        errors,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    await prisma.agenda_slot.create({
      data: {
        profesional_id: BigInt(profesional_id),
        fecha,
        hora_inicio,
        hora_fin,
        disponible: true,
      },
    });

    res.redirect("/agenda_slot?success=created");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   EDIT FORM
======================= */
export const editForm = async (req, res) => {
  try {
    const slot_id = BigInt(req.params.id);
    const slot = await prisma.agenda_slot.findUnique({
      where: { slot_id },
      include: { profesionales: { include: { empresas: true } } }
    });

    if (!slot) return res.status(404).render("error", { error: "Slot no encontrado" });

    // Verificar permisos
    if (req.user.rol === 'PROFESIONAL' && slot.profesional_id !== BigInt(req.user.profesional_id)) {
      return res.status(403).render("error", { error: "Solo puede editar sus slots" });
    } else if ((req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') && 
               BigInt(slot.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
      return res.status(403).render("error", { error: "Slot no pertenece a su empresa" });
    }

    let profesionales = [];
    if (req.user.rol === 'SUPERADMIN') {
      profesionales = await prisma.profesionales.findMany({
        select: { 
          profesional_id: true, 
          nombre: true, 
          apellido: true,
          empresas: { select: { nombre: true } }
        },
        orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
      });
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      profesionales = await prisma.profesionales.findMany({
        where: { empresa_id: BigInt(req.user.empresa_id) },
        select: { profesional_id: true, nombre: true, apellido: true },
        orderBy: { apellido: 'asc' }
      });
    } else if (req.user.rol === 'PROFESIONAL') {
      profesionales = await prisma.profesionales.findMany({
        where: { profesional_id: BigInt(req.user.profesional_id) },
        select: { profesional_id: true, nombre: true, apellido: true }
      });
    }

    res.render("agenda_slot/form", { 
      slot, 
      profesionales, 
      errors: [],
      isProfesional: req.user.rol === 'PROFESIONAL'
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
    const slot_id = BigInt(req.params.id);
    const { profesional_id, fecha, hora_inicio, hora_fin, disponible } = req.body;
    const errors = [];

    // Verificar existencia y permisos
    const slotExistente = await prisma.agenda_slot.findUnique({
      where: { slot_id },
      include: { profesionales: { include: { empresas: true } } }
    });

    if (!slotExistente) {
      return res.status(404).render("error", { error: "Slot no encontrado" });
    }

    if (req.user.rol === 'PROFESIONAL' && slotExistente.profesional_id !== BigInt(req.user.profesional_id)) {
      errors.push("Solo puede editar sus slots");
    } else if ((req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') && 
               BigInt(slotExistente.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
      errors.push("Slot no pertenece a su empresa");
    }

    // Si cambia el profesional, validar nuevo profesional
    if (BigInt(profesional_id) !== slotExistente.profesional_id) {
      if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
        const nuevoProf = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        if (!nuevoProf || BigInt(nuevoProf.empresa_id) !== BigInt(req.user.empresa_id)) {
          errors.push("No puede asignar a profesional de otra empresa");
        }
      } else if (req.user.rol === 'PROFESIONAL') {
        errors.push("No puede cambiar el profesional asignado");
      }
    }

    if (!profesional_id) errors.push("Seleccione un profesional");
    if (!fecha || !hora_inicio || !hora_fin) errors.push("Fecha y horas obligatorias");
    if (hora_inicio >= hora_fin) errors.push("Hora inicio debe ser menor a hora fin");

    if (errors.length === 0) {
      const overlapping = await prisma.agenda_slot.findFirst({
        where: {
          slot_id: { not: slot_id },
          profesional_id: BigInt(profesional_id),
          fecha,
          AND: [
            { hora_inicio: { lt: hora_fin } },
            { hora_fin: { gt: hora_inicio } },
          ],
        },
      });

      if (overlapping) errors.push("Slot se solapa con otro existente");
    }

    if (errors.length > 0) {
      const profesionales = await prisma.profesionales.findMany({
        select: { profesional_id: true, nombre: true, apellido: true },
      });

      return res.render("agenda_slot/form", {
        slot: { ...req.body, slot_id },
        profesionales,
        errors,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    await prisma.agenda_slot.update({
      where: { slot_id },
      data: {
        profesional_id: BigInt(profesional_id),
        fecha,
        hora_inicio,
        hora_fin,
        disponible: disponible === "true" || disponible === true,
      },
    });

    res.redirect("/agenda_slot?success=updated");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   DELETE
======================= */
export const destroy = async (req, res) => {
  try {
    const slot_id = BigInt(req.params.id);

    // Verificar existencia y permisos
    const slot = await prisma.agenda_slot.findUnique({
      where: { slot_id },
      include: { profesionales: { include: { empresas: true } } }
    });

    if (!slot) {
      return res.status(404).render("error", { error: "Slot no encontrado" });
    }

    if (req.user.rol === 'PROFESIONAL' && slot.profesional_id !== BigInt(req.user.profesional_id)) {
      return res.status(403).render("error", { error: "Solo puede eliminar sus slots" });
    }

    if ((req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') && 
        BigInt(slot.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
      return res.status(403).render("error", { error: "Slot no pertenece a su empresa" });
    }

    await prisma.agenda_slot.delete({
      where: { slot_id },
    });

    res.redirect("/agenda_slot?success=deleted");
  } catch (error) {
    res.status(500).render("error", { error });
  }
};