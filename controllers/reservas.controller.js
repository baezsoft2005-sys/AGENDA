import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* ===============================
   HELPERS
================================ */
const normalizarEmpresa = (nombre) => nombre.replace(/\s+/g, "");

const getReserva = (req) =>
  req.cookies.reserva_temp ? JSON.parse(req.cookies.reserva_temp) : null;

const setReserva = (res, data) =>
  res.cookie("reserva_temp", JSON.stringify(data), {
    httpOnly: true,
    maxAge: 900000,
  });

const clearReserva = (res) => res.clearCookie("reserva_temp");

const validateReserva = (reserva, requiredFields) => {
  for (const field of requiredFields) {
    if (!reserva?.[field]) return false;
  }
  return true;
};
const parseLocalDate = (dateStr) => {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
};

/* ===============================
   CONTROLLER
================================ */
const reservasController = {
  /* ===============================
   LISTADO DE EMPRESAS (LINKS)
   /reservas
================================ */
  async listadoEmpresas(req, res) {
    const empresas = await prisma.empresas.findMany({
      where: { estado: "ACTIVO" },
      select: {
        empresa_id: true,
        nombre: true,
      },
      orderBy: { nombre: "asc" },
    });

    const empresasConLink = empresas.map((e) => ({
      empresa_id: e.empresa_id,
      nombre: e.nombre,
      ruta: e.nombre.replace(/\s+/g, ""),
      link: `/reservas/${e.nombre.replace(/\s+/g, "")}`,
    }));

    res.render("reservas/listado_empresas", {
      empresas: empresasConLink,
    });
  },

  /* ===============================
     ENTRY — EMPRESA DESDE URL
  ================================ */
  async entryEmpresa(req, res) {
    const { empresaNombre } = req.params;

    const empresas = await prisma.empresas.findMany({
      where: { estado: "ACTIVO" },
    });

    const empresa = empresas.find(
      (e) => normalizarEmpresa(e.nombre) === empresaNombre,
    );

    if (!empresa) {
      return res.status(404).render("reservas/empresa_no_encontrada");
    }

    setReserva(res, {
      empresaId: empresa.empresa_id.toString(),
      empresaNombre: empresa.nombre,
      empresaRuta: empresaNombre,
    });

    res.redirect(`/reservas/${empresaNombre}/servicio`);
  },

  /* ===============================
     PASO 1 — SERVICIO
  ================================ */
  async paso1Servicio(req, res) {
    const reserva = getReserva(req);
    if (!validateReserva(reserva, ["empresaId", "empresaRuta"]))
      return res.redirect(`/reservas/${req.params.empresaNombre}`);

    const servicios = await prisma.servicios.findMany({
      where: {
        estado: "ACTIVO",
        empresa_id: Number(reserva.empresaId),
        profesional_servicio: { some: {} },
      },
      select: {
        servicio_id: true,
        nombre: true,
        duracion_minutos: true,
        precio: true,
      },
    });

    res.render("reservas/paso1_servicio", { servicios, reserva });
  },

  postPaso1Servicio(req, res) {
    const reserva = getReserva(req) || {};
    reserva.servicioId = req.body.servicio;
    setReserva(res, reserva);
    res.redirect(`/reservas/${reserva.empresaRuta}/profesional`);
  },

  /* ===============================
     PASO 2 — PROFESIONAL
  ================================ */
  async paso2Profesional(req, res) {
    const reserva = getReserva(req);
    if (!validateReserva(reserva, ["servicioId", "empresaId", "empresaRuta"]))
      return res.redirect(`/reservas/${req.params.empresaNombre}`);

    const profesionales = await prisma.profesionales.findMany({
      where: {
        estado: "ACTIVO",
        empresa_id: Number(reserva.empresaId),
        profesional_servicio: {
          some: { servicio_id: Number(reserva.servicioId) },
        },
      },
      select: {
        profesional_id: true,
        nombre: true,
        apellido: true,
        especialidad: true,
      },
    });

    res.render("reservas/paso2_profesional", { profesionales, reserva });
  },

  postPaso2Profesional(req, res) {
    const reserva = getReserva(req) || {};
    reserva.profesionalId = req.body.profesional;
    setReserva(res, reserva);
    res.redirect(`/reservas/${reserva.empresaRuta}/calendario`);
  },

  /* ===============================
     PASO 3 — CALENDARIO
  ================================ */
  paso3Calendario(req, res) {
    const reserva = getReserva(req);
    if (!validateReserva(reserva, ["profesionalId", "empresaRuta"]))
      return res.redirect(`/reservas/${req.params.empresaNombre}`);

    // Asegúrate de pasar la reserva a la vista
    res.render("reservas/paso3_calendario", {
      reserva: reserva,
    });
  },
  async getSlotsPorFecha(req, res) {
    const { fecha } = req.query;
    const reserva = getReserva(req);

    if (!validateReserva(reserva, ["profesionalId"]))
      return res.status(400).json({ error: "Profesional no seleccionado" });

    const slots = await prisma.agenda_slot.findMany({
      where: {
        profesional_id: Number(reserva.profesionalId),
        fecha,
        disponible: true,
      },
      orderBy: { hora_inicio: "asc" },
    });

    // Convertir todos los BigInt a string
    const slotsSerializables = slots.map((slot) => ({
      ...slot,
      slot_id: slot.slot_id.toString(),
      profesional_id: slot.profesional_id.toString(),
    }));
    res.json(slotsSerializables);
  },

  postPaso3Slot(req, res) {
    const reserva = getReserva(req) || {};
    reserva.slotId = req.body.slot;
    setReserva(res, reserva);
    res.redirect(`/reservas/${reserva.empresaRuta}/cliente`);
  },

  /* ===============================
     PASO 4 — CLIENTE
  ================================ */
  async paso4Cliente(req, res) {
    const reserva = getReserva(req);
    if (!validateReserva(reserva, ["slotId", "empresaRuta"]))
      return res.redirect(`/reservas/${req.params.empresaNombre}`);

    res.render("reservas/paso4_cliente", { reserva });
  },

  async postPaso4Cliente(req, res) {
    const { nombre, apellido, telefono, email, observaciones } = req.body;
    const reserva = getReserva(req) || {};

    let cliente = await prisma.clientes.findFirst({
      where: {
        OR: [{ telefono }, email ? { email } : undefined].filter(Boolean),
      },
    });

    if (!cliente) {
      cliente = await prisma.clientes.create({
        data: {
          nombre,
          apellido,
          telefono,
          email,
          empresa_id: Number(reserva.empresaId),
          creado_en: new Date().toISOString(),
        },
      });
    }

    reserva.clienteId = cliente.cliente_id.toString();
    reserva.observaciones = observaciones;
    setReserva(res, reserva);

    res.redirect(`/reservas/${reserva.empresaRuta}/confirmar`);
  },

  /* ===============================
     PASO 5 — CONFIRMAR
  ================================ */
  /* ===============================
   PASO 5 — CONFIRMAR
=============================== */
  async confirmar(req, res) {
    const reserva = getReserva(req);
    const required = [
      "clienteId",
      "slotId",
      "profesionalId",
      "servicioId",
      "empresaId",
      "empresaRuta",
    ];

    if (!validateReserva(reserva, required))
      return res.redirect(`/reservas/${req.params.empresaNombre}`);

    try {
      const [cliente, slot, profesional, servicio] = await Promise.all([
        prisma.clientes.findUnique({
          where: { cliente_id: Number(reserva.clienteId) },
        }),
        prisma.agenda_slot.findUnique({
          where: { slot_id: Number(reserva.slotId) },
        }),
        prisma.profesionales.findUnique({
          where: { profesional_id: Number(reserva.profesionalId) },
        }),
        prisma.servicios.findUnique({
          where: { servicio_id: Number(reserva.servicioId) },
        }),
      ]);

      if (!cliente || !slot || !profesional || !servicio) {
        clearReserva(res);
        return res.redirect(`/reservas/${req.params.empresaNombre}`);
      }

      // Formatear fecha y hora para mostrar
      const fecha = parseLocalDate(slot.fecha);
      const fechaFormateada = fecha.toLocaleDateString("es-ES", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      const horaFormateada = slot.hora_inicio.substring(0, 5);

      res.render("reservas/confirmar", {
        // CORRECCIÓN: Pasar datos estructurados correctamente
        reserva: {
          ...reserva,
          cliente,
          slot,
          profesional,
          servicio,
          fechaFormateada,
          horaFormateada,
          fecha: slot.fecha,
        },
        error: null,
      });
    } catch (error) {
      console.error("Error en confirmar:", error);
      clearReserva(res);
      return res.redirect(`/reservas/${req.params.empresaNombre}`);
    }
  },
  async confirmarPost(req, res) {
    const r = getReserva(req);

    try {
      const resultado = await prisma.$transaction(async (tx) => {
        const [slot, cliente, profesional, servicio, empresa] =
          await Promise.all([
            tx.agenda_slot.findUnique({
              where: { slot_id: Number(r.slotId) },
            }),
            tx.clientes.findUnique({
              where: { cliente_id: Number(r.clienteId) },
            }),
            tx.profesionales.findUnique({
              where: { profesional_id: Number(r.profesionalId) },
            }),
            tx.servicios.findUnique({
              where: { servicio_id: Number(r.servicioId) },
            }),
            tx.empresas.findUnique({
              where: { empresa_id: Number(r.empresaId) },
            }),
          ]);

        if (!slot?.disponible) {
          throw new Error("SLOT_NO_DISPONIBLE");
        }

        // Crear turno
        await tx.turnos.create({
          data: {
            cliente_id: Number(r.clienteId),
            profesional_id: Number(r.profesionalId),
            empresa_id: Number(r.empresaId),
            slot_id: Number(r.slotId),
            fecha: slot.fecha,
            hora_inicio: slot.hora_inicio,
            hora_fin: slot.hora_fin,
            estado: "PENDIENTE",
            observaciones: r.observaciones,
            creado_en: new Date().toISOString(),
          },
        });

        // Bloquear slot
        await tx.agenda_slot.update({
          where: { slot_id: slot.slot_id },
          data: { disponible: false },
        });

        return { slot, cliente, profesional, servicio, empresa };
      });

      const { slot, cliente, profesional, servicio, empresa } = resultado;

      // 📅 Formatear fecha
      const fechaFormateada = parseLocalDate(slot.fecha).toLocaleDateString(
        "es-ES",
        {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        },
      );

      // 📲 Mensaje WhatsApp
      const mensaje = `
📅 NUEVA RESERVA CONFIRMADA

🏢 Empresa: ${empresa.nombre}

👤 Cliente: ${cliente.nombre} ${cliente.apellido}
📞 Teléfono: ${cliente.telefono}

💼 Servicio: ${servicio.nombre}
👨‍⚕ Profesional: ${profesional.nombre} ${profesional.apellido}

📆 Fecha: ${fechaFormateada}
⏰ Hora: ${slot.hora_inicio.substring(0, 5)}

📝 Observaciones: ${r.observaciones || "Ninguna"}
`;

      const mensajeCodificado = encodeURIComponent(mensaje);

      // Limpiar teléfono (formato internacional sin + ni espacios)
      const telefonoEmpresa = empresa.telefono.replace(/\D/g, "");

      const linkWhatsApp = `https://wa.me/595${telefonoEmpresa}?text=${mensajeCodificado}`;

      clearReserva(res);

      // 🔥 Redirige directo a WhatsApp
      return res.redirect(linkWhatsApp);
    } catch (error) {
      console.error(error);

      return res.render("reservas/confirmar", {
        error: "El horario ya no está disponible",
        reserva: r,
      });
    }
  },

  /* ===============================
     PASO 6 — ÉXITO
  ================================ */
  exito(req, res) {
    clearReserva(res);
    res.render("reservas/exito");
  },

  cancelar(req, res) {
    clearReserva(res);
    res.redirect(`/reservas/${req.params.empresaNombre}`);
  },
};

export default reservasController;
