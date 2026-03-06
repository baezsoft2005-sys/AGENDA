import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

// Helper para filtrar por empresa según rol
const buildEmpresaWhere = (user) => {
  if (user.rol === "SUPERADMIN") return {};
  return { empresa_id: BigInt(user.empresa_id) }; // Convertir a BigInt
};

// Helper para filtrar por profesional según rol
const buildProfesionalWhere = (user) => {
  if (user.rol === "PROFESIONAL")
    return { profesional_id: BigInt(user.profesional_id) }; // Convertir a BigInt
  return {};
};

// Helper para verificar si un turno está próximo (menos de 1 hora)
const isTurnoProximo = (fechaStr, horaInicioStr) => {
  try {
    const currentTime = new Date();
    const [year, month, day] = fechaStr.split("-").map(Number);
    const [hours, minutes] = horaInicioStr.split(":").map(Number);
    const turnoDateTime = new Date(year, month - 1, day, hours, minutes, 0);
    const diffMinutes =
      (turnoDateTime.getTime() - currentTime.getTime()) / (1000 * 60);
    return diffMinutes <= 60 && diffMinutes > 0;
  } catch {
    return false;
  }
};

// Helper para verificar si un turno ya pasó
const isTurnoPasado = (fechaStr, horaInicioStr) => {
  try {
    const currentTime = new Date();
    const [year, month, day] = fechaStr.split("-").map(Number);
    const [hours, minutes] = horaInicioStr.split(":").map(Number);
    const turnoDateTime = new Date(year, month - 1, day, hours, minutes, 0);
    return turnoDateTime.getTime() < currentTime.getTime();
  } catch {
    return false;
  }
};

