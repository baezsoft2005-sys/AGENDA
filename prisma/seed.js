import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Iniciando seed...");

  try {
    // Verificar si ya hay datos
    const empresasCount = await prisma.empresas.count();
    if (empresasCount > 0) {
      console.log("⚠️  Ya existen datos. Limpiando primero...");
      await prisma.$executeRaw`TRUNCATE TABLE empresas CASCADE`;
    }

    // ============================================
    // 1. CREAR EMPRESAS
    // ============================================
    console.log("🏢 Creando empresas...");

    const empresa1 = await prisma.empresas.create({
      data: {
        nombre: "Clinica Dental San José",
        ruc: "80012345-1",
        estado: "ACTIVO",
        creado_en: new Date().toISOString()
      }
    });

    const empresa2 = await prisma.empresas.create({
      data: {
        nombre: "Estética Bella Vida",
        ruc: "80056789-2",
        estado: "ACTIVO",
        creado_en: new Date().toISOString()
      }
    });

    console.log(`✅ Empresas creadas: ${empresa1.nombre}, ${empresa2.nombre}`);

    // ============================================
    // 2. CREAR PROFESIONALES
    // ============================================
    console.log("👨‍⚕️ Creando profesionales...");

    const profesionales = [];
    
    // Empresa 1
    profesionales.push(await prisma.profesionales.create({
      data: {
        nombre: "Carlos",
        apellido: "González",
        especialidad: "Odontólogo",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    profesionales.push(await prisma.profesionales.create({
      data: {
        nombre: "Ana",
        apellido: "Martínez",
        especialidad: "Ortodoncista",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    // Empresa 2
    profesionales.push(await prisma.profesionales.create({
      data: {
        nombre: "Laura",
        apellido: "Fernández",
        especialidad: "Esteticista",
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    profesionales.push(await prisma.profesionales.create({
      data: {
        nombre: "Diego",
        apellido: "Rodríguez",
        especialidad: "Masajista",
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    console.log("✅ Profesionales creados");

    // ============================================
    // 3. CREAR SERVICIOS
    // ============================================
    console.log("💼 Creando servicios...");

    const servicios = [];
    
    // Empresa 1
    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Limpieza Dental",
        descripcion: "Limpieza profesional y eliminación de sarro",
        duracion_minutos: 45,
        precio: 150000,
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Blanqueamiento",
        descripcion: "Blanqueamiento dental profesional",
        duracion_minutos: 60,
        precio: 300000,
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Consulta General",
        descripcion: "Consulta y diagnóstico inicial",
        duracion_minutos: 30,
        precio: 80000,
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    // Empresa 2
    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Facial Profundo",
        descripcion: "Tratamiento facial completo",
        duracion_minutos: 90,
        precio: 180000,
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Masaje Relajante",
        descripcion: "Masaje completo de espalda y cuello",
        duracion_minutos: 60,
        precio: 120000,
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    servicios.push(await prisma.servicios.create({
      data: {
        nombre: "Manicure Spa",
        descripcion: "Manicure con tratamiento spa",
        duracion_minutos: 45,
        precio: 75000,
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    console.log("✅ Servicios creados");

    // ============================================
    // 4. ASOCIAR SERVICIOS A PROFESIONALES
    // ============================================
    console.log("🔗 Asociando servicios a profesionales...");

    await prisma.profesional_servicio.createMany({
      data: [
        { profesional_id: profesionales[0].profesional_id, servicio_id: servicios[0].servicio_id },
        { profesional_id: profesionales[0].profesional_id, servicio_id: servicios[2].servicio_id },
        { profesional_id: profesionales[1].profesional_id, servicio_id: servicios[1].servicio_id },
        { profesional_id: profesionales[1].profesional_id, servicio_id: servicios[2].servicio_id },
        { profesional_id: profesionales[2].profesional_id, servicio_id: servicios[3].servicio_id },
        { profesional_id: profesionales[2].profesional_id, servicio_id: servicios[5].servicio_id },
        { profesional_id: profesionales[3].profesional_id, servicio_id: servicios[4].servicio_id },
      ]
    });

    console.log("✅ Servicios asociados");

    // ============================================
    // 5. CREAR HORARIOS
    // ============================================
    console.log("📅 Creando horarios...");

    const horariosData = [];
    for (const profesional of profesionales) {
      for (let dia = 1; dia <= 5; dia++) {
        horariosData.push({
          profesional_id: profesional.profesional_id,
          dia_semana: dia,
          hora_inicio: "08:00",
          hora_fin: "12:00",
          estado: "ACTIVO"
        });
        horariosData.push({
          profesional_id: profesional.profesional_id,
          dia_semana: dia,
          hora_inicio: "14:00",
          hora_fin: "18:00",
          estado: "ACTIVO"
        });
      }
    }

    await prisma.profesional_horario.createMany({
      data: horariosData
    });

    console.log("✅ Horarios creados");

    // ============================================
    // 6. CREAR CLIENTES
    // ============================================
    console.log("👥 Creando clientes...");

    const clientes = [];
    
    clientes.push(await prisma.clientes.create({
      data: {
        nombre: "Juan",
        apellido: "Pérez",
        telefono: "0981122334",
        email: "juan@email.com",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    clientes.push(await prisma.clientes.create({
      data: {
        nombre: "María",
        apellido: "López",
        telefono: "0972233445",
        email: "maria@email.com",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    clientes.push(await prisma.clientes.create({
      data: {
        nombre: "Carlos",
        apellido: "Gómez",
        telefono: "0983344556",
        email: "carlos@email.com",
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    }));

    console.log("✅ Clientes creados");

    // ============================================
    // 7. CREAR USUARIOS
    // ============================================
    console.log("👤 Creando usuarios...");

    // SUPERADMIN
    let password_hash = await bcrypt.hash("superadmin123", 10);
    await prisma.usuarios.create({
      data: {
        username: "superadmin",
        password_hash,
        rol: "SUPERADMIN",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    });

    // ADMIN 1
    password_hash = await bcrypt.hash("admin123", 10);
    await prisma.usuarios.create({
      data: {
        username: "admin1",
        password_hash,
        rol: "ADMIN",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        creado_en: new Date().toISOString()
      }
    });

    // ADMIN 2
    password_hash = await bcrypt.hash("admin456", 10);
    await prisma.usuarios.create({
      data: {
        username: "admin2",
        password_hash,
        rol: "ADMIN",
        estado: "ACTIVO",
        empresa_id: empresa2.empresa_id,
        creado_en: new Date().toISOString()
      }
    });

    // PROFESIONAL 1
    password_hash = await bcrypt.hash("carlos123", 10);
    await prisma.usuarios.create({
      data: {
        username: "cgonzalez",
        password_hash,
        rol: "PROFESIONAL",
        estado: "ACTIVO",
        empresa_id: empresa1.empresa_id,
        profesional_id: profesionales[0].profesional_id,
        creado_en: new Date().toISOString()
      }
    });

    console.log("✅ Usuarios creados");
// ============================================
// 8. CREAR SLOTS INDIVIDUALMENTE (evita duplicados)
// ============================================
console.log("📅 Creando slots...");

const hoy = new Date();

// Crear slots solo para los próximos 3 días y solo para el primer profesional
for (let i = 0; i < 3; i++) {
  const fecha = new Date(hoy);
  fecha.setDate(hoy.getDate() + i);
  const fechaStr = fecha.toISOString().split('T')[0];
  const diaSemana = fecha.getDay();

  if (diaSemana >= 1 && diaSemana <= 5) {
    // Crear slots de 1 hora
    const horas = [8, 9, 10, 11, 14, 15, 16, 17];

    for (const hora of horas) {
      const horaInicioStr = `${hora.toString().padStart(2, '0')}:00`;
      const horaFinStr = `${(hora + 1).toString().padStart(2, '0')}:00`;

      // Verificar si ya existe el slot
      const existe = await prisma.agenda_slot.findFirst({
        where: {
          profesional_id: profesionales[0].profesional_id,
          fecha: fechaStr,
          hora_inicio: horaInicioStr,
          hora_fin: horaFinStr
        }
      });

      if (!existe) {
        // Crear slot disponible
        await prisma.agenda_slot.create({
          data: {
            profesional_id: profesionales[0].profesional_id,
            fecha: fechaStr,
            hora_inicio: horaInicioStr,
            hora_fin: horaFinStr,
            disponible: true
          }
        });
      }
    }

    // Crear un slot ocupado para hoy a las 09:00 solo si no existe
    if (i === 0) {
      const ocupado = await prisma.agenda_slot.findFirst({
        where: {
          profesional_id: profesionales[0].profesional_id,
          fecha: fechaStr,
          hora_inicio: "09:00",
          hora_fin: "10:00"
        }
      });

      if (!ocupado) {
        await prisma.agenda_slot.create({
          data: {
            profesional_id: profesionales[0].profesional_id,
            fecha: fechaStr,
            hora_inicio: "09:00",
            hora_fin: "10:00",
            disponible: false
          }
        });
      }
    }
  }
}

console.log("✅ Slots creados");


    // ============================================
    // 9. CREAR TURNOS
    // ============================================
    console.log("📋 Creando turnos...");

    const turnos = [];
    
    // Turno 1
    turnos.push(await prisma.turnos.create({
      data: {
        cliente_id: clientes[0].cliente_id,
        profesional_id: profesionales[0].profesional_id,
        empresa_id: empresa1.empresa_id,
        fecha: hoy.toISOString().split('T')[0],
        hora_inicio: "09:00",
        hora_fin: "10:00",
        estado: "ATENDIDO",
        observaciones: "Consulta de rutina",
        creado_en: new Date().toISOString()
      }
    }));

    // Turno 2
    turnos.push(await prisma.turnos.create({
      data: {
        cliente_id: clientes[1].cliente_id,
        profesional_id: profesionales[1].profesional_id,
        empresa_id: empresa1.empresa_id,
        fecha: hoy.toISOString().split('T')[0],
        hora_inicio: "15:00",
        hora_fin: "16:00",
        estado: "CONFIRMADO",
        observaciones: "Blanqueamiento dental",
        creado_en: new Date().toISOString()
      }
    }));

    console.log("✅ Turnos creados");

    // ============================================
    // 10. ASOCIAR SERVICIOS A TURNOS
    // ============================================
    console.log("🔗 Asociando servicios a turnos...");

    await prisma.turno_servicio.createMany({
      data: [
        {
          turno_id: turnos[0].turno_id,
          servicio_id: servicios[2].servicio_id,
          precio: servicios[2].precio,
          duracion_minutos: servicios[2].duracion_minutos
        },
        {
          turno_id: turnos[1].turno_id,
          servicio_id: servicios[1].servicio_id,
          precio: servicios[1].precio,
          duracion_minutos: servicios[1].duracion_minutos
        }
      ]
    });

    console.log("✅ Servicios asociados a turnos");

    console.log("🎉 Seed completado exitosamente!");
    console.log("\n📋 RESUMEN:");
    console.log("🏢 Empresas: 2");
    console.log("👨‍⚕️ Profesionales: 4");
    console.log("💼 Servicios: 6");
    console.log("👥 Clientes: 3");
    console.log("👤 Usuarios: 4");
    console.log("📅 Slots: Creados para 3 días");
    console.log("📋 Turnos: 2");
    console.log("\n🔑 CREDENCIALES:");
    console.log("• SUPERADMIN: superadmin / superadmin123");
    console.log("• ADMIN Empresa 1: admin1 / admin123");
    console.log("• ADMIN Empresa 2: admin2 / admin456");
    console.log("• PROFESIONAL: cgonzalez / carlos123");

  } catch (error) {
    console.error("❌ Error durante el seed:", error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error("❌ Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });