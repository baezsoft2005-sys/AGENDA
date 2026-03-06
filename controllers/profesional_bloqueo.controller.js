import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

/* =======================
   INDEX / LISTADO
======================= */
export const index = async (req, res) => {
  try {
    console.log("🔍 [index] Iniciando listado de bloqueos");
    console.log("📋 [index] Query params recibidos:", req.query);
    console.log("👤 [index] Usuario logueado:", req.user);
    
    const { page = 1, profesional_id, fecha_inicio, fecha_fin } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir WHERE según el rol del usuario
    let baseWhere = {};
    
    // Si el usuario es SUPERADMIN, puede ver todos los bloqueos
    if (req.user.rol === 'SUPERADMIN') {
      console.log("👑 [index] Usuario SUPERADMIN - acceso total");
      baseWhere = {};
    } 
    // Si es ADMIN o STAFF, solo ve bloqueos de su empresa
    else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      console.log("🏢 [index] Usuario ADMIN/STAFF - filtrando por empresa:", req.user.empresa_id);
      baseWhere = {
        profesionales: {
          empresa_id: req.user.empresa_id
        }
      };
    }
    // Si es PROFESIONAL, solo ve sus propios bloqueos
    else if (req.user.rol === 'PROFESIONAL') {
      console.log("👨‍⚕️ [index] Usuario PROFESIONAL - filtrando por su ID:", req.user.profesional_id);
      
      if (!req.user.profesional_id) {
        return res.status(400).render("error", { 
          error: "Profesional no está asignado correctamente" 
        });
      }
      
      baseWhere = {
        profesional_id: BigInt(req.user.profesional_id)
      };
    }
    // Usuario sin rol válido
    else {
      console.log("🚫 [index] Usuario sin rol válido");
      return res.status(403).render("error", { 
        error: "No tiene permisos para ver bloqueos" 
      });
    }

    // Construir WHERE con filtros adicionales
    const where = {
      AND: [
        baseWhere,
        profesional_id
          ? { profesional_id: BigInt(profesional_id) }
          : undefined,
        fecha_inicio && fecha_fin
          ? { fecha: { gte: fecha_inicio, lte: fecha_fin } }
          : undefined,
      ].filter(Boolean),
    };

    console.log("⚙️ [index] Construyendo consulta con WHERE:", where);
    console.log("📊 [index] Paginación: página", page, "skip", skip);

    const [bloqueos, total, profesionales] = await Promise.all([
      prisma.profesional_bloqueo.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: [{ fecha: "asc" }, { hora_inicio: "asc" }],
        select: {
          bloqueo_id: true,
          profesional_id: true,
          fecha: true,
          hora_inicio: true,
          hora_fin: true,
          motivo: true,
          creado_en: true,
          profesionales: {
            select: { 
              nombre: true, 
              apellido: true,
              empresas: {
                select: { nombre: true }
              }
            },
          },
        },
      }),
      prisma.profesional_bloqueo.count({ where }),
      // Obtener profesionales según permisos
      (async () => {
        if (req.user.rol === 'SUPERADMIN') {
          return await prisma.profesionales.findMany({
            select: { 
              profesional_id: true, 
              nombre: true, 
              apellido: true,
              empresas: {
                select: { nombre: true }
              }
            },
            orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
          });
        } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
          return await prisma.profesionales.findMany({
            where: { empresa_id: req.user.empresa_id },
            select: { 
              profesional_id: true, 
              nombre: true, 
              apellido: true 
            },
            orderBy: { apellido: 'asc' }
          });
        } else if (req.user.rol === 'PROFESIONAL') {
          return await prisma.profesionales.findMany({
            where: { profesional_id: req.user.profesional_id },
            select: { 
              profesional_id: true, 
              nombre: true, 
              apellido: true 
            }
          });
        }
        return [];
      })()
    ]);

    console.log("✅ [index] Consultas completadas:");
    console.log("   📋 Bloqueos encontrados:", bloqueos.length);
    console.log("   📊 Total registros:", total);
    console.log("   👨‍⚕️ Profesionales:", profesionales.length);

    res.render("profesionales/bloqueos/index", {
      bloqueos,
      profesionales,
      currentPage: Number(page),
      totalPages: Math.ceil(total / ITEMS_PER_PAGE),
      filters: { profesional_id, fecha_inicio, fecha_fin },
      userRol: req.user.rol,
      userEmpresaId: req.user.empresa_id
    });
  } catch (error) {
    console.error("❌ [index] ERROR:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   FORM CREATE
======================= */
export const createForm = async (req, res) => {
  try {
    console.log("📝 [createForm] Iniciando formulario de creación");
    console.log("👤 [createForm] Usuario logueado:", req.user);
    
    let profesionales = [];
    
    // Según el rol, obtener profesionales permitidos
    if (req.user.rol === 'SUPERADMIN') {
      // SUPERADMIN puede asignar a cualquier profesional de cualquier empresa
      profesionales = await prisma.profesionales.findMany({
        select: { 
          profesional_id: true, 
          nombre: true, 
          apellido: true,
          empresas: {
            select: { nombre: true }
          }
        },
        orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
      });
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      // ADMIN/STAFF solo puede asignar a profesionales de su empresa
      profesionales = await prisma.profesionales.findMany({
        where: { empresa_id: req.user.empresa_id },
        select: { profesional_id: true, nombre: true, apellido: true },
        orderBy: { apellido: 'asc' }
      });
    } else if (req.user.rol === 'PROFESIONAL') {
      // PROFESIONAL solo puede crear bloqueos para sí mismo
      profesionales = await prisma.profesionales.findMany({
        where: { profesional_id: req.user.profesional_id },
        select: { profesional_id: true, nombre: true, apellido: true }
      });
    } else {
      return res.status(403).render("error", { 
        error: "No tiene permisos para crear bloqueos" 
      });
    }

    console.log("✅ [createForm] Profesionales cargados:", profesionales.length);

    res.render("profesionales/bloqueos/form", {
      bloqueo: null,
      profesionales,
      errors: [],
      userRol: req.user.rol,
      isProfesional: req.user.rol === 'PROFESIONAL'
    });
  } catch (error) {
    console.error("❌ [createForm] ERROR:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   STORE
======================= */
export const store = async (req, res) => {
  try {
    console.log("➕ [store] Iniciando creación de bloqueo");
    console.log("📨 [store] Datos recibidos:", req.body);
    console.log("👤 [store] Usuario logueado:", req.user);
    
    const { profesional_id, fecha, hora_inicio, hora_fin, motivo } = req.body;
    const errors = [];

    console.log("🔍 [store] Validando permisos...");
    
    // Validación de permisos según rol
    let profesionalValido = null;
    
    if (req.user.rol === 'PROFESIONAL') {
      // PROFESIONAL solo puede crear bloqueos para sí mismo
      if (!req.user.profesional_id) {
        errors.push("Profesional no está asignado correctamente");
      } else if (BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
        errors.push("Solo puede crear bloqueos para su propio perfil");
      } else {
        // Verificar que el profesional pertenezca a la empresa del usuario
        profesionalValido = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        
        if (!profesionalValido || profesionalValido.empresa_id !== req.user.empresa_id) {
          errors.push("Profesional no válido");
        }
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      // ADMIN/STAFF solo puede crear bloqueos para profesionales de su empresa
      profesionalValido = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true }
      });
      
      if (!profesionalValido) {
        errors.push("Profesional no encontrado");
      } else if (profesionalValido.empresa_id !== req.user.empresa_id) {
        errors.push("No puede crear bloqueos para profesionales de otra empresa");
      }
    } else if (req.user.rol === 'SUPERADMIN') {
      // SUPERADMIN puede crear bloqueos para cualquier profesional
      profesionalValido = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true }
      });
      
      if (!profesionalValido) {
        errors.push("Profesional no encontrado");
      }
    } else {
      errors.push("No tiene permisos para crear bloqueos");
    }

    // Validaciones generales
    if (!profesional_id) errors.push("Debe seleccionar un profesional");
    if (!fecha) errors.push("La fecha es obligatoria");

    // Validar horas
    if ((hora_inicio && !hora_fin) || (!hora_inicio && hora_fin)) {
      errors.push(
        "Debe completar hora inicio y hora fin o dejar vacío para todo el día"
      );
    }

    if (hora_inicio && hora_fin && hora_inicio >= hora_fin) {
      errors.push("Hora inicio debe ser menor a hora fin");
    }

    if (errors.length > 0) {
      console.log("⚠️ [store] Hay errores, mostrando formulario con errores");
      
      // Cargar profesionales según permisos para mostrar en el formulario
      let profesionales = [];
      if (req.user.rol === 'SUPERADMIN') {
        profesionales = await prisma.profesionales.findMany({
          select: { 
            profesional_id: true, 
            nombre: true, 
            apellido: true,
            empresas: {
              select: { nombre: true }
            }
          },
          orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
        });
      } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
        profesionales = await prisma.profesionales.findMany({
          where: { empresa_id: req.user.empresa_id },
          select: { profesional_id: true, nombre: true, apellido: true },
          orderBy: { apellido: 'asc' }
        });
      } else if (req.user.rol === 'PROFESIONAL') {
        profesionales = await prisma.profesionales.findMany({
          where: { profesional_id: req.user.profesional_id },
          select: { profesional_id: true, nombre: true, apellido: true }
        });
      }

      console.log("🔄 [store] Cargando profesionales para formulario:", profesionales.length);

      return res.render("profesionales/bloqueos/form", {
        bloqueo: req.body,
        profesionales,
        errors,
        userRol: req.user.rol,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    console.log("✅ [store] Validaciones de permisos pasadas");
    console.log("🔍 [store] Verificando solapamientos...");
    
    // 🔍 Solapamientos con slots
    const overlappingSlots = await prisma.agenda_slot.findMany({
      where: {
        profesional_id: BigInt(profesional_id),
        fecha,
        ...(hora_inicio && hora_fin
          ? {
              AND: [
                { hora_inicio: { lt: hora_fin } },
                { hora_fin: { gt: hora_inicio } },
              ],
            }
          : {}),
      },
    });

    // 🔍 Solapamientos con turnos
    const overlappingTurnos = await prisma.turnos.findMany({
      where: {
        profesional_id: BigInt(profesional_id),
        fecha,
        ...(hora_inicio && hora_fin
          ? {
              AND: [
                { hora_inicio: { lt: hora_fin } },
                { hora_fin: { gt: hora_inicio } },
              ],
            }
          : {}),
      },
    });

    if (overlappingSlots.length || overlappingTurnos.length) {
      console.log("⚠️ [store] Se encontraron solapamientos:", {
        slots: overlappingSlots.length,
        turnos: overlappingTurnos.length
      });
      
      errors.push(
        `Advertencia: existen ${overlappingSlots.length} slots y ${overlappingTurnos.length} turnos afectados`
      );
    }

    if (errors.length > 0) {
      console.log("⚠️ [store] Hay advertencias de solapamiento");
      
      const profesionales = await prisma.profesionales.findMany({
        select: { profesional_id: true, nombre: true, apellido: true },
      });

      return res.render("profesionales/bloqueos/form", {
        bloqueo: req.body,
        profesionales,
        errors,
        userRol: req.user.rol,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    console.log("💾 [store] Creando bloqueo en base de datos...");
    
    await prisma.profesional_bloqueo.create({
      data: {
        profesional_id: BigInt(profesional_id),
        fecha,
        hora_inicio: hora_inicio || null,
        hora_fin: hora_fin || null,
        motivo: motivo || null,
        creado_en: new Date().toISOString(),
      },
    });

    console.log("🎉 [store] Bloqueo creado exitosamente");
    console.log("📍 [store] Redirigiendo a listado...");

    res.redirect("/profesional_bloqueo?success=created");
  } catch (error) {
    console.error("❌ [store] ERROR al crear bloqueo:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   EDIT FORM
======================= */
export const editForm = async (req, res) => {
  try {
    console.log("✏️ [editForm] Iniciando formulario de edición");
    console.log("🆔 [editForm] ID recibido:", req.params.id);
    console.log("👤 [editForm] Usuario logueado:", req.user);
    
    const bloqueo_id = BigInt(req.params.id);

    const bloqueo = await prisma.profesional_bloqueo.findUnique({
      where: { bloqueo_id },
      include: {
        profesionales: {
          include: {
            empresas: true
          }
        }
      }
    });

    if (!bloqueo) {
      console.log("❌ [editForm] Bloqueo no encontrado con ID:", bloqueo_id);
      return res.status(404).render("error", { error: "Bloqueo no encontrado" });
    }

    console.log("✅ [editForm] Bloqueo encontrado:", bloqueo);

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== bloqueo.profesional_id) {
        console.log("🚫 [editForm] Profesional intentando editar bloqueo de otro");
        return res.status(403).render("error", { 
          error: "Solo puede editar sus propios bloqueos" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (bloqueo.profesionales.empresa_id !== req.user.empresa_id) {
        console.log("🚫 [editForm] ADMIN/STAFF intentando editar bloqueo de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede editar bloqueos de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede editar cualquier bloqueo sin restricciones

    let profesionales = [];
    if (req.user.rol === 'SUPERADMIN') {
      profesionales = await prisma.profesionales.findMany({
        select: { 
          profesional_id: true, 
          nombre: true, 
          apellido: true,
          empresas: {
            select: { nombre: true }
          }
        },
        orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
      });
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      profesionales = await prisma.profesionales.findMany({
        where: { empresa_id: req.user.empresa_id },
        select: { profesional_id: true, nombre: true, apellido: true },
        orderBy: { apellido: 'asc' }
      });
    } else if (req.user.rol === 'PROFESIONAL') {
      profesionales = await prisma.profesionales.findMany({
        where: { profesional_id: req.user.profesional_id },
        select: { profesional_id: true, nombre: true, apellido: true }
      });
    }

    console.log("✅ [editForm] Profesionales cargados:", profesionales.length);

    res.render("profesionales/bloqueos/form", {
      bloqueo,
      profesionales,
      errors: [],
      userRol: req.user.rol,
      isProfesional: req.user.rol === 'PROFESIONAL'
    });
  } catch (error) {
    console.error("❌ [editForm] ERROR:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   UPDATE
======================= */
export const update = async (req, res) => {
  try {
    console.log("🔄 [update] Iniciando actualización de bloqueo");
    console.log("🆔 [update] ID recibido:", req.params.id);
    console.log("📨 [update] Datos recibidos:", req.body);
    console.log("👤 [update] Usuario logueado:", req.user);
    
    const bloqueo_id = BigInt(req.params.id);
    const { profesional_id, fecha, hora_inicio, hora_fin, motivo } = req.body;
    const errors = [];

    // Primero verificar que el bloqueo exista y el usuario tenga permisos
    const bloqueoExistente = await prisma.profesional_bloqueo.findUnique({
      where: { bloqueo_id },
      include: { 
        profesionales: {
          include: {
            empresas: true
          }
        }
      },
    });

    if (!bloqueoExistente) {
      console.log("❌ [update] Bloqueo no encontrado con ID:", bloqueo_id);
      return res.status(404).render("error", { error: "Bloqueo no encontrado" });
    }

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== bloqueoExistente.profesional_id) {
        console.log("🚫 [update] Profesional intentando actualizar bloqueo de otro");
        return res.status(403).render("error", { 
          error: "Solo puede actualizar sus propios bloqueos" 
        });
      }
      // Profesional no puede cambiar a qué profesional pertenece el bloqueo
      if (BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
        errors.push("No puede cambiar el profesional asignado al bloqueo");
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (bloqueoExistente.profesionales.empresa_id !== req.user.empresa_id) {
        console.log("🚫 [update] ADMIN/STAFF intentando actualizar bloqueo de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede actualizar bloqueos de otra empresa" 
        });
      }
      
      // Verificar que el nuevo profesional (si cambia) pertenezca a la misma empresa
      if (BigInt(profesional_id) !== bloqueoExistente.profesional_id) {
        const nuevoProfesional = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        
        if (!nuevoProfesional || nuevoProfesional.empresa_id !== req.user.empresa_id) {
          errors.push("No puede asignar el bloqueo a un profesional de otra empresa");
        }
      }
    }
    // SUPERADMIN puede actualizar cualquier bloqueo sin restricciones de empresa

    // Validaciones generales
    if (!profesional_id) errors.push("Debe seleccionar un profesional");
    if (!fecha) errors.push("La fecha es obligatoria");

    if ((hora_inicio && !hora_fin) || (!hora_inicio && hora_fin)) {
      errors.push(
        "Debe completar hora inicio y hora fin o dejar vacío para todo el día"
      );
    }

    if (hora_inicio && hora_fin && hora_inicio >= hora_fin) {
      errors.push("Hora inicio debe ser menor a hora fin");
    }

    if (errors.length === 0 && hora_inicio && hora_fin) {
      console.log("🔍 [update] Verificando solapamientos...");
      
      const overlappingSlots = await prisma.agenda_slot.findMany({
        where: {
          profesional_id: BigInt(profesional_id),
          fecha,
          AND: [
            { hora_inicio: { lt: hora_fin } },
            { hora_fin: { gt: hora_inicio } },
          ],
        },
      });

      const overlappingTurnos = await prisma.turnos.findMany({
        where: {
          profesional_id: BigInt(profesional_id),
          fecha,
          AND: [
            { hora_inicio: { lt: hora_fin } },
            { hora_fin: { gt: hora_inicio } },
          ],
        },
      });

      if (overlappingSlots.length || overlappingTurnos.length) {
        console.log("⚠️ [update] Se encontraron solapamientos:", {
          slots: overlappingSlots.length,
          turnos: overlappingTurnos.length
        });
        
        errors.push(
          `Advertencia: existen ${overlappingSlots.length} slots y ${overlappingTurnos.length} turnos afectados`
        );
      }
    }

    if (errors.length > 0) {
      console.log("⚠️ [update] Hay errores o advertencias");
      
      let profesionales = [];
      if (req.user.rol === 'SUPERADMIN') {
        profesionales = await prisma.profesionales.findMany({
          select: { 
            profesional_id: true, 
            nombre: true, 
            apellido: true,
            empresas: {
              select: { nombre: true }
            }
          },
          orderBy: [{ empresa_id: 'asc' }, { apellido: 'asc' }]
        });
      } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
        profesionales = await prisma.profesionales.findMany({
          where: { empresa_id: req.user.empresa_id },
          select: { profesional_id: true, nombre: true, apellido: true },
          orderBy: { apellido: 'asc' }
        });
      } else if (req.user.rol === 'PROFESIONAL') {
        profesionales = await prisma.profesionales.findMany({
          where: { profesional_id: req.user.profesional_id },
          select: { profesional_id: true, nombre: true, apellido: true }
        });
      }

      return res.render("profesionales/bloqueos/form", {
        bloqueo: { ...req.body, bloqueo_id },
        profesionales,
        errors,
        userRol: req.user.rol,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    console.log("✅ [update] Todas las validaciones pasaron");
    console.log("💾 [update] Actualizando bloqueo en base de datos...");
    
    await prisma.profesional_bloqueo.update({
      where: { bloqueo_id },
      data: {
        profesional_id: BigInt(profesional_id),
        fecha,
        hora_inicio: hora_inicio || null,
        hora_fin: hora_fin || null,
        motivo: motivo || null,
      },
    });

    console.log("🎉 [update] Bloqueo actualizado exitosamente");
    console.log("📍 [update] Redirigiendo a listado...");

    res.redirect("/profesional_bloqueo?success=updated");
  } catch (error) {
    console.error("❌ [update] ERROR al actualizar bloqueo:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   DELETE
======================= */
export const destroy = async (req, res) => {
  try {
    console.log("🗑️  [destroy] INICIANDO ELIMINACIÓN DE BLOQUEO");
    console.log("🆔 [destroy] ID recibido:", req.params.id);
    console.log("👤 [destroy] Usuario logueado:", req.user);
    
    const bloqueo_id = BigInt(req.params.id);

    console.log("🔍 [destroy] Buscando bloqueo para eliminar...");
    
    // Primero buscamos el bloqueo para verificar permisos
    const bloqueo = await prisma.profesional_bloqueo.findUnique({
      where: { bloqueo_id },
      include: { 
        profesionales: {
          include: {
            empresas: true
          }
        }
      }
    });

    if (!bloqueo) {
      console.log("❌ [destroy] Bloqueo no encontrado con ID:", bloqueo_id);
      return res.status(404).render("error", { error: "Bloqueo no encontrado" });
    }

    console.log("📋 [destroy] Bloqueo encontrado:", {
      id: bloqueo.bloqueo_id,
      profesional: `${bloqueo.profesionales.nombre} ${bloqueo.profesionales.apellido}`,
      fecha: bloqueo.fecha,
      empresa_id: bloqueo.profesionales.empresa_id
    });

    // VERIFICAR PERMISOS
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== bloqueo.profesional_id) {
        console.log("🚫 [destroy] Profesional intentando eliminar bloqueo de otro");
        return res.status(403).render("error", { 
          error: "Solo puede eliminar sus propios bloqueos" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (bloqueo.profesionales.empresa_id !== req.user.empresa_id) {
        console.log("🚫 [destroy] ADMIN/STAFF intentando eliminar bloqueo de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede eliminar bloqueos de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede eliminar cualquier bloqueo

    console.log("✅ [destroy] Permisos validados");
    console.log("🗑️  [destroy] Eliminando bloqueo...");
    
    await prisma.profesional_bloqueo.delete({
      where: { bloqueo_id },
    });

    console.log("✅ [destroy] Bloqueo eliminado exitosamente");
    console.log("📍 [destroy] Redirigiendo a listado...");

    res.redirect("/profesional_bloqueo?success=deleted");
  } catch (error) {
    console.error("❌ [destroy] ERROR al eliminar bloqueo:", error);
    res.status(500).render("error", { error });
  }
};