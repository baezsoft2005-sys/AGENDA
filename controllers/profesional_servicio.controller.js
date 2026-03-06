import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* =======================
   FORMULARIO MULTI-SELECT
======================= */
export const form = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);

    // Verificar que exista el profesional
    const profesional = await prisma.profesionales.findUnique({ where: { profesional_id } });
    if (!profesional) return res.status(404).render("error", { error: "Profesional no encontrado" });

    // Todos los servicios
    const servicios = await prisma.servicios.findMany({
      select: { servicio_id: true, nombre: true },
      orderBy: { nombre: "asc" },
    });

    // Servicios actualmente asignados
    const currentServicios = await prisma.profesional_servicio.findMany({
      where: { profesional_id },
      select: { servicio_id: true },
    });
    const selectedServicios = currentServicios.map(s => s.servicio_id);

    res.render("profesionales/asignar_servicios", {
      profesional,
      servicios,
      selectedServicios,
      errors: [],
    });
  } catch (error) {
    res.status(500).render("error", { error });
  }
};

/* =======================
   UPDATE ASIGNACIÓN
======================= */
export const update = async (req, res) => {
  try {
    const profesional_id = BigInt(req.params.id);
    let { servicios: serviciosSeleccionados } = req.body; // array de IDs

    // Asegurarse de que sea un array
    if (!serviciosSeleccionados) serviciosSeleccionados = [];
    if (!Array.isArray(serviciosSeleccionados)) serviciosSeleccionados = [serviciosSeleccionados];

    // Validar que todos los servicios existen
    const serviciosExistentes = await prisma.servicios.findMany({
      where: { servicio_id: { in: serviciosSeleccionados.map(id => BigInt(id)) } },
      select: { servicio_id: true },
    });
    const validIds = serviciosExistentes.map(s => s.servicio_id.toString());
    const invalidIds = serviciosSeleccionados.filter(id => !validIds.includes(id));
    if (invalidIds.length > 0) {
      return res.status(400).render("error", { error: `Servicios inválidos: ${invalidIds.join(", ")}` });
    }

    // Transacción: borrar los antiguos que no están y crear los nuevos
    await prisma.$transaction(async (tx) => {
      // Borrar relaciones antiguas que no están en la nueva lista
      await tx.profesional_servicio.deleteMany({
        where: {
          profesional_id,
          servicio_id: { notIn: serviciosSeleccionados.map(id => BigInt(id)) },
        },
      });

      // Crear relaciones nuevas que no existan
      const currentServicios = await tx.profesional_servicio.findMany({
        where: { profesional_id },
        select: { servicio_id: true },
      });
      const currentIds = currentServicios.map(s => s.servicio_id.toString());
      const toCreate = serviciosSeleccionados.filter(id => !currentIds.includes(id));

      for (const id of toCreate) {
        await tx.profesional_servicio.create({
          data: {
            profesional_id,
            servicio_id: BigInt(id),
          },
        });
      }
    });

    res.redirect(`/profesionales/${profesional_id}?success=servicios_updated`);
  } catch (error) {
    res.status(500).render("error", { error });
  }
};