/* ========================
   LISTADO TURNOS
======================== */
export const index = async (req, res) => {
  try {
    const { fecha, search } = req.query;

    // Determinar fecha a mostrar
    let fechaMostrar;

    if (fecha) {
      const [year, month, day] = fecha.split("-");
      fechaMostrar = new Date(year, month - 1, day);
    } else {
      const now = new Date();
      fechaMostrar = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    const fechaAnterior = new Date(fechaMostrar);
    fechaAnterior.setDate(fechaAnterior.getDate() - 1);

    const fechaSiguiente = new Date(fechaMostrar);
    fechaSiguiente.setDate(fechaSiguiente.getDate() + 1);
    // Generar fecha y hora actual para mostrar en la vista
    const now = new Date();
    const currentDate = fechaMostrar.toLocaleDateString("es-PY", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const currentTime = now.toLocaleTimeString("es-PY", {
      hour: "2-digit",
      minute: "2-digit",
    });

    // Construir WHERE para filtrar solo turnos del día seleccionado
    const fechaString = fechaMostrar.toLocaleDateString("sv-SE");

    const baseWhere = buildEmpresaWhere(req.user);
    const profesionalWhere = buildProfesionalWhere(req.user);

    const where = {
      ...baseWhere,
      ...(Object.keys(profesionalWhere).length > 0 ? profesionalWhere : {}),
      fecha: fechaString,
      ...(search
        ? {
            clientes: {
              OR: [
                { nombre: { contains: search, mode: "insensitive" } },
                { telefono: { contains: search } },
              ],
            },
          }
        : {}),
    };

    // Obtener turnos del día específico
    const turnos = await prisma.turnos.findMany({
      where,
      orderBy: [{ hora_inicio: "asc" }],
      include: {
        clientes: { select: { nombre: true, apellido: true, telefono: true } },
        profesionales: { select: { nombre: true, apellido: true } },
        turno_servicio: { include: { servicios: true } },
      },
    });

    // Procesar turnos para la vista
    const turnosProcesados = turnos.map((turno) => {
      const estadoClass = turno.estado.toLowerCase();

      return {
        ...turno,
        estadoClass,
        horaFormateada: turno.hora_inicio.substring(0, 5),
      };
    });

    // Ordenar por hora
    turnosProcesados.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));

    res.render("turnos/index", {
      turnos: turnosProcesados,
      currentDate,
      currentTime,
      fechaAnterior: fechaAnterior.toISOString().split("T")[0],
      fechaSiguiente: fechaSiguiente.toISOString().split("T")[0],
      userRol: req.user.rol,
      currentPage: "turnos",
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* ========================
   FORMULARIO CREAR TURNOS
======================== */
export const createForm = async (req, res) => {
  try {
    // Construir filtros según permisos
    const empresaWhere = buildEmpresaWhere(req.user);
    const profesionalWhere = buildProfesionalWhere(req.user);

    const [clientes, profesionales, servicios] = await Promise.all([
      // Clientes de la empresa o todos si SUPERADMIN
      prisma.clientes.findMany({
        where:
          req.user.rol !== "SUPERADMIN"
            ? { empresa_id: BigInt(req.user.empresa_id) } // Convertir a BigInt
            : {},
        select: { cliente_id: true, nombre: true, apellido: true },
        orderBy: { apellido: "asc" },
      }),
      // Profesionales según permisos
      prisma.profesionales.findMany({
        where: {
          ...empresaWhere,
          ...(Object.keys(profesionalWhere).length > 0 ? profesionalWhere : {}),
          estado: "ACTIVO",
        },
        select: { profesional_id: true, nombre: true, apellido: true },
        orderBy: { apellido: "asc" },
      }),
      // Servicios de la empresa o todos si SUPERADMIN
      prisma.servicios.findMany({
        where:
          req.user.rol !== "SUPERADMIN"
            ? { empresa_id: BigInt(req.user.empresa_id) } // Convertir a BigInt
            : {},
        orderBy: { nombre: "asc" },
      }),
    ]);

    // Slots disponibles para selección rápida
    const slots = await prisma.agenda_slot.findMany({
      where: {
        disponible: true,
        profesionales: empresaWhere,
      },
      take: 50,
      orderBy: [{ fecha: "asc" }, { hora_inicio: "asc" }],
      include: {
        profesionales: { select: { nombre: true, apellido: true } },
      },
    });

    res.render("turnos/form", {
      turno: null,
      clientes,
      profesionales,
      servicios,
      slots,
      errors: [],
      userRol: req.user.rol,
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* ========================
   CREAR TURNOS
======================== */
export const store = async (req, res) => {
  try {
    const {
      cliente_id,
      profesional_id,
      slot_id,
      fecha,
      hora_inicio,
      hora_fin,
      servicios_ids = [],
      observaciones,
    } = req.body;
    const errors = [];

    // Validaciones básicas
    if (!cliente_id) errors.push("Seleccione un cliente");
    if (!profesional_id) errors.push("Seleccione un profesional");
    if (!slot_id && (!fecha || !hora_inicio || !hora_fin)) {
      errors.push("Debe indicar fecha y hora si no selecciona slot");
    }

    // Validar permisos sobre el profesional seleccionado
    if (req.user.rol !== "SUPERADMIN") {
      const profesional = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true },
      });

      if (
        !profesional ||
        BigInt(profesional.empresa_id) !== BigInt(req.user.empresa_id)
      ) {
        errors.push("No tiene permisos para asignar turnos a este profesional");
      }
    }

    if (errors.length > 0) {
      const [clientes, profesionales, servicios, slots] = await Promise.all([
        prisma.clientes.findMany({
          where:
            req.user.rol !== "SUPERADMIN"
              ? { empresa_id: BigInt(req.user.empresa_id) } // Convertir a BigInt
              : {},
          select: { cliente_id: true, nombre: true, apellido: true },
          orderBy: { apellido: "asc" },
        }),
        prisma.profesionales.findMany({
          where:
            req.user.rol === "SUPERADMIN"
              ? {}
              : { empresa_id: BigInt(req.user.empresa_id) }, // Convertir a BigInt
          select: { profesional_id: true, nombre: true, apellido: true },
          orderBy: { apellido: "asc" },
        }),
        prisma.servicios.findMany({
          where:
            req.user.rol !== "SUPERADMIN"
              ? { empresa_id: BigInt(req.user.empresa_id) } // Convertir a BigInt
              : {},
          orderBy: { nombre: "asc" },
        }),
        prisma.agenda_slot.findMany({
          where: {
            disponible: true,
            profesionales:
              req.user.rol === "SUPERADMIN"
                ? {}
                : { empresa_id: BigInt(req.user.empresa_id) }, // Convertir a BigInt
          },
          take: 50,
          orderBy: [{ fecha: "asc" }, { hora_inicio: "asc" }],
          include: {
            profesionales: { select: { nombre: true, apellido: true } },
          },
        }),
      ]);

      return res.status(400).render("turnos/form", {
        turno: req.body,
        clientes,
        profesionales,
        servicios,
        slots,
        errors,
      });
    }

    await prisma.$transaction(async (tx) => {
      // Obtener empresa del profesional para asociar al turno
      const profesional = await tx.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true },
      });

      let turnoData = {
        cliente_id: BigInt(cliente_id),
        profesional_id: BigInt(profesional_id),
        empresa_id: profesional.empresa_id,
        estado: "PENDIENTE",
        observaciones: observaciones || "",
        creado_en: new Date().toISOString(),
      };

      // Reserva por slot
      if (slot_id) {
        const slot = await tx.agenda_slot.findUnique({
          where: { slot_id: BigInt(slot_id) },
        });

        if (!slot || !slot.disponible) {
          throw new Error("Slot no disponible");
        }

        turnoData.slot_id = BigInt(slot_id);
        turnoData.fecha = slot.fecha;
        turnoData.hora_inicio = slot.hora_inicio;
        turnoData.hora_fin = slot.hora_fin;

        await tx.agenda_slot.update({
          where: { slot_id: BigInt(slot_id) },
          data: { disponible: false },
        });
      } else {
        // Validar solapamiento
        const overlap = await tx.turnos.findFirst({
          where: {
            profesional_id: BigInt(profesional_id),
            fecha: fecha,
            estado: {
              in: ["PENDIENTE", "CONFIRMADO"], // solo bloquear si sigue activo
            },
            AND: [
              {
                hora_inicio: { lt: hora_fin },
              },
              {
                hora_fin: { gt: hora_inicio },
              },
            ],
          },
        });

        if (overlap) {
          throw new Error("Ya existe un turno en ese horario");
        }

        turnoData.fecha = fecha;
        turnoData.hora_inicio = hora_inicio;
        turnoData.hora_fin = hora_fin;
      }

      // Crear turno
      const turnoCreado = await tx.turnos.create({ data: turnoData });

      // Asociar servicios
      if (servicios_ids.length > 0) {
        const serviciosData = await tx.servicios.findMany({
          where: { servicio_id: { in: servicios_ids.map((id) => BigInt(id)) } },
        });

        await tx.turno_servicio.createMany({
          data: serviciosData.map((servicio) => ({
            turno_id: turnoCreado.turno_id,
            servicio_id: servicio.servicio_id,
            precio: servicio.precio,
            duracion_minutos: servicio.duracion_minutos,
          })),
        });
      }
    });

    res.redirect("/turnos?success=created");
  } catch (error) {
    res.status(500).render("error", {
      error: `Error al crear turno: ${error.message}`,
    });
  }
};

/* ========================
   CAMBIAR ESTADO
======================== */
export const changeEstado = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado, motivo_cancelacion } = req.body;

    if (
      !["CONFIRMADO", "CANCELADO", "ATENDIDO", "NO_ASISTIO"].includes(estado)
    ) {
      return res.status(400).send("Estado inválido");
    }

    await prisma.$transaction(async (tx) => {
      // Verificar permisos sobre el turno
      const turno = await tx.turnos.findUnique({
        where: { turno_id: BigInt(id) },
        include: { agenda_slot: true },
      });

      if (!turno) throw new Error("Turno no encontrado");

      // Verificar permisos según rol - CORREGIDO con BigInt
      if (
        req.user.rol !== "SUPERADMIN" &&
        BigInt(turno.empresa_id) !== BigInt(req.user.empresa_id)
      ) {
        throw new Error("No tiene permisos para modificar este turno");
      }

      if (
        req.user.rol === "PROFESIONAL" &&
        turno.profesional_id !== BigInt(req.user.profesional_id)
      ) {
        throw new Error("Solo puede modificar sus propios turnos");
      }

      // Actualizar estado
      await tx.turnos.update({
        where: { turno_id: BigInt(id) },
        data: { estado },
      });

      // Registrar cancelación si aplica
      if (estado === "CANCELADO") {
        await tx.turno_cancelacion.create({
          data: {
            turno_id: BigInt(id),
            motivo: motivo_cancelacion || null,
          },
        });

        // Liberar slot si existe
        if (turno.slot_id) {
          await tx.agenda_slot.update({
            where: { slot_id: turno.slot_id },
            data: { disponible: true },
          });
        }
      }

      // Auditoría
      await tx.audit_log.create({
        data: {
          tabla: "turnos",
          accion: estado,
          registro_id: BigInt(id),
          usuario: req.user.username || "Sistema",
          fecha: new Date().toISOString(),
        },
      });
    });

    res.redirect("/turnos?success=estado_changed");
  } catch (error) {
    res.status(500).render("error", {
      error: `Error al cambiar estado: ${error.message}`,
    });
  }
};

/* ========================
   DETALLE TURNO
======================== */
export const show = async (req, res) => {
  try {
    const { id } = req.params;

    const turno = await prisma.turnos.findUnique({
      where: { turno_id: BigInt(id) },
      include: {
        clientes: true,
        profesionales: { include: { empresas: true } },
        agenda_slot: true,
        turno_servicio: { include: { servicios: true } },
        turno_cancelacion: true,
        empresas: true,
      },
    });

    if (!turno) {
      return res.status(404).render("error", { error: "Turno no encontrado" });
    }

    // Verificar permisos - CORREGIDO con BigInt
    if (
      req.user.rol !== "SUPERADMIN" &&
      BigInt(turno.empresa_id) !== BigInt(req.user.empresa_id)
    ) {
      return res
        .status(403)
        .render("error", { error: "No tiene permisos para ver este turno" });
    }

    res.render("turnos/show", {
      turno,
      userRol: req.user.rol,
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};
