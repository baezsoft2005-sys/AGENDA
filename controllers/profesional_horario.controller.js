import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ITEMS_PER_PAGE = 10;

const diasSemana = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];


/* =======================
   LISTADO HORARIOS
======================= */
export const index = async (req, res) => {
  try {
    console.log("🔍 [index] Iniciando listado de horarios");
    console.log("📋 [index] Query params recibidos:", req.query);
    console.log("👤 [index] Usuario logueado:", req.user);
    
    const { page = 1, profesional_id } = req.query;
    const skip = (page - 1) * ITEMS_PER_PAGE;

    // Construir WHERE según el rol del usuario
    let where = {};
    
    // Si el usuario es SUPERADMIN, puede ver todos los horarios
    if (req.user.rol === 'SUPERADMIN') {
      console.log("👑 [index] Usuario SUPERADMIN - acceso total");
      if (profesional_id) {
        where.profesional_id = BigInt(profesional_id);
      }
    } 
    // Si es ADMIN o STAFF, solo ve horarios de su empresa
    else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      console.log("🏢 [index] Usuario ADMIN/STAFF - filtrando por empresa:", req.user.empresa_id);
      
      // Base de filtro por empresa
      const empresaWhere = {
        profesionales: {
          empresa_id: BigInt(req.user.empresa_id)
        }
      };
      
      // Si además se filtra por profesional específico
      if (profesional_id) {
        // Verificar que el profesional pertenezca a la misma empresa
        const profesional = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        
        if (!profesional || BigInt(profesional.empresa_id) !== BigInt(req.user.empresa_id)) {
          console.log("🚫 [index] El profesional no pertenece a esta empresa");
          return res.status(403).render("error", { 
            error: "No tiene permiso para ver horarios de este profesional" 
          });
        }
        
        where = {
          ...empresaWhere,
          profesional_id: BigInt(profesional_id)
        };
      } else {
        where = empresaWhere;
      }
    }
    // Si es PROFESIONAL, solo ve sus propios horarios
    else if (req.user.rol === 'PROFESIONAL') {
      console.log("👨‍⚕️ [index] Usuario PROFESIONAL - filtrando por su ID:", req.user.profesional_id);
      
      if (!req.user.profesional_id) {
        return res.status(400).render("error", { 
          error: "Profesional no está asignado correctamente" 
        });
      }
      
      // Un profesional solo puede ver sus propios horarios
      where.profesional_id = BigInt(req.user.profesional_id);
      
      // Si intenta filtrar por otro profesional, se niega el acceso
      if (profesional_id && BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
        console.log("🚫 [index] Profesional intentando ver horarios de otro");
        return res.status(403).render("error", { 
          error: "Solo puede ver sus propios horarios" 
        });
      }
    }
    // Usuario sin rol válido
    else {
      console.log("🚫 [index] Usuario sin rol válido");
      return res.status(403).render("error", { 
        error: "No tiene permisos para ver horarios" 
      });
    }

    console.log("⚙️ [index] Construyendo consulta con WHERE:", where);
    console.log("📊 [index] Paginación: página", page, "skip", skip);

    // Obtener horarios con filtros aplicados
    const [horarios, total, profesionales] = await Promise.all([
      prisma.profesional_horario.findMany({
        where,
        skip,
        take: ITEMS_PER_PAGE,
        orderBy: [{ dia_semana: "asc" }, { hora_inicio: "asc" }],
        include: { 
          profesionales: {
            include: {
              empresas: true // Incluir datos de la empresa
            }
          }
        },
      }),
      prisma.profesional_horario.count({ where }),
      // Obtener profesionales según permisos
      (async () => {
        if (req.user.rol === 'SUPERADMIN') {
          // SUPERADMIN ve todos los profesionales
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
          // ADMIN/STAFF ve solo profesionales de su empresa
          return await prisma.profesionales.findMany({
            where: { empresa_id: BigInt(req.user.empresa_id) },
            select: { 
              profesional_id: true, 
              nombre: true, 
              apellido: true 
            },
            orderBy: { apellido: 'asc' }
          });
        } else if (req.user.rol === 'PROFESIONAL') {
          // PROFESIONAL solo ve su propio registro
          return await prisma.profesionales.findMany({
            where: { profesional_id: BigInt(req.user.profesional_id) },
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
    console.log("   📋 Horarios encontrados:", horarios.length);
    console.log("   📊 Total registros:", total);
    console.log("   👨‍⚕️ Profesionales:", profesionales.length);

    const horariosFormatted = horarios.map(h => ({
      ...h,
      dia_texto: diasSemana[h.dia_semana - 1],
      hora_inicio_text: h.hora_inicio,
      hora_fin_text: h.hora_fin,
      // Agregar nombre de empresa para SUPERADMIN
      empresa_nombre: h.profesionales.empresas?.nombre
    }));

    console.log("🎨 [index] Horarios formateados:", horariosFormatted.length);
    
    const totalPages = Math.ceil(total / ITEMS_PER_PAGE);
    console.log("📄 [index] Total de páginas:", totalPages);

    res.render("profesionales/horarios/index", {
      horarios: horariosFormatted,
      profesionales,
      currentPage: Number(page),
      totalPages,
      filters: { profesional_id },
      diasSemana,
      userRol: req.user.rol,
      userEmpresaId: req.user.empresa_id
    });

    console.log("🚀 [index] Renderizado completado exitosamente");

  } catch (error) {
    console.error("❌ [index] ERROR:", error);
    console.error("🔧 [index] Stack trace:", error.stack);
    res.status(500).render("error", { error });
  }
};

/* =======================
   FORM CREAR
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
        where: { empresa_id: BigInt(req.user.empresa_id) },
        select: { profesional_id: true, nombre: true, apellido: true },
        orderBy: { apellido: 'asc' }
      });
    } else if (req.user.rol === 'PROFESIONAL') {
      // PROFESIONAL solo puede crear horarios para sí mismo
      profesionales = await prisma.profesionales.findMany({
        where: { profesional_id: BigInt(req.user.profesional_id) },
        select: { profesional_id: true, nombre: true, apellido: true }
      });
    } else {
      return res.status(403).render("error", { 
        error: "No tiene permisos para crear horarios" 
      });
    }

    console.log("✅ [createForm] Profesionales cargados:", profesionales.length);

    res.render("profesionales/horarios/form", {
      horario: null,
      profesionales,
      errors: [],
      diasSemana,
      userRol: req.user.rol,
      isProfesional: req.user.rol === 'PROFESIONAL' // Asegúrate de pasar esto
    });

    console.log("🚀 [createForm] Formulario de creación renderizado");

  } catch (error) {
    console.error("❌ [createForm] ERROR:", error);
    res.status(500).render("error", { error });
  }
};
/* =======================
   CREAR HORARIO
======================= */
export const store = async (req, res) => {
  try {
    console.log("➕ [store] Iniciando creación de horarios");
    console.log("📨 [store] Datos recibidos:", req.body);
    console.log("👤 [store] Usuario logueado:", req.user);
    
    const { profesional_id, dia_semana, horas, estado } = req.body;
    const errors = [];

    console.log("🔍 [store] Validando datos...");
    
    // Si es modo creación múltiple, dia_semana puede ser array
    const diasArray = Array.isArray(dia_semana) ? dia_semana : [dia_semana];
    const horasArray = Array.isArray(horas) ? horas : (horas ? [horas] : []);
    
    console.log("📊 [store] Días seleccionados:", diasArray);
    console.log("📊 [store] Horas seleccionadas:", horasArray);
    
    // Validación de permisos según rol
    let profesionalValido = null;
    
    // [Mismo código de validación de permisos que tienes actualmente...]
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id) {
        errors.push("Profesional no está asignado correctamente");
      } else if (BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
        errors.push("Solo puede crear horarios para su propio perfil");
      } else {
        profesionalValido = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        
        if (!profesionalValido || BigInt(profesionalValido.empresa_id) !== BigInt(req.user.empresa_id)) {
          errors.push("Profesional no válido");
        }
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      profesionalValido = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true }
      });
      
      if (!profesionalValido) {
        errors.push("Profesional no encontrado");
      } else if (BigInt(profesionalValido.empresa_id) !== BigInt(req.user.empresa_id)) {
        errors.push("No puede crear horarios para profesionales de otra empresa");
      }
    } else if (req.user.rol === 'SUPERADMIN') {
      profesionalValido = await prisma.profesionales.findUnique({
        where: { profesional_id: BigInt(profesional_id) },
        select: { empresa_id: true }
      });
      
      if (!profesionalValido) {
        errors.push("Profesional no encontrado");
      }
    } else {
      errors.push("No tiene permisos para crear horarios");
    }
    
    // Validaciones generales
    if (!profesional_id) {
      errors.push("Debe seleccionar un profesional");
    }
    
    // Validar días
    if (!diasArray || diasArray.length === 0) {
      errors.push("Debe seleccionar al menos un día");
    } else {
      diasArray.forEach(dia => {
        if (dia < 1 || dia > 7) {
          errors.push(`Día inválido: ${dia}`);
        }
      });
    }
    
    // Validar horas
    if (!horasArray || horasArray.length === 0) {
      errors.push("Debe seleccionar al menos una hora");
    } else {
      horasArray.forEach(hora => {
        const horaNum = parseInt(hora);
        if (isNaN(horaNum) || horaNum < 0 || horaNum > 23) {
          errors.push(`Hora inválida: ${hora}`);
        }
      });
    }

    console.log("📋 [store] Errores encontrados:", errors.length);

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

      console.log("🔄 [store] Cargando profesionales para formulario:", profesionales.length);

      return res.render("profesionales/horarios/form", {
        horario: req.body,
        profesionales,
        errors,
        diasSemana,
        userRol: req.user.rol,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    console.log("✅ [store] Todas las validaciones pasaron");
    console.log("💾 [store] Creando horarios en base de datos...");
    
    // Crear múltiples horarios
    const horariosCreados = [];
    const profesionalIdBigInt = BigInt(profesional_id);
    
    for (const dia of diasArray) {
      for (const hora of horasArray) {
        const horaNum = parseInt(hora);
        const horaInicio = `${horaNum.toString().padStart(2, '0')}:00`;
        const horaFin = `${horaNum.toString().padStart(2, '0')}:59`;
        
        // Verificar si ya existe un horario similar para evitar duplicados
        const existe = await prisma.profesional_horario.findFirst({
          where: {
            profesional_id: profesionalIdBigInt,
            dia_semana: Number(dia),
            hora_inicio: horaInicio
          }
        });
        
        if (!existe) {
          const horario = await prisma.profesional_horario.create({
            data: {
              profesional_id: profesionalIdBigInt,
              dia_semana: Number(dia),
              hora_inicio: horaInicio,
              hora_fin: horaFin,
              estado: estado || "ACTIVO",
            },
          });
          horariosCreados.push(horario);
          console.log(`   ✅ Creado: Día ${dia}, Hora ${horaInicio}-${horaFin}`);
        } else {
          console.log(`   ⚠️ Ya existe: Día ${dia}, Hora ${horaInicio}-${horaFin}`);
        }
      }
    }

    console.log(`🎉 [store] ${horariosCreados.length} horarios creados exitosamente`);
    console.log("📍 [store] Redirigiendo a listado...");

    res.redirect("/profesional_horario?success=created&count=" + horariosCreados.length);

  } catch (error) {
    console.error("❌ [store] ERROR al crear horarios:", error);
    console.error("🔧 [store] Stack trace:", error.stack);
    res.status(500).render("error", { error });
  }
};

/* =======================
   EDITAR
======================= */
export const editForm = async (req, res) => {
  try {
    console.log("✏️ [editForm] Iniciando formulario de edición");
    console.log("🆔 [editForm] ID recibido:", req.params.id);
    console.log("👤 [editForm] Usuario logueado:", req.user);
    
    const horario_id = BigInt(req.params.id);

    console.log("🔍 [editForm] Buscando horario con ID:", horario_id);
    
    // Primero verificar permisos
    const horario = await prisma.profesional_horario.findUnique({
      where: { horario_id },
      include: { 
        profesionales: {
          include: {
            empresas: true
          }
        }
      },
    });

    if (!horario) {
      console.log("❌ [editForm] Horario no encontrado con ID:", horario_id);
      return res.status(404).render("error", { error: "Horario no encontrado" });
    }

    console.log("✅ [editForm] Horario encontrado:", horario);

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== horario.profesional_id) {
        console.log("🚫 [editForm] Profesional intentando editar horario de otro");
        return res.status(403).render("error", { 
          error: "Solo puede editar sus propios horarios" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (BigInt(horario.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
        console.log("🚫 [editForm] ADMIN/STAFF intentando editar horario de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede editar horarios de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede editar cualquier horario sin restricciones

    // Cargar profesionales según permisos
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

    console.log("✅ [editForm] Profesionales cargados:", profesionales.length);

    res.render("profesionales/horarios/form", {
      horario,
      profesionales,
      errors: [],
      diasSemana,
      userRol: req.user.rol,
      isProfesional: req.user.rol === 'PROFESIONAL'
    });

    console.log("🚀 [editForm] Formulario de edición renderizado");

  } catch (error) {
    console.error("❌ [editForm] ERROR:", error);
    res.status(500).render("error", { error });
  }
};

/* =======================
   ACTUALIZAR
======================= */
export const update = async (req, res) => {
  try {
    console.log("🔄 [update] Iniciando actualización de horario");
    console.log("🆔 [update] ID recibido:", req.params.id);
    console.log("📨 [update] Datos recibidos:", req.body);
    console.log("👤 [update] Usuario logueado:", req.user);
    
    const horario_id = BigInt(req.params.id);
    const { profesional_id, dia_semana, hora_inicio, hora_fin, estado } = req.body;
    const errors = [];

    console.log("🔍 [update] Validando permisos...");
    
    // Primero verificar que el horario exista y el usuario tenga permisos
    const horarioExistente = await prisma.profesional_horario.findUnique({
      where: { horario_id },
      include: { 
        profesionales: {
          include: {
            empresas: true
          }
        }
      },
    });

    if (!horarioExistente) {
      console.log("❌ [update] Horario no encontrado con ID:", horario_id);
      return res.status(404).render("error", { error: "Horario no encontrado" });
    }

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== horarioExistente.profesional_id) {
        console.log("🚫 [update] Profesional intentando actualizar horario de otro");
        return res.status(403).render("error", { 
          error: "Solo puede actualizar sus propios horarios" 
        });
      }
      // Profesional no puede cambiar a qué profesional pertenece el horario
      if (BigInt(profesional_id) !== BigInt(req.user.profesional_id)) {
        errors.push("No puede cambiar el profesional asignado al horario");
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (BigInt(horarioExistente.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
        console.log("🚫 [update] ADMIN/STAFF intentando actualizar horario de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede actualizar horarios de otra empresa" 
        });
      }
      
      // Verificar que el nuevo profesional (si cambia) pertenezca a la misma empresa
      if (BigInt(profesional_id) !== horarioExistente.profesional_id) {
        const nuevoProfesional = await prisma.profesionales.findUnique({
          where: { profesional_id: BigInt(profesional_id) },
          select: { empresa_id: true }
        });
        
        if (!nuevoProfesional || BigInt(nuevoProfesional.empresa_id) !== BigInt(req.user.empresa_id)) {
          errors.push("No puede asignar el horario a un profesional de otra empresa");
        }
      }
    }
    // SUPERADMIN puede actualizar cualquier horario sin restricciones de empresa

    // Validaciones generales
    if (!profesional_id) {
      errors.push("Debe seleccionar un profesional");
    }
    
    if (!dia_semana || dia_semana < 1 || dia_semana > 7) {
      errors.push("Día inválido");
    }
    
    if (!hora_inicio || !hora_fin) {
      errors.push("Debe ingresar hora inicio y fin");
    }
    
    if (hora_inicio >= hora_fin) {
      errors.push("Hora inicio debe ser menor a hora fin");
    }

    console.log("📋 [update] Errores encontrados:", errors.length);

    if (errors.length > 0) {
      console.log("⚠️ [update] Hay errores, mostrando formulario con errores");
      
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

      console.log("🔄 [update] Cargando profesionales para formulario:", profesionales.length);

      return res.render("profesionales/horarios/form", {
        horario: { ...req.body, horario_id },
        profesionales,
        errors,
        diasSemana,
        userRol: req.user.rol,
        isProfesional: req.user.rol === 'PROFESIONAL'
      });
    }

    console.log("✅ [update] Todas las validaciones pasaron");
    console.log("💾 [update] Actualizando horario en base de datos...");
    
    const horarioActualizado = await prisma.profesional_horario.update({
      where: { horario_id },
      data: {
        profesional_id: BigInt(profesional_id),
        dia_semana: Number(dia_semana),
        hora_inicio,
        hora_fin,
        estado: estado || "ACTIVO",
      },
    });

    console.log("🎉 [update] Horario actualizado exitosamente:", horarioActualizado);
    console.log("📍 [update] Redirigiendo a listado...");

    res.redirect("/profesional_horario?success=updated");

  } catch (error) {
    console.error("❌ [update] ERROR al actualizar horario:", error);
    console.error("🔧 [update] Stack trace:", error.stack);
    res.status(500).render("error", { error });
  }
};

/* =======================
   GENERAR SLOTS DESDE HORARIOS
======================= */
export const generarSlots = async (req, res) => {
  try {
    console.log("🎰 [generarSlots] INICIANDO GENERACIÓN DE SLOTS");
    console.log("📨 [generarSlots] Datos recibidos:", req.body);
    console.log("👤 [generarSlots] Usuario logueado:", req.user);
    
    let { profesional_id, fecha_inicio, fecha_fin } = req.body;

    console.log("🎯 [generarSlots] Datos originales:", {
      profesional_id,
      fecha_inicio,
      fecha_fin
    });

    // CORRECCIÓN: Ajustar fechas para compensar timezone
    function ajustarFechaParaTimezone(fechaStr) {
      if (!fechaStr) {
        console.log("⚠️ [generarSlots/ajustarFecha] Fecha vacía recibida");
        return fechaStr;
      }
      
      console.log("🔄 [generarSlots/ajustarFecha] Ajustando fecha:", fechaStr);
      
      const [year, month, day] = fechaStr.split('-').map(Number);
      console.log("📊 [generarSlots/ajustarFecha] Partes de fecha:", { year, month, day });
      
      const fecha = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      console.log("📅 [generarSlots/ajustarFecha] Fecha creada (UTC):", fecha.toISOString());
      
      const fechaAjustada = fecha.toISOString().split('T')[0];
      console.log("✅ [generarSlots/ajustarFecha] Fecha ajustada:", fechaAjustada);
      
      return fechaAjustada;
    }

    // Aplicar corrección a las fechas recibidas
    console.log("🔄 [generarSlots] Aplicando ajuste de timezone...");
    fecha_inicio = ajustarFechaParaTimezone(fecha_inicio);
    fecha_fin = ajustarFechaParaTimezone(fecha_fin);

    console.log("📊 [generarSlots] Fechas ajustadas:", { 
      fecha_inicio,
      fecha_fin
    });

    // Validación básica
    if (!profesional_id) {
      console.log("❌ [generarSlots] ERROR: No se proporcionó profesional_id");
      return res.status(400).render("error", { 
        error: "Debe seleccionar un profesional" 
      });
    }

    if (!fecha_inicio || !fecha_fin) {
      console.log("❌ [generarSlots] ERROR: Fechas inválidas");
      return res.status(400).render("error", { 
        error: "Fechas inválidas" 
      });
    }

    if (fecha_inicio > fecha_fin) {
      console.log("❌ [generarSlots] ERROR: fecha_inicio > fecha_fin");
      return res.status(400).render("error", { 
        error: "La fecha de inicio debe ser anterior a la fecha de fin" 
      });
    }

    // VERIFICAR PERMISOS
    console.log("🔍 [generarSlots] Verificando permisos para profesional:", profesional_id);
    
    const profesional = await prisma.profesionales.findUnique({
      where: { profesional_id: BigInt(profesional_id) },
      select: { empresa_id: true }
    });

    if (!profesional) {
      console.log("❌ [generarSlots] Profesional no encontrado");
      return res.status(404).render("error", { 
        error: "Profesional no encontrado" 
      });
    }

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== BigInt(profesional_id)) {
        console.log("🚫 [generarSlots] Profesional intentando generar slots para otro");
        return res.status(403).render("error", { 
          error: "Solo puede generar slots para su propio perfil" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (BigInt(profesional.empresa_id) !== BigInt(req.user.empresa_id)) {
        console.log("🚫 [generarSlots] ADMIN/STAFF intentando generar slots para profesional de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede generar slots para profesionales de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede generar slots para cualquier profesional

    console.log("✅ [generarSlots] Permisos validados");
    console.log("🔍 [generarSlots] Buscando horarios activos del profesional:", profesional_id);
    
    // Traemos todos los horarios activos del profesional
    const horarios = await prisma.profesional_horario.findMany({
      where: { 
        profesional_id: BigInt(profesional_id), 
        estado: "ACTIVO" 
      },
    });

    console.log("✅ [generarSlots] Horarios activos encontrados:", horarios.length);
    console.log("📋 [generarSlots] Detalle de horarios:", horarios);

    // Función para incrementar un día usando UTC
    function incrementarDia(fechaStr) {
      console.log("🔄 [generarSlots/incrementarDia] Incrementando fecha:", fechaStr);
      
      const [y, m, d] = fechaStr.split("-").map(Number);
      const fecha = new Date(Date.UTC(y, m - 1, d + 1));
      const nuevaFecha = `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2,'0')}-${String(fecha.getUTCDate()).padStart(2,'0')}`;
      
      console.log("✅ [generarSlots/incrementarDia] Nueva fecha:", nuevaFecha);
      return nuevaFecha;
    }

    // Función para calcular día de la semana usando UTC
    function calcularDiaSemana(fechaStr) {
      console.log("🧮 [generarSlots/calcularDiaSemana] Calculando día para:", fechaStr);
      
      const [y, m, d] = fechaStr.split("-").map(Number);
      const fecha = new Date(Date.UTC(y, m - 1, d));
      const diaJS = fecha.getUTCDay(); // domingo=0 en UTC
      const diaAjustado = diaJS === 0 ? 1 : diaJS + 1; // Convertir a domingo=1
      
      console.log("✅ [generarSlots/calcularDiaSemana] Día calculado:", diaAjustado, `(${diasSemana[diaAjustado-1]})`);
      return diaAjustado;
    }

    let fecha = fecha_inicio;
    let slotsCreados = 0;
    let slotsExistentes = 0;
    let diasProcesados = 0;

    console.log("🚀 [generarSlots] INICIANDO PROCESAMIENTO DE FECHAS");
    console.log("📅 [generarSlots] Rango de fechas:", fecha_inicio, "->", fecha_fin);

    while (fecha <= fecha_fin) {
      diasProcesados++;
      console.log(`\n📅 [generarSlots] Procesando día ${diasProcesados}:`, fecha);
      
      const diaSemana = calcularDiaSemana(fecha);
      console.log(`   📊 [generarSlots] Día de la semana: ${diaSemana} (${diasSemana[diaSemana-1]})`);

      // Filtrar horarios del día correspondiente
      const horariosDia = horarios.filter(h => h.dia_semana === diaSemana);
      console.log(`   📋 [generarSlots] Horarios para este día:`, horariosDia.length);

      for (const h of horariosDia) {
        console.log(`   ⏰ [generarSlots] Procesando horario: ${h.hora_inicio} - ${h.hora_fin}`);
        
        // Verificar si ya existe
        const existe = await prisma.agenda_slot.findFirst({
          where: {
            profesional_id: BigInt(profesional_id),
            fecha: fecha,
            hora_inicio: h.hora_inicio
          }
        });

        if (!existe) {
          console.log(`   ➕ [generarSlots] Creando slot: ${fecha} ${h.hora_inicio}-${h.hora_fin}`);
          
          await prisma.agenda_slot.create({
            data: {
              profesional_id: BigInt(profesional_id),
              fecha: fecha,
              hora_inicio: h.hora_inicio,
              hora_fin: h.hora_fin,
              disponible: true
            }
          });
          
          slotsCreados++;
          console.log(`   ✅ [generarSlots] Slot creado exitosamente`);
        } else {
          slotsExistentes++;
          console.log(`   ⚠️  [generarSlots] Slot ya existe, omitiendo`);
        }
      }

      fecha = incrementarDia(fecha);
    }

    console.log("\n🎉 [generarSlots] PROCESO COMPLETADO");
    console.log("📊 [generarSlots] RESUMEN:");
    console.log("   📅 Días procesados:", diasProcesados);
    console.log("   ➕ Slots nuevos creados:", slotsCreados);
    console.log("   ⚠️  Slots ya existentes:", slotsExistentes);
    console.log("   📋 Total horarios disponibles:", horarios.length);

    res.redirect("/profesional_horario?success=slots_generated&count=" + slotsCreados);

  } catch (error) {
    console.error("\n❌ [generarSlots] ERROR CRÍTICO:");
    console.error("💥 Mensaje:", error.message);
    console.error("🔧 Stack trace:", error.stack);
    console.error("📌 Error completo:", error);
    
    res.status(500).render("error", { 
      error: `Error al generar slots: ${error.message}` 
    });
  }
};

/* =======================
   ELIMINAR SLOTS POR FECHA
======================= */
export const eliminarSlotsPorFecha = async (req, res) => {
  try {
    console.log("🗑️  [eliminarSlotsPorFecha] INICIANDO ELIMINACIÓN DE SLOTS");
    console.log("📨 [eliminarSlotsPorFecha] Datos recibidos:", req.body);
    console.log("👤 [eliminarSlotsPorFecha] Usuario logueado:", req.user);
    
    const { profesional_id, fecha_inicio, fecha_fin } = req.body;

    console.log("🎯 [eliminarSlotsPorFecha] Parámetros:", {
      profesional_id,
      fecha_inicio,
      fecha_fin
    });

    // VERIFICAR PERMISOS
    console.log("🔍 [eliminarSlotsPorFecha] Verificando permisos...");
    
    const profesional = await prisma.profesionales.findUnique({
      where: { profesional_id: BigInt(profesional_id) },
      select: { empresa_id: true }
    });

    if (!profesional) {
      console.log("❌ [eliminarSlotsPorFecha] Profesional no encontrado");
      return res.status(404).render("error", { 
        error: "Profesional no encontrado" 
      });
    }

    // Verificar permisos según rol
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== BigInt(profesional_id)) {
        console.log("🚫 [eliminarSlotsPorFecha] Profesional intentando eliminar slots de otro");
        return res.status(403).render("error", { 
          error: "Solo puede eliminar sus propios slots" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (BigInt(profesional.empresa_id) !== BigInt(req.user.empresa_id)) {
        console.log("🚫 [eliminarSlotsPorFecha] ADMIN/STAFF intentando eliminar slots de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede eliminar slots de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede eliminar slots de cualquier profesional

    console.log("🔍 [eliminarSlotsPorFecha] Buscando slots para eliminar...");
    
    const slotsAEliminar = await prisma.agenda_slot.findMany({
      where: {
        profesional_id: BigInt(profesional_id),
        fecha: {
          gte: fecha_inicio,
          lte: fecha_fin,
        },
      },
      select: { slot_id: true, fecha: true, hora_inicio: true }
    });

    console.log("📋 [eliminarSlotsPorFecha] Slots encontrados para eliminar:", slotsAEliminar.length);
    
    if (slotsAEliminar.length > 0) {
      console.log("🗑️  [eliminarSlotsPorFecha] Eliminando slots...");
      
      const resultado = await prisma.agenda_slot.deleteMany({
        where: {
          profesional_id: BigInt(profesional_id),
          fecha: {
            gte: fecha_inicio,
            lte: fecha_fin,
          },
        },
      });

      console.log("✅ [eliminarSlotsPorFecha] Slots eliminados:", resultado.count);
      console.log("📋 [eliminarSlotsPorFecha] Detalle de slots eliminados (primeros 5):", 
                 slotsAEliminar.slice(0, 5));
    } else {
      console.log("ℹ️  [eliminarSlotsPorFecha] No se encontraron slots para eliminar");
    }

    res.redirect("/profesional_horario?success=slots_deleted&count=" + slotsAEliminar.length);

  } catch (error) {
    console.error("❌ [eliminarSlotsPorFecha] ERROR:", error);
    console.error("🔧 [eliminarSlotsPorFecha] Stack trace:", error.stack);
    res.status(500).render("error", { error });
  }
};

/* =======================
   ELIMINAR HORARIO
======================= */
export const destroy = async (req, res) => {
  try {
    console.log("🗑️  [destroy] INICIANDO ELIMINACIÓN DE HORARIO");
    console.log("🆔 [destroy] ID recibido:", req.params.id);
    console.log("👤 [destroy] Usuario logueado:", req.user);
    
    const horario_id = BigInt(req.params.id);

    console.log("🔍 [destroy] Buscando horario para eliminar...");
    
    // Primero buscamos el horario para verificar permisos
    const horario = await prisma.profesional_horario.findUnique({
      where: { horario_id },
      include: { 
        profesionales: {
          include: {
            empresas: true
          }
        }
      }
    });

    if (!horario) {
      console.log("❌ [destroy] Horario no encontrado con ID:", horario_id);
      return res.status(404).render("error", { error: "Horario no encontrado" });
    }

    console.log("📋 [destroy] Horario encontrado:", {
      id: horario.horario_id,
      profesional: `${horario.profesionales.nombre} ${horario.profesionales.apellido}`,
      dia: diasSemana[horario.dia_semana - 1],
      horario: `${horario.hora_inicio} - ${horario.hora_fin}`,
      empresa_id: horario.profesionales.empresa_id
    });

    // VERIFICAR PERMISOS
    if (req.user.rol === 'PROFESIONAL') {
      if (!req.user.profesional_id || BigInt(req.user.profesional_id) !== horario.profesional_id) {
        console.log("🚫 [destroy] Profesional intentando eliminar horario de otro");
        return res.status(403).render("error", { 
          error: "Solo puede eliminar sus propios horarios" 
        });
      }
    } else if (req.user.rol === 'ADMIN' || req.user.rol === 'STAFF') {
      if (BigInt(horario.profesionales.empresa_id) !== BigInt(req.user.empresa_id)) {
        console.log("🚫 [destroy] ADMIN/STAFF intentando eliminar horario de otra empresa");
        return res.status(403).render("error", { 
          error: "No puede eliminar horarios de otra empresa" 
        });
      }
    }
    // SUPERADMIN puede eliminar cualquier horario

    console.log("✅ [destroy] Permisos validados");
    console.log("🗑️  [destroy] Eliminando horario...");
    
    await prisma.profesional_horario.delete({
      where: { horario_id },
    });

    console.log("✅ [destroy] Horario eliminado exitosamente");
    console.log("📍 [destroy] Redirigiendo a listado...");

    res.redirect("/profesional_horario?success=deleted");

  } catch (error) {
    console.error("❌ [destroy] ERROR al eliminar horario:", error);
    console.error("🔧 [destroy] Stack trace:", error.stack);
    res.status(500).render("error", { error });
  }
};